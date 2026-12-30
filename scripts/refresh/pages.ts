/** Reads jobs from companies' own websites, where every site is built differently. */
import { closedIn, type Closed } from "./closed";
import { datesIn, showsTitle, titleKey, toDate } from "./facts";
import { firstText, isJson, jobPostings, linksOf, lower, markedDate, placesIn, str, textOf, type Json, type Link } from "./html";
import { JOB_PATH, NOT_A_TITLE, NOT_FOUND, OTHER_JOBS, PERHAPS_OTHER_JOBS, ROLE, TITLE_WORD } from "./patterns";
import type { Posting } from "./types";
import type { Page, Web } from "./web";

/** `example.com` for `careers.example.com`, so a link to another part of the same site counts as the same company. */
export const siteOf = (address: string): string => { const parts = new URL(address).host.toLowerCase().replace(/^www\./, "").split("."); return parts.slice(/^(com|net|org|edu|gov|co)$/.test(parts.at(-2) ?? "") && (parts.at(-1) ?? "").length === 2 ? -3 : -2).join("."); };
const pathOf = (address: string): string => new URL(address).pathname.replace(/\/$/, "");
const readable = (page: Page): boolean => page.problem === null && page.status === 200;

export interface CareersPage { url: string; html: string; lines: string[] }
const NOT_JOBS = /\/(blog|category|tag|author|feed|services?|portfolio|wp-content|news|case-stud\w+)\/|\.(pdf|png|jpe?g|docx?)$/i;
const MORE = /(view|see|current|all|open).{0,12}(opening|position|job|role|vacanc)/i;
const MAX_CAREERS_PAGES = 6;
/** Opens the careers pages, follows "see open positions", and collects links that look like jobs. */
export const readCareers = async (web: Web, addresses: readonly string[]): Promise<{ pages: CareersPage[]; links: Link[]; refused: boolean }> => {
  const queue = [...addresses], done = new Set<string>(), pages: CareersPage[] = [], links = new Map<string, Link>();
  let refused = false;
  for (let next = queue.shift(); next !== undefined && done.size < MAX_CAREERS_PAGES; next = queue.shift()) {
    if (done.has(next)) continue;
    done.add(next);
    const page = await web.get(next);
    if (page.problem === "refused") refused = true;
    if (!readable(page)) continue;
    pages.push({ url: page.url, html: page.body, lines: textOf(page.body).split("\n") });
    for (const link of linksOf(page.body, page.url)) {
      if (siteOf(link.url) !== siteOf(page.url) || pathOf(link.url) === pathOf(next) && new URL(link.url).search === new URL(next).search || NOT_JOBS.test(link.url)) continue;
      const { pathname, search } = new URL(link.url);
      if (JOB_PATH.test(pathname + search)) { if (!links.has(link.url)) links.set(link.url, link); }
      else if (MORE.test(link.text) && queue.length < 4) queue.push(link.url);
    }
  }
  return { pages, refused, links: [...links.values()].filter((l) => !done.has(l.url)) };
};

const isTitle = (text: string): boolean => text.length > 4 && text.length < 110 && TITLE_WORD.test(text) && !NOT_A_TITLE.test(text);
const tidyHeading = (text: string): string => text.replace(/\s+/g, " ").replace(/\s*[|–—-]\s*(careers?|jobs?|apply.*|join.*)$/i, "").replace(/^[ |\-–·:]+|[ |\-–·:]+$/g, "");
/** What the careers page prints right after a title: often the city and "Hybrid". Stops at the next title. */
const besideOf = (title: string, pages: readonly CareersPage[]): string => {
  for (const { lines } of pages) {
    const at = lines.findIndex((l) => titleKey(l) === titleKey(title));
    if (at < 0) continue;
    const next = lines.slice(at + 1, at + 7);
    const end = next.findIndex((l) => l.split(" ").length < 8 && new RegExp(`${ROLE.source}$`, "i").test(l.replace(/\(.*?\)/g, "").trim()));
    return next.slice(0, end < 0 ? next.length : end).filter((l) => l.length < 70).join(" | ");
  }
  return "";
};

