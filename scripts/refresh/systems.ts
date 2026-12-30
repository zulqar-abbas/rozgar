/**
 * Reads companies' boards on hiring systems (Workable, Greenhouse and others) through the addresses those systems publish for
 * that purpose. A board is the best evidence there is: it lists every open job, so a job missing from it has closed.
 */
import { decode, firstText, isJson, jobPostings, linksOf, list, markedDate, parseJson, placesIn, str, textOf, type Json } from "./html";
import { toDate } from "./facts";
import type { Posting } from "./types";
import type { Page, Web } from "./web";

export type System = "greenhouse" | "lever" | "ashby" | "workable" | "smartrecruiters" | "breezy" | "bamboohr" | "jazzhr" | "recruitee" | "teamtailor" | "pinpoint" | "simplicant" | "zoho" | "manatal" | "workday";
export interface Board { system: System; /** The company's name on that system, or its own host there. */ id: string }
/** `key` as from `jobKey`. `details` fetches the job's text only when someone needs it, to spare the system hundreds of requests;
 * null when it could not be read. Such a job waits for the next run, because half its facts would stay on the site for good. */
export interface Listed { key: string; job: Posting; details(): Promise<Posting | null> }
/** `whole`: the list holds every open job. Null when the board could not be read. */
export type BoardJobs = { jobs: Listed[]; whole: boolean } | null;

const OWN_HOST: readonly (readonly [ending: string, system: System])[] = [["breezy.hr", "breezy"], ["bamboohr.com", "bamboohr"], ["applytojob.com", "jazzhr"], ["recruitee.com", "recruitee"], ["teamtailor.com", "teamtailor"], ["pinpointhq.com", "pinpoint"], ["simplicant.com", "simplicant"]];
/** Which board an address belongs to, or null for a company's own site. */
export const boardOf = (address: string): Board | null => {
  const url = new URL(address), host = url.host.toLowerCase(), [first] = url.pathname.split("/").filter((p) => p !== "" && !/^[a-z]{2}-[A-Z]{2}$/.test(p));
  const named = (system: System): Board | null => (first ? { system, id: decodeURIComponent(first) } : null);
  if (host.endsWith("greenhouse.io")) return named("greenhouse");
  if (host === "jobs.lever.co" || host === "jobs.eu.lever.co") return named("lever");
  if (host === "jobs.ashbyhq.com") return named("ashby");
  if (host === "apply.workable.com") return first === "j" ? null : named("workable");
  if (host.endsWith("smartrecruiters.com")) return named("smartrecruiters");
  if (host === "www.careers-page.com") return named("manatal");
  if (host.includes("zohorecruit.")) return { system: "zoho", id: host };
  if (host.endsWith("myworkdayjobs.com")) return first ? { system: "workday", id: `${host}|${first}` } : null;
  const own = OWN_HOST.find(([ending]) => host.endsWith(`.${ending}`));
  return own ? { system: own[1], id: host } : null;
};

const NUMBERS: readonly (readonly [name: string, re: RegExp])[] = [
  ["workable", /workable\.com\/(?:[\w-]+\/)?j\/(\w+)/i], ["greenhouse", /[?&]gh_jid=(\d+)/], ["greenhouse", /greenhouse\.io\/.*\/jobs\/(\d+)/], ["lever", /lever\.co\/[^/]+\/([0-9a-f-]{36})/i],
  ["ashby", /ashbyhq\.com\/[^/]+\/([0-9a-f-]{36})/i], ["smartrecruiters", /smartrecruiters\.com\/[^/]+\/(\d+)/], ["breezy", /breezy\.hr\/p\/([0-9a-f]+)/i], ["bamboohr", /([\w-]+\.bamboohr\.com\/careers\/\d+)/],
  ["jazzhr", /applytojob\.com\/apply\/(?:jobs\/details\/)?(\w{8,})/], ["zoho", /zohorecruit\.\w+(?:\.\w+)?\/jobs\/Careers\/(\d+)/i], ["teamtailor", /teamtailor\.com\/jobs\/(\d+)/], ["manatal", /careers-page\.com\/[^/]+\/job\/(\w+)/],
  ["simplicant", /([\w-]+\.simplicant\.com\/jobs\/\d+)/], ["workday", /myworkdayjobs\.com\/.*_([\w-]+)$/],
];
/** The same job can have several addresses. This key is the job's own number where the address holds one, else the tidy address. */
export const jobKey = (address: string): string => {
  for (const [name, re] of NUMBERS) { const id = re.exec(address)?.[1]; if (id) return `${name}:${id.toLowerCase()}`; }
  // "/apply-now" is the form of the same job.
  return (address.split("#")[0] ?? address).replace(/^https?:\/\/(www\.)?/i, "").replace(/(\/apply(-now)?)?\/?$/i, "").toLowerCase();
};
/** The hiring system whose job number an address holds, or null. Only such a job can be looked up in that system's list. */
export const systemOf = (address: string): string | null => NUMBERS.find(([, re]) => re.test(address))?.[0] ?? null;

