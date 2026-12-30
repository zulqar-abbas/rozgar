/**
 * The only part of the refresh that touches the internet. It behaves like a guest: it obeys each site's robots.txt, asks one
 * thing at a time per site with a pause in between, and never opens an address inside a private network.
 * Used by `systems.ts` and `pages.ts` through the `Web` interface, so tests can hand them made-up pages instead.
 */
import { Resolver } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { brotliDecompressSync, gunzipSync, inflateSync } from "node:zlib";
import { parseRobots, type Robots } from "./robots";

/** `refused`: the site's robots.txt says no. `unreachable`: no usable answer, which says nothing about the job. */
export type Problem = "refused" | "unreachable" | null;
export interface Page {
  status: number;
  /** Where the request ended after redirects. */
  url: string;
  body: string;
  problem: Problem;
}
export interface Web {
  /** Never throws: trouble is reported in `problem`. `json` turns the request into a POST with that body. */
  get(url: string, json?: string): Promise<Page>;
}

/** Sent with every request. The first word is the name a site can use in its robots.txt. */
export const AGENT = "Mozilla/5.0 (compatible; JobListChecker/1.0)";
const ROBOT_NAME = "joblistchecker";
const MAX_BYTES = 8_000_000;
const TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 5;
const PAUSE_MS = 300;
/** Hosts shared by many companies that answer "too many requests" at the normal pace. */
const SLOW_HOSTS: Readonly<Record<string, number>> = { "apply.workable.com": 1_000, "www.careers-page.com": 500 };
const TIRED_PAUSE_MS = 4_000;
const TIRED_REST_MS = 30_000;
const AT_ONCE = 24;

const inside = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const) inside.addSubnet(net, bits, "ipv4");
/** True for addresses that only exist inside a machine or a private network. All IPv6 addresses count too: names are looked up as IPv4 only. */
export const isPrivate = (ip: string): boolean => isIP(ip) !== 4 || inside.check(ip, "ipv4");
const literal = (url: URL): string => url.hostname.replace(/[[\]]/g, "");

/** The system's own name lookup gives up when hundreds of names are asked at once, which once made 62 live sites look dead. */
const resolvers = [new Resolver({ timeout: 4_000, tries: 2 }), new Resolver({ timeout: 4_000, tries: 2 })];
resolvers[1]?.setServers(["1.1.1.1", "8.8.8.8"]);
const known = new Map<string, Promise<string>>();
const addressOf = (host: string): Promise<string> => {
  const found = known.get(host) ?? (async () => {
    let last: unknown = new Error(`no address for ${host}`);
    for (const r of resolvers) {
      try { const [ip] = await r.resolve4(host); if (ip) return ip; } catch (error) { last = error; }
    }
    throw last;
  })();
  known.set(host, found);
  return found;
};
/** Looks a name up and refuses it when it points inside a private network. `find` is replaced in tests. */
export const publicLookup = (find: (host: string) => Promise<string>): LookupFunction => (host, options, done) => {
  find(host).then((address) => {
    if (isPrivate(address)) throw new Error(`${host} points inside a private network`);
    if (options.all) done(null, [{ address, family: 4 }]); else done(null, address, 4);
  }).catch((error: unknown) => done(error instanceof Error ? error : new Error(String(error)), "", 4));
};
const lookup = publicLookup(addressOf);

/** One answer as it came, before redirects are followed. */
export interface Answer { status: number; location: string | undefined; body: string }
const unpack = (data: Buffer, encoding: string | undefined): Buffer => {
  const limit = { maxOutputLength: MAX_BYTES };
  return encoding === "gzip" ? gunzipSync(data, limit) : encoding === "br" ? brotliDecompressSync(data, limit) : encoding === "deflate" ? inflateSync(data, limit) : data;
};
/** Sends one request. The only place that opens a connection, so the check for private addresses lives here. */
export const ask = (url: URL, json: string | undefined): Promise<Answer> => new Promise((resolve, reject) => {
  // `lookup` is not used for addresses written as numbers.
  if (!/^https?:$/.test(url.protocol) || (isIP(literal(url)) !== 0 && isPrivate(literal(url)))) { reject(new Error(`${url.host} is not on the public internet`)); return; }
  const headers: Record<string, string> = { "user-agent": AGENT, accept: "text/html,application/json;q=0.9,*/*;q=0.8", "accept-language": "en", "accept-encoding": "gzip, br, deflate" };
  if (json !== undefined) headers["content-type"] = "application/json";
  const client = url.protocol === "https:" ? https : http;
  const request = client.request(url, { method: json === undefined ? "GET" : "POST", headers, lookup, signal: AbortSignal.timeout(TIMEOUT_MS) }, (response) => {
    const parts: Buffer[] = [];
    let size = 0;
    response.on("data", (part: Buffer) => { size += part.length; if (size > MAX_BYTES) request.destroy(new Error("page too large")); else parts.push(part); });
    response.on("error", reject);
    response.on("end", () => {
      try { resolve({ status: response.statusCode ?? 0, location: response.headers.location, body: unpack(Buffer.concat(parts), response.headers["content-encoding"]).toString("utf8") }); }
      catch (error) { reject(error); }
    });
  });
  request.on("error", reject);
  request.end(json);
});

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
/** Lets only `limit` tasks run together. */
const limiter = (limit: number): (<T>(task: () => Promise<T>) => Promise<T>) => {
  const waiting: (() => void)[] = [];
  let running = 0;
  return async (task) => {
    if (running >= limit) await new Promise<void>((go) => waiting.push(go)); else running += 1;
    try { return await task(); } finally { const next = waiting.shift(); if (next) next(); else running -= 1; }
  };
};

