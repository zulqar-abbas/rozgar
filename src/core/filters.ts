import { allSkills, isOpen, type Job } from "./schema";

/** Everything a visitor can narrow by. Empty arrays and nulls mean "no limit". */
export interface Filters {
  q: string;
  cities: string[];
  /** Keys made by `areaKey`, for example "Lahore/Johar Town". */
  areas: string[];
  modes: string[];
  fields: string[];
  levels: string[];
  skills: string[];
  /** When true a job must have every chosen skill, otherwise any one is enough. */
  allSkills: boolean;
  /** The visitor's own years of experience. */
  years: number | null;
  /** Lowest acceptable pay in PKR a month. */
  minPay: number | null;
  statesPay: boolean;
  /** Posted within this many days. */
  days: number | null;
  companySiteOnly: boolean;
  sort: Sort;
}

export type Sort = "best" | "newest" | "pay";
export type ListKey = "cities" | "areas" | "modes" | "fields" | "levels" | "skills";

export const NO_FILTERS: Filters = {
  q: "", cities: [], areas: [], modes: [], fields: [], levels: [], skills: [], allSkills: false,
  years: null, minPay: null, statesPay: false, days: null, companySiteOnly: false, sort: "best",
};

/** Work-mode filter values. "remote-pk" is remote work that names Pakistan, the option most visitors want. */
export const MODES = ["remote-pk", "remote", "hybrid", "onsite"] as const;

export const areaKey = (city: string, area: string): string => `${city}/${area}`;

const modesOf = (job: Job): string[] => {
  const out: string[] = [];
  if (job.workMode === "remote") out.push("remote");
  if (job.workMode === "remote" && job.remoteFromPakistan === "yes") out.push("remote-pk");
  if (job.workMode === "hybrid") out.push("hybrid");
  if (job.workMode === "onsite") out.push("onsite");
  return out;
};

const VALUES: Record<ListKey, (job: Job) => string[]> = {
  cities: (job) => job.cities,
  areas: (job) => job.offices.map((o) => areaKey(o.city, o.area)),
  modes: modesOf,
  fields: (job) => [job.field],
  levels: (job) => (job.level === "Not stated" ? [] : [job.level]),
  skills: allSkills,
};

/** Top monthly pay in PKR, or null when the job states none or pays in dollars (no exchange rate is assumed). */
export const monthlyPkr = (job: Job): number | null => {
  if (!job.pay || job.pay.currency !== "PKR" || job.pay.period === "hour") return null;
  const top = job.pay.max ?? job.pay.min;
  if (top === null) return null;
  return job.pay.period === "year" ? Math.round(top / 12) : top;
};

const daysBetween = (from: string, to: string): number => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** Someone with `years` fits when they meet the minimum and are not far past the maximum. Jobs that state nothing always fit. */
export const fitsYears = (job: Pick<Job, "yearsMin" | "yearsMax">, years: number): boolean =>
  (job.yearsMin === null || years >= job.yearsMin) && (job.yearsMax === null || years <= job.yearsMax + 2);

const passes = (job: Job, f: Filters, today: string, skip?: ListKey): boolean => {
  if (!isOpen(job, today)) return false;
  const inList = (key: ListKey): boolean => {
    const wanted = f[key];
    if (key === skip || wanted.length === 0) return true;
    const have = VALUES[key](job);
    return key === "skills" && f.allSkills ? wanted.every((w) => have.includes(w)) : wanted.some((w) => have.includes(w));
  };
  if (!(["cities", "areas", "modes", "fields", "levels", "skills"] as const).every(inList)) return false;
  if (f.years !== null && !fitsYears(job, f.years)) return false;
  if (f.statesPay && !job.pay) return false;
  // Pay in dollars never passes a rupee limit: no exchange rate is assumed, and "PKR 300,000 or more" must mean that.
  if (f.minPay !== null && (monthlyPkr(job) ?? 0) < f.minPay) return false;
  if (f.days !== null && (job.posted === null || daysBetween(job.posted, today) > f.days)) return false;
  return !f.companySiteOnly || job.confirmedOn === "company";
};

/** Open jobs that satisfy every filter except the text query, which `search.ts` handles. Keeps the input order. */
export const applyFilters = (jobs: readonly Job[], f: Filters, today: string): Job[] => jobs.filter((j) => passes(j, f, today));

/**
 * How many jobs each option of one filter would show, given all the *other* filters.
 * This is what makes the counts beside the checkboxes honest: picking "Karachi" next to "Lahore" adds jobs.
 */
export const countOptions = (jobs: readonly Job[], f: Filters, key: ListKey, today: string): Map<string, number> => {
  const counts = new Map<string, number>();
  const skip = key === "skills" && f.allSkills ? undefined : key;
  for (const job of jobs) {
    if (!passes(job, f, today, skip)) continue;
    for (const value of new Set(VALUES[key](job))) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return counts;
};

const LISTS: Record<ListKey, string> = { cities: "city", areas: "area", modes: "mode", fields: "field", levels: "level", skills: "skill" };
const positive = (v: string | null): number | null => {
  const n = v === null || v.trim() === "" ? NaN : Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/**
 * Filters as a query string, so a search can be bookmarked and shared. Defaults are left out.
 * The text keeps its trailing space: the search box reads its value back from the URL, so trimming here would swallow every space typed.
 */
export const toQuery = (f: Filters): URLSearchParams => {
  const p = new URLSearchParams();
  if (f.q.trim()) p.set("q", f.q);
  for (const [key, name] of Object.entries(LISTS) as [ListKey, string][]) for (const v of f[key]) p.append(name, v);
  if (f.allSkills) p.set("skills", "all");
  if (f.years !== null) p.set("years", String(f.years));
  if (f.minPay !== null) p.set("pay", String(f.minPay));
  if (f.statesPay) p.set("paid", "1");
  if (f.days !== null) p.set("days", String(f.days));
  if (f.companySiteOnly) p.set("confirmed", "company");
  if (f.sort !== "best") p.set("sort", f.sort);
  return p;
};

/** Reads filters back from a query string. Unknown or broken values are ignored, never thrown, because anyone can edit a URL. */
export const fromQuery = (p: URLSearchParams): Filters => {
  const sort = p.get("sort");
  const list = (key: ListKey): string[] => [...new Set(p.getAll(LISTS[key]).filter((v) => v !== "" && v.length < 80))].slice(0, 40);
  return {
    q: (p.get("q") ?? "").slice(0, 200),
    cities: list("cities"), areas: list("areas"), modes: list("modes"), fields: list("fields"), levels: list("levels"), skills: list("skills"),
    allSkills: p.get("skills") === "all",
    years: positive(p.get("years")), minPay: positive(p.get("pay")), statesPay: p.get("paid") === "1", days: positive(p.get("days")),
    companySiteOnly: p.get("confirmed") === "company",
    sort: sort === "newest" || sort === "pay" ? sort : "best",
  };
};

/** How many separate limits are on, for the "Filters (3)" button. The text query and sort order do not count. */
export const activeCount = (f: Filters): number =>
  f.cities.length + f.areas.length + f.modes.length + f.fields.length + f.levels.length + f.skills.length +
  [f.years !== null, f.minPay !== null, f.statesPay, f.days !== null, f.companySiteOnly].filter(Boolean).length;
