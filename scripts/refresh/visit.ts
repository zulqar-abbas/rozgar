import type { Job } from "../../src/core/schema";
import { datesIn, sameTitleKey } from "./facts";
import { groupBy } from "./files";
import { daysBetween, readPosting, type Reading } from "./job";
import { checkPage, readCareers, readJob, withoutRepeats, type Check } from "./pages";
import { boardOf, jobKey, readBoard, systemOf, type Listed } from "./systems";
import type { Company, Posting } from "./types";
import { remembering, type Web } from "./web";

const MAX_NEW_PAGES = 60;
/** What one company's site said on one day. */
export interface Visit {
  company: string;
  /** False when nothing of this company could be read, which says nothing about its jobs. */
  read: boolean;
  /** One entry for every job listed today, by job id. `movedTo` is set when the same job now has another address; `on` when it was seen on an earlier day, see `help.ts`. */
  checks: Map<string, Check & { movedTo?: string | undefined; on?: string }>;
  /** Jobs that are not on the list yet. `foundOn` is set when they were seen on an earlier day. */
  found: Reading[];
  foundOn?: string;
  /** Every job on its boards, by `jobKey`, listed or not. Shows when two companies share one board. */
  onBoards: ReadonlySet<string>;
}

/** Some sites stamp today's date, or one far closing date, on everything. Such a date says nothing. A date that has passed is never dropped. */
const withoutStamps = (postings: readonly Posting[], today: string): Posting[] => {
  const most = (n: number): boolean => n >= 3 && n >= 0.6 * postings.length;
  const yesterday = new Date(Date.parse(today) - 86_400_000).toISOString().slice(0, 10);
  const stamped = most(postings.filter((p) => p.posted >= yesterday).length);
  const sameClosing = (closes: string): boolean => closes >= today && most(postings.filter((p) => p.closes === closes).length);
  return postings.map((p) => ({ ...p, posted: stamped && p.posted >= yesterday ? "" : p.posted, closes: sameClosing(p.closes) ? "" : p.closes }));
};

const EVERGREEN_DAYS = 90;
/** Three or more jobs with one and the same old date are often a page of roles a company would like to fill some day. A person decides. */
const evergreen = (postings: readonly Posting[], today: string): ReadonlySet<string> => {
  const dates = groupBy(postings.filter((p) => p.posted !== "" && daysBetween(p.posted, today) > EVERGREEN_DAYS), (p) => p.posted);
  return new Set([...dates.values()].filter((same) => same.length >= 3 && same.length >= 0.6 * postings.length).flat().map((p) => p.url));
};

/**
 * Checks a company's listed jobs and looks for new ones. Order of evidence: the company's board on a hiring system, then the
 * job's own page. `reread` also reads the listed jobs again as if they were new, which measures the readers against facts a
 * person has checked.
 */