/** A polite reader for the live internet. One instance per run: it remembers robots.txt files and when each site was last asked. Tests replace `send` and `rest`. */
export const liveWeb = (send: typeof ask = ask, rest: (ms: number) => Promise<void> = wait): Web => {
  const together = limiter(AT_ONCE);
  const turns = new Map<string, Promise<unknown>>();
  const rules = new Map<string, Promise<Robots | "unreachable">>();
  /** Sites that said "too many requests". They get a long pause from then on. */
  const tired = new Set<string>();

  /** One request to one site, after the site's earlier ones. A dropped connection is tried once more. */
  const inTurn = (url: URL, json: string | undefined, pause: number): Promise<Answer> => {
    const before = turns.get(url.host) ?? Promise.resolve();
    const mine = before.then(() => together(async () => {
      try { return await send(url, json); } catch { await rest(1_000); return send(url, json); }
    }));
    turns.set(url.host, mine.catch(() => undefined).then(() => rest(pause)));
    return mine;
  };
  const robotsOf = (url: URL): Promise<Robots | "unreachable"> => {
    const found = rules.get(url.origin) ?? (async () => {
      let at = new URL("/robots.txt", url);
      try {
        for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
          let answer = await inTurn(at, undefined, 0);
          if (answer.status === 429) { tired.add(at.host); await rest(TIRED_REST_MS); answer = await inTurn(at, undefined, 0); }
          if (answer.status >= 300 && answer.status < 400 && answer.location) { at = new URL(answer.location, at); continue; }
          // No rules file means no rules. A failing server means we cannot know, so we stay out this time.
          if (answer.status >= 500 || answer.status === 429) return "unreachable";
          return parseRobots(answer.status === 200 && !/^\s*<(!doctype|html)/i.test(answer.body) ? answer.body : "", ROBOT_NAME);
        }
      } catch { return "unreachable"; }
      return "unreachable";
    })();
    rules.set(url.origin, found);
    return found;
  };

  const open = async (address: string, json: string | undefined): Promise<Page> => {
    const failed = (problem: Problem, url = address, status = 0): Page => ({ status, url, body: "", problem });
    try {
      let url = new URL(address);
      for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
        const robots = await robotsOf(url);
        if (robots === "unreachable") return failed("unreachable", url.href);
        if (!robots.allows(url.pathname + url.search)) return failed("refused", url.href);
        const pause = (): number => Math.max(SLOW_HOSTS[url.host] ?? PAUSE_MS, robots.delayMs, tired.has(url.host) ? TIRED_PAUSE_MS : 0);
        let answer = await inTurn(url, json, pause());
        if (answer.status === 429) { tired.add(url.host); await rest(TIRED_REST_MS); answer = await inTurn(url, json, pause()); }
        if (answer.status >= 300 && answer.status < 400 && answer.location) { url = new URL(answer.location, url); continue; }
        // 401, 403, 429 and 5xx are about us or the server, never about the job.
        const about = answer.status === 200 || answer.status === 404 || answer.status === 410;
        return { status: answer.status, url: url.href, body: answer.body, problem: about ? null : "unreachable" };
      }
      return failed("unreachable");
    } catch { return failed("unreachable"); }
  };
  return { get: (url, json) => open(url.split("#")[0] ?? url, json) };
};

/** Remembers pages for as long as one company is being read, so nothing is asked twice and memory stays small. */
export const remembering = (web: Web): Web => {
  const pages = new Map<string, Promise<Page>>();
  return { get: (url, json) => { const key = `${url.split("#")[0]} ${json ?? ""}`, found = pages.get(key) ?? web.get(url, json); pages.set(key, found); return found; } };
};