const modeBeside = (beside: string): Posting["remote"] => (/hybrid/i.test(beside) ? "hybrid" : /on-?site|in-?office/i.test(beside) ? "onsite" : /\bremote\b/i.test(beside) ? "remote" : null);

/** Closing dates that are exactly a month, two or a year away are made up by the website each time it is opened. */
const realClosing = (closes: string, posted: string, today: string): string => {
  const days = (from: string): number => Math.round((Date.parse(closes) - Date.parse(from)) / 86_400_000);
  if (!closes || ![29, 30, 31, 59, 60, 61, 89, 90, 91, 179, 180, 364, 365].includes(days(today))) return closes;
  return posted && days(posted) !== days(today) && [30, 31, 60, 61, 90, 91].includes(days(posted)) ? closes : "";
};

const NEAR = 3_000;
const LONGEST = 8_000;
/** `own`: the part of a page about one job, from its title to a list of other jobs. `after`: what follows a line that may only be a menu. */
const partsOf = (text: string, title: string): { own: string; after: string } => {
  const low = lower(text), key = lower(title).slice(0, 25), first = low.indexOf(key), second = low.indexOf(key, first + 20);
  const from = text.slice(Math.max(0, second >= 0 && second < first + NEAR ? second : first)).slice(0, LONGEST), end = from.search(OTHER_JOBS);
  const sure = end < 0 ? from : from.slice(0, end), perhaps = sure.search(PERHAPS_OTHER_JOBS);
  return perhaps < 0 ? { own: sure, after: "" } : { own: sure.slice(0, perhaps), after: sure.slice(perhaps) };
};
/** What the page says about being over, near the title or, less surely, further down. */
const closedNear = ({ own, after }: { own: string; after: string }): Closed | null => {
  const near = closedIn(own.slice(0, NEAR));
  if (near?.sure) return near;
  const later = near ?? closedIn(own.slice(NEAR)) ?? closedIn(after);
  return later && { ...later, sure: false };
};