export const visit = async (internet: Web, company: Company, listed: readonly Job[], today: string, reread = false): Promise<Visit> => {
  const web = remembering(internet);
  const boards = company.careers.flatMap((address) => { const board = boardOf(address); return board ? [board] : []; });
  const lists = await Promise.all(boards.map(async (board) => ({ board, jobs: await readBoard(web, board) })));
  const { pages: careers, links } = await readCareers(web, company.careers.filter((address) => !boardOf(address)));

  const onBoards = new Map<string, Listed>();
  for (const { jobs } of lists) for (const l of jobs?.jobs ?? []) if (!onBoards.has(l.key)) onBoards.set(l.key, l);
  /** Has the board this job belongs to shown its full list? An empty list proves nothing: it may be a "checking your browser" page. */
  const leftItsBoard = (address: string): boolean => {
    const system = systemOf(address), own = boardOf(address);
    const its = lists.filter((l) => l.board.system === system && (own === null || own.id.toLowerCase() === l.board.id.toLowerCase()));
    return its.length > 0 && its.every((l) => l.jobs !== null && l.jobs.whole && l.jobs.jobs.length > 0);
  };

  const checks: Visit["checks"] = new Map();
  for (const job of listed) {
    if (onBoards.has(jobKey(job.url))) checks.set(job.id, { state: "open" });
    else if (leftItsBoard(job.url)) checks.set(job.id, { state: "gone", reason: "it left the company's own list" });
    else checks.set(job.id, checkPage(await web.get(job.url), job.url, job.title, careers, today));
  }
  const read = careers.length > 0 || onBoards.size > 0 || [...checks.values()].some((c) => c.state === "open");
  // When a whole site answers "not found", the site is broken or has moved. That is no news about one job.
  if (!read) for (const [id, check] of checks) if (check.state === "gone") checks.set(id, { state: "unsure", reason: `nothing on the site could be read, and ${check.reason}` });

  const listedKeys = new Set(listed.map((j) => jobKey(j.url)));
  const fresh = (key: string): boolean => reread || !listedKeys.has(key);
  const boardPostings = await Promise.all([...onBoards.values()].filter((l) => fresh(l.key)).map(async (l) => {
    // A place abroad is already clear from the list, so its details are not worth a request.
    const early = readPosting(l.job, company, today);
    return early.kind === "skip" && early.why === "outside Pakistan" && l.job.location !== "" ? l.job : l.details();
  }));
  // Boards rarely have a field for the closing date; companies write it in the text.
  const fromBoards = boardPostings.filter((p) => p !== null).map((p) => { const written = datesIn(p.text, today); return { ...p, posted: p.posted || written.posted, closes: p.closes || written.closes }; });

  const addresses = new Map<string, string>(reread ? listed.filter((j) => systemOf(j.url) === null && !careers.some((c) => jobKey(c.url) === jobKey(j.url))).map((j) => [j.url, j.title]) : []);
  for (const l of links) { const key = jobKey(l.url); if (addresses.size < MAX_NEW_PAGES && fresh(key) && !onBoards.has(key) && boardOf(l.url) === null) addresses.set(l.url, addresses.get(l.url) ?? l.text); }
  const own: Posting[] = [];
  for (const [address, hint] of addresses) {
    const page = await web.get(address);
    if (page.problem !== null || page.status !== 200) continue;
    const job = readJob(page, address, hint, careers, today);
    if (job.kind === "job") own.push(job.posting);
  }

  const seen = new Set<string>(), old = evergreen([...fromBoards, ...own], today);
  const found = [...withoutStamps(fromBoards, today), ...withoutStamps(withoutRepeats(own, careers), today)].map((p): Reading => {
    const r = readPosting(p, company, today);
    return r.kind === "job" && old.has(p.url) ? { kind: "ask", title: r.job.title, url: p.url, why: "all jobs on this site carry the same old date" } : r;
  }).filter((r) => {
    if (r.kind === "skip") return false;
    const key = r.kind === "job" ? `${sameTitleKey(r.job.title)}|${r.job.cities.join()}` : `${sameTitleKey(r.title)}|?`;
    return !seen.has(key) && seen.add(key) !== undefined;
  });
  return { company: company.name, read, onBoards: new Set(onBoards.keys()), ...(reread ? { checks, found } : settle(listed, checks, found)) };
};

/** A listed job that closed at one address and appears at another with the same full title is the same job: it keeps its checked facts and its id. */
const settle = (listed: readonly Job[], checks: Visit["checks"], found: readonly Reading[]): Pick<Visit, "checks" | "found"> => {
  const same = (a: Job, b: Job): boolean => sameTitleKey(a.title) === sameTitleKey(b.title) && (a.cities.length === 0 || b.cities.length === 0 || a.cities.some((c) => b.cities.includes(c)));
  const next: Visit["checks"] = new Map(checks), left: Reading[] = [];
  for (const r of found) {
    const twins = r.kind === "job" ? listed.filter((j) => same(j, r.job)) : [];
    const closed = twins.find((j) => next.get(j.id)?.state !== "open");
    if (r.kind === "job" && closed) next.set(closed.id, { state: "open", movedTo: r.job.url });
    else if (twins.length === 0) left.push(r);
  }
  return { checks: next, found: left };
};
