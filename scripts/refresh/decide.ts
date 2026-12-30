/**
 * The rules of the refresh, with no internet and no clock, so each one can be tested. Rules in short: a job goes only when its
 * own company says so, or when nobody could confirm it for two weeks; and a strange-looking run changes nothing at all.
 */
import { datasetSchema, type Dataset, type Job } from "../../src/core/schema";
import { daysBetween } from "./job";
import { jobKey } from "./systems";
import type { Visit } from "./visit";

/** The day each job was last seen open on the company's own site, by job id. Kept in `data/last-seen.json`. */
export type LastSeen = Readonly<Record<string, string>>;
export const KEEP_UNSEEN_DAYS = 14;
/** A run that would remove more than this share of the list, or could not read this share of companies, is a fault and not news. */
export const MAX_SHRINK = 0.15;
export const MAX_UNREAD = 0.25;
/** So many jobs of one company gone at once is worth a look: the site may only have moved. */
const MANY_AT_ONCE = 3;

export interface Removed { job: Job; reason: string }
export interface Question { company: string; title: string; url: string; why: string }
export interface Decision {
  dataset: Dataset;
  lastSeen: LastSeen;
  added: Job[];
  removed: Removed[];
  moved: { job: Job; from: string }[];
  /** Listed jobs nobody could confirm today, still within the two weeks. */
  unconfirmed: { job: Job; reason: string; days: number }[];
  /** Possible new jobs that a person should look at. They are not published. */
  questions: Question[];
  /** Companies with listed jobs whose site could not be read. */
  unread: string[];
  /** Companies whose three or more jobs, all they had, were gone at once. Not those that refuse robots or asked to leave. */
  emptied: string[];
  /** When this is not empty, nothing may be saved. */
  stop: string[];
}

/** `left`: companies that asked not to be listed (`data/removed.json`). */
export const decide = (before: Dataset, lastSeen: LastSeen, visits: readonly Visit[], today: string, left: ReadonlySet<string> = new Set()): Decision => {
  const byCompany = new Map(visits.map((v) => [v.company, v]));
  const removed: Removed[] = [], moved: Decision["moved"] = [], unconfirmed: Decision["unconfirmed"] = [], kept: Job[] = [];
  const seen: Record<string, string> = {};
  for (const job of before.jobs) {
    const last = lastSeen[job.id] ?? before.checkedOn, said = byCompany.get(job.company)?.checks.get(job.id) ?? { state: "unsure" as const, reason: "its company was not visited" };
    // An earlier "closed" from the second computer is overtaken when the job was seen open after that.
    const check = said.on !== undefined && said.on < last && said.state !== "open" ? { state: "unsure" as const, reason: "it was called closed, and seen open after that" } : said;
    const days = daysBetween(last, today);
    if (left.has(job.company)) removed.push({ job, reason: "the company asked not to be listed" });
    else if (job.closes !== null && job.closes < today) removed.push({ job, reason: `its closing date was ${job.closes}` });
    else if (check.state === "gone") removed.push({ job, reason: check.reason });
    else if (check.state === "refused") removed.push({ job, reason: "the site asks automated readers to stay out" });
    else if (check.state === "unsure" && days >= KEEP_UNSEEN_DAYS) removed.push({ job, reason: `not confirmed for ${days} days: ${check.reason}` });
    else {
      const movedTo = check.state === "open" ? check.movedTo : undefined;
      if (movedTo !== undefined) moved.push({ job, from: job.url });
      if (check.state === "unsure") unconfirmed.push({ job, reason: check.reason, days });
      const on = check.state === "open" ? check.on ?? today : last;
      seen[job.id] = on > last ? on : last;
      kept.push(movedTo === undefined ? job : { ...job, url: movedTo });
    }
  }

  // Two companies can share one board, and then nobody can tell from the board whose job it is.
  const owners = new Map<string, Set<string>>(), have = new Set(kept.map((j) => jobKey(j.url)));
  for (const v of visits) for (const key of v.onBoards) owners.set(key, (owners.get(key) ?? new Set()).add(v.company));
  const added: Job[] = [], questions: Question[] = [], ids = new Set(kept.map((j) => j.id)), asked = new Set<string>();
  for (const v of visits) for (const r of v.found) {
    if (r.kind === "skip") continue;
    const url = r.kind === "job" ? r.job.url : r.url, key = jobKey(url);
    if (have.has(key) || asked.has(key)) continue;
    const shared = (owners.get(key)?.size ?? 0) > 1;
    if (r.kind === "job" && !shared && !ids.has(r.job.id)) { added.push(r.job); have.add(key); ids.add(r.job.id); seen[r.job.id] = v.foundOn ?? today; }
    else if (r.kind === "ask" || shared) { asked.add(key); questions.push({ company: v.company, title: r.kind === "job" ? r.job.title : r.title, url, why: shared ? `${[...owners.get(key) ?? []].join(" and ")} use the same jobs page` : r.kind === "ask" ? r.why : "" }); }
  }

  const listed = new Map<string, number>(), lost = new Map<string, number>();
  for (const j of before.jobs) listed.set(j.company, (listed.get(j.company) ?? 0) + 1);
  for (const r of removed) if (byCompany.get(r.job.company)?.checks.get(r.job.id)?.state === "gone") lost.set(r.job.company, (lost.get(r.job.company) ?? 0) + 1);
  const unread = [...listed.keys()].filter((name) => byCompany.get(name)?.read !== true);
  const jobs = [...kept, ...added].toSorted((a, b) => (a.id < b.id ? -1 : 1));
  const stop: string[] = [];
  // New jobs must not hide a mass removal, so only the removed ones count.
  const gone = before.jobs.length === 0 ? 0 : removed.length / before.jobs.length;
  if (gone > MAX_SHRINK) stop.push(`${removed.length} of ${before.jobs.length} jobs would be removed at once (${Math.round(gone * 100)}%).`);
  if (listed.size > 0 && unread.length / listed.size > MAX_UNREAD) stop.push(`${unread.length} of ${listed.size} companies could not be read.`);
  const dataset = { checkedOn: today, jobs }, valid = datasetSchema.safeParse(dataset);
  if (!valid.success) stop.push(`The new list is not valid: ${valid.error.issues.slice(0, 5).map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
  if (new Set(jobs.map((j) => j.id)).size !== jobs.length) stop.push("Two jobs share an id.");
  return {
    dataset, lastSeen: Object.fromEntries(Object.entries(seen).toSorted(([a], [b]) => (a < b ? -1 : 1))),
    added, removed, moved, unconfirmed, questions, unread, stop, emptied: [...lost].filter(([name, n]) => n >= MANY_AT_ONCE && n === listed.get(name)).map(([name]) => name),
  };
};

/** What the command was asked to do. `save` needs `--write`, all companies, and a run without a stop. */
export const options = (args: readonly string[]): { only: string | undefined; save(d: Pick<Decision, "stop">): boolean } => {
  const at = args.indexOf("--company"), only = at < 0 ? undefined : args[at + 1] ?? "";
  return { only, save: (d) => args.includes("--write") && only === undefined && d.stop.length === 0 };
};