/** One job read from its own page, or the reason it is not one. `sure` is false when the words may be about another job. */
export type JobPage = { kind: "job"; posting: Posting } | { kind: "closed"; sure: boolean; reason: string } | { kind: "none" };
/** `hint` is the text of the link that led here, or a title already known. */
export const readJob = (page: Page, address: string, hint: string, careers: readonly CareersPage[], today: string): JobPage => {
  const [data]: (Json | undefined)[] = jobPostings(page.body);
  const text = textOf(page.body);
  const heading = firstText(page.body, "h1"), tab = firstText(page.body, "title").split(/ [|–—-] /)[0] ?? "";
  const title = [str(data?.["title"]), heading, tab, hint.replace(/\s+(apply now|view job|view details|learn more|details)\b.*$/i, "")].map((t) => tidyHeading(textOf(t))).find(isTitle);
  if (title === undefined || /^\/?(careers?|jobs?|contact|about)?$/i.test(pathOf(page.url))) return { kind: "none" };
  if (/lorem ipsum/i.test(text)) return { kind: "none" };
  const parts = partsOf(text, title), closed = closedNear(parts);
  if (closed) return { kind: "closed", sure: closed.sure, reason: closed.words };
  // A date close to the title is this job's. Further down it can belong to another one.
  const written = datesIn(parts.own.slice(0, NEAR), today), below = datesIn(parts.after, today);
  const later = datesIn(parts.own, today).closes || (below.closes < today ? below.closes : "");
  const posted = toDate(str(data?.["datePosted"])) || markedDate(page.body) || written.posted || below.posted;
  const closes = realClosing(toDate(str(data?.["validThrough"])) || written.closes || later, posted, today);
  if (closes && closes < today) return { kind: "closed", sure: closes !== later || closes === written.closes, reason: `closing date was ${closes}` };
  const beside = besideOf(title, careers), changed = [...page.body.matchAll(/(?:article:published_time|article:modified_time|og:updated_time)["'][^>]{0,30}content=["'](\d{4}-\d\d-\d\d)|"(?:dateModified|datePublished)"\s*:\s*"(\d{4}-\d\d-\d\d)/g)].map((m) => m[1] ?? m[2] ?? "").toSorted().at(-1) ?? "";
  return { kind: "job", posting: {
    title, url: address, location: placesIn(data?.["jobLocation"]), posted, closes, text: textOf(str(data?.["description"]).replace(/&lt;/g, "<").replace(/&gt;/g, ">")) || text, page: text.slice(0, 14_000), from: "page",
    remote: data?.["jobLocationType"] === "TELECOMMUTE" ? "remote" : modeBeside(beside), applicants: placesIn(data?.["applicantLocationRequirements"]), beside, changed,
    employer: isJson(data?.["hiringOrganization"]) ? str(data["hiringOrganization"]["name"]) : str(data?.["hiringOrganization"]),
  } };
};

/** Removes the lines a site repeats on every page (menus, "about us", benefits), which would add skills nobody asked for. */
export const withoutRepeats = (postings: readonly Posting[], careers: readonly CareersPage[]): Posting[] => {
  // A careers address can be one job's own page. Its lines are the job, not a menu.
  const jobs = new Set(postings.map((p) => pathOf(p.url)));
  const menu = new Set(careers.filter((p) => !jobs.has(pathOf(p.url))).flatMap((p) => p.lines.map((l) => l.toLowerCase())));
  const times = new Map<string, number>();
  if (postings.length > 2) for (const p of postings) for (const l of new Set(p.text.split("\n"))) times.set(l, (times.get(l) ?? 0) + 1);
  const often = Math.max(2, 0.6 * postings.length);
  return postings.map((p) => (p.text.length <= 600 ? p : { ...p, text: p.text.split("\n").filter((l) => !menu.has(l.toLowerCase()) && (l.length > 400 || (times.get(l) ?? 0) < often)).join("\n") }));
};

/** What one look at a listed job's page says. `unsure` never removes a job by itself; `decide.ts` handles that. */
export type Check = { state: "open" } | { state: "gone"; reason: string } | { state: "unsure"; reason: string } | { state: "refused" };
export const checkPage = (page: Page, address: string, title: string, careers: readonly CareersPage[], today: string): Check => {
  if (page.problem === "refused") return { state: "refused" };
  if (page.status === 404 || page.status === 410) return { state: "gone", reason: "the page no longer exists" };
  if (!readable(page)) return { state: "unsure", reason: page.status > 0 ? `the site answered ${page.status}` : "the site did not answer" };
  const isList = careers.some((c) => pathOf(c.url) === pathOf(address));
  if (!isList && pathOf(page.url) !== pathOf(address) && /^\/?(careers?|jobs?|vacancies|openings|join-us|about(-us)?|contact(-us)?)?$/i.test(pathOf(page.url).replace(/^\/[a-z]{2}(?=\/|$)/, ""))) return { state: "gone", reason: "its link now opens a general page" };
  const text = textOf(page.body), shown = showsTitle(text, title);
  if (isList) return shown || showsTitle(page.body, title) ? { state: "open" } : { state: "unsure", reason: "the careers page opens but does not show the title" };
  // A "filled" banner can also stand above the title, where a menu may use the same words.
  const top = (): Closed | null => { const c = closedIn(text.slice(0, NEAR)); return c && { ...c, sure: false }; };
  const closed = shown ? closedNear(partsOf(text, title)) ?? top() : closedIn(text.slice(0, LONGEST));
  if (closed) return closed.sure ? { state: "gone", reason: `the page says: ${closed.words}` } : { state: "unsure", reason: `the page says "${closed.words}", maybe about another job` };
  if (NOT_FOUND.test(`${firstText(page.body, "title")} ${firstText(page.body, "h1")}`)) return { state: "unsure", reason: "the page says it was not found" };
  const read = shown ? readJob(page, address, title, careers, today) : null;
  if (read?.kind === "closed") return read.sure ? { state: "gone", reason: `the page says: ${read.reason}` } : { state: "unsure", reason: `on its page, maybe about another job: ${read.reason}` };
  return shown || showsTitle(page.body, title) ? { state: "open" } : { state: "unsure", reason: "the page opens but does not show the title" };
};