type Draft = Partial<Omit<Posting, "from">> & Pick<Posting, "title" | "url">;
const posting = (d: Draft): Posting => {
  const text = textOf(decode(d.text ?? ""));
  return { location: "", remote: null, applicants: "", beside: "", changed: "", employer: "", ...d, title: textOf(d.title).replace(/\s+/g, " "), posted: toDate(d.posted ?? ""), closes: toDate(d.closes ?? ""), text, page: d.page ?? text, from: "system" };
};
const listed = (job: Posting, details: () => Promise<Posting | null>): Listed => ({ key: jobKey(job.url), job, details });
const ready = (d: Draft): Listed => { const job = posting(d); return listed(job, () => Promise.resolve(job)); };
const opened = (page: Page): boolean => page.problem === null && page.status === 200;
const place = (...parts: unknown[]): string => parts.map(str).filter(Boolean).join(" ");
const sub = (value: unknown, key: string): unknown => (isJson(value) ? value[key] : undefined);
const mode = (value: unknown): Posting["remote"] => (value === true || /^remote$/i.test(str(value)) ? "remote" : /^hybrid$/i.test(str(value)) ? "hybrid" : /^on[-_ ]?site$/i.test(str(value)) ? "onsite" : null);

const json = async (web: Web, url: string, body?: string): Promise<unknown> => { const page = await web.get(url, body); return page.problem === null && page.status === 200 ? parseJson(page.body) : null; };
/**
 * A board whose jobs are links on a page, each with its own page that carries schema.org data. Its "validThrough" is left out on
 * purpose: these systems make it up, for example 90 days after posting.
 */
const linked = async (web: Web, system: System, url: string, link: RegExp, maxPages = 1): Promise<BoardJobs> => {
  const seen = new Map<string, string>();
  let whole = false;
  for (let n = 1; n <= maxPages; n += 1) {
    const page = await web.get(n === 1 ? url : `${url}?page=${n}`);
    if (page.problem !== null || page.status !== 200) { if (n === 1) return null; break; }
    const fresh = linksOf(page.body, page.url).filter((l) => link.test(l.url) && l.text !== "" && !seen.has(l.url.split("?")[0] ?? ""));
    // The first link to a job is its title; later ones say "Learn more".
    for (const l of fresh) { const address = l.url.split("?")[0] ?? ""; if (!seen.has(address)) seen.set(address, l.text); }
    if (fresh.length === 0 || maxPages === 1) { whole = true; break; }
  }
  return { whole, jobs: [...seen].map(([address, text]) => {
    const title = /^(apply( now)?|view( job| details)?|read more|learn more|details)$/i.test(text) ? "" : text.split("\n")[0] ?? "";
    // A board can sit on the company's own address, so the key comes from the number and not from the host.
    const number = system === "teamtailor" ? link.exec(address)?.[0].replace(/\D/g, "") : undefined;
    return { key: number ? `teamtailor:${number}` : jobKey(address), job: posting({ title, url: address }), details: async () => {
      const page = await web.get(address), [data] = jobPostings(page.body);
      if (!opened(page)) return null;
      const heading = firstText(page.body, "h1");
      return posting({ title: str(data?.["title"]) || title || heading, url: address, location: placesIn(data?.["jobLocation"]), posted: str(data?.["datePosted"]) || markedDate(page.body), text: str(data?.["description"]) || page.body, page: textOf(page.body) });
    } };
  }) };
};

/** Zoho draws its pages with a script that holds the job's text in escaped form. */
const inScript = (html: string): string => {
  const raw = /Job_Description(?:\\x22|&#34;|")\s*:\s*(?:\\x22|&#34;|")([\s\S]*?)(?:\\x22|&#34;|"),(?:\\x22|&#34;|")/.exec(html)?.[1] ?? "";
  return raw.replace(/\\x([0-9a-f]{2})|\\u([0-9a-f]{4})/gi, (_, x?: string, u?: string) => String.fromCharCode(parseInt(x ?? u ?? "20", 16))).replace(/\\n/g, "\n").replace(/\\([/-])/g, "$1");
};

const openedOn = (html: string): string => /Date_Opened(?:\\x22|&#34;|")\s*:\s*(?:\\x22|&#34;|")(20\d\d)\\?-(\d\d)\\?-(\d\d)/.exec(html)?.slice(1, 4).join("-") ?? "";

type Reader = (web: Web, id: string) => Promise<BoardJobs>;
/** Boards that answer with one list of complete jobs. */
const inOne = (url: (id: string) => string, jobs: (data: unknown) => unknown, read: (job: Json, id: string) => Draft): Reader => async (web, id) => {
  const found = jobs(await json(web, url(id)));
  return Array.isArray(found) ? { whole: true, jobs: list(found).map((j) => ready(read(j, id))) } : null;
};

const READERS: Readonly<Record<System, Reader>> = {
  greenhouse: inOne((id) => `https://boards-api.greenhouse.io/v1/boards/${id}/jobs?content=true`, (d) => sub(d, "jobs"),
    (j) => ({ title: str(j["title"]), url: str(j["absolute_url"]), location: str(sub(j["location"], "name")), posted: str(j["first_published"]) || str(j["updated_at"]), text: str(j["content"]) })),
  ashby: inOne((id) => `https://api.ashbyhq.com/posting-api/job-board/${id}`, (d) => { const jobs = sub(d, "jobs"); return Array.isArray(jobs) ? list(jobs).filter((j) => j["isListed"] !== false) : null; },
    (j) => ({ title: str(j["title"]), url: str(j["jobUrl"]), location: [str(j["location"]), ...list(j["secondaryLocations"]).map((l) => str(l["location"]))].join(", "), posted: str(j["publishedAt"]), text: str(j["descriptionHtml"]), remote: mode(j["isRemote"]) })),
  recruitee: inOne((id) => `https://${id}/api/offers/`, (d) => sub(d, "offers"),
    (j) => ({ title: str(j["title"]), url: str(j["careers_url"]), location: str(j["location"]), posted: str(j["published_at"]), text: str(j["description"]) + str(j["requirements"]), remote: mode(j["remote"]) })),
  pinpoint: inOne((id) => `https://${id}/postings.json`, (d) => sub(d, "data"),
    (j) => ({ title: str(j["title"]), url: str(j["url"]), location: str(sub(j["location"], "name")), text: str(j["description"]) + str(j["key_responsibilities"]) + str(j["skills_knowledge_expertise"]), remote: mode(j["workplace_type_text"]) })),
  lever: async (web, id) => {
    const found = await json(web, `https://api.lever.co/v0/postings/${id}?mode=json`) ?? await json(web, `https://api.eu.lever.co/v0/postings/${id}?mode=json`);
    if (!Array.isArray(found)) return null;
    return { whole: true, jobs: list(found).map((j) => {
      const c = j["categories"], all = sub(c, "allLocations"), at = j["createdAt"];
      return ready({ title: str(j["text"]), url: str(j["hostedUrl"]), location: Array.isArray(all) ? all.map(str).join(", ") : str(sub(c, "location")), posted: typeof at === "number" ? new Date(at).toISOString() : "", text: str(j["description"]) + list(j["lists"]).map((l) => `<p>${str(l["text"])}</p>${str(l["content"])}`).join(" "), remote: mode(j["workplaceType"]) });
    }) };
  },
  workable: async (web, id) => {
    const data = await json(web, `https://apply.workable.com/api/v1/widget/accounts/${id}?details=true`), found = sub(data, "jobs");
    if (!Array.isArray(found)) return null;
    const where = (j: Json): string => (Array.isArray(j["locations"]) && j["locations"].length > 0 ? list(j["locations"]) : [j]).map((l) => place(l["city"], l["country"])).join(", ");
    return { whole: true, jobs: list(found).map((j) => {
      const job = posting({ title: str(j["title"]), url: str(j["url"]) || str(j["shortlink"]), location: where(j), posted: str(j["published_on"]), text: str(j["description"]), remote: j["telecommuting"] === true ? "remote" : null });
      // The list leaves out hybrid and office work and further cities; the job's own record has them.
      return listed(job, async () => { const more = await json(web, `https://apply.workable.com/api/v1/accounts/${id}/jobs/${str(j["shortcode"])}`); return isJson(more) ? { ...job, location: where(more) || job.location, remote: mode(str(more["workplace"])) ?? job.remote } : null; });
    }) };
  },
  breezy: async (web, id) => {
    const found = await json(web, `https://${id}/json`);
    if (!Array.isArray(found)) return null;
    return { whole: true, jobs: list(found).map((j) => {
      const base = { title: str(j["name"]), url: str(j["url"]), location: str(sub(j["location"], "name")), posted: str(j["published_date"]), remote: mode(sub(j["location"], "is_remote")) };
      return listed(posting(base), async () => {
        const page = await web.get(base.url);
        if (!opened(page)) return null;
        const [data] = jobPostings(page.body), first = toDate(str(data?.["datePosted"])), listed = toDate(base.posted);
        return posting({ ...base, posted: first && first < (listed || "9") ? first : listed, text: str(data?.["description"]) || page.body });
      });
    }) };
  },
  bamboohr: async (web, id) => {
    const found = sub(await json(web, `https://${id}/careers/list`), "result");
    if (!Array.isArray(found)) return null;
    return { whole: true, jobs: list(found).map((j) => {
      const l = j["location"], a = j["atsLocation"], url = `https://${id}/careers/${str(j["id"])}`;
      const base = { title: str(j["jobOpeningName"]), url, location: place(sub(l, "city"), sub(l, "state"), sub(a, "city"), sub(a, "country")), remote: mode(j["isRemote"]) };
      return listed(posting(base), async () => { const o = sub(sub(await json(web, `${url}/detail`), "result"), "jobOpening"); return isJson(o) ? posting({ ...base, posted: str(sub(o, "datePosted")), text: str(sub(o, "description")) }) : null; });
    }) };
  },
  jazzhr: async (web, id) => {
    const link = /\/apply\/(jobs\/details\/)?\w{8,}/;
    const found = await linked(web, "jazzhr", `https://${id}/apply/jobs`, link);
    return found && found.jobs.length > 0 ? found : linked(web, "jazzhr", `https://${id}/apply`, link);
  },
  teamtailor: (web, id) => linked(web, "teamtailor", `https://${id}/jobs`, /\/jobs\/\d+/, 8),
  simplicant: async (web, id) => {
    const found = await linked(web, "simplicant", `https://${id}/`, /\/jobs\/\d+/);
    // This system prints today's date as the posting date.
    return found && { ...found, jobs: found.jobs.map((l) => ({ ...l, details: async () => { const job = await l.details(); return job && { ...job, posted: "" }; } })) };
  },
  manatal: (web, id) => linked(web, "manatal", `https://www.careers-page.com/${id}`, /\/job\/\w+$/, 25),
  // Its data service asks automated readers to stay out, so only the public pages are used, and they show the first jobs only.
  smartrecruiters: async (web, id) => { const found = await linked(web, "smartrecruiters", `https://careers.smartrecruiters.com/${id}`, /smartrecruiters\.com\/[^/]+\/\d+/); return found && { ...found, whole: false }; },
  zoho: async (web, id) => {
    const url = `https://${id}/jobs/Careers`, page = await web.get(url);
    const raw = /value="([^"]*)"\s+id="jobs"/.exec(page.body)?.[1] ?? /id="jobs"[^>]*value="([^"]*)"/.exec(page.body)?.[1];
    if (page.problem !== null || raw === undefined) return null;
    const found = parseJson(decode(raw)) ?? parseJson(decode(raw).replace(/\\x([0-9a-f]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16))));
    if (!Array.isArray(found)) return null;
    return { whole: true, jobs: list(found).filter((j) => j["Publish"] !== false).map((j) => {
      const base = { title: str(j["Posting_Title"]) || str(j["Job_Opening_Name"]), url: `${url}/${str(j["id"])}`, location: place(j["City"], j["State"], j["Country"]), posted: str(j["Date_Opened"]), text: str(j["Job_Description"]), remote: mode(j["Remote_Job"]) };
      return listed(posting(base), async () => {
        const own = await web.get(base.url);
        if (!opened(own)) return null;
        const [data] = jobPostings(own.body), text = textOf(own.body), years = /Work Experience\s+([^\n]{2,30})/.exec(text)?.[1];
        return posting({ ...base, posted: base.posted || str(data?.["datePosted"]) || openedOn(own.body), text: base.text || str(data?.["description"]) || inScript(own.body) || own.body, page: text + (years ? `\nExperience: ${years}` : "") });
      });
    }) };
  },
  workday: async (web, id) => {
    const [host = "", site = ""] = id.split("|"), api = `https://${host}/wday/cxs/${host.split(".")[0]}/${site}`, found: Json[] = [];
    for (let offset = 0; offset < 200; offset += 20) {
      const part = sub(await json(web, `${api}/jobs`, JSON.stringify({ appliedFacets: {}, limit: 20, offset, searchText: "Pakistan" })), "jobPostings");
      if (!Array.isArray(part)) { if (offset === 0) return null; break; }
      found.push(...list(part));
      if (part.length < 20) break;
    }
    return { whole: false, jobs: found.filter((j) => str(j["externalPath"]) !== "").map((j) => {
      const path = str(j["externalPath"]), base = { title: str(j["title"]), url: `https://${host}/${site}${path}`, location: str(j["locationsText"]) };
      return listed(posting(base), async () => { const info = sub(await json(web, api + path), "jobPostingInfo"); return isJson(info) ? posting({ ...base, posted: str(sub(info, "startDate")), text: str(sub(info, "jobDescription")) }) : null; });
    }) };
  },
};
/** Every job on a board. Never throws. */
export const readBoard = (web: Web, board: Board): Promise<BoardJobs> => READERS[board.system](web, board.id);
