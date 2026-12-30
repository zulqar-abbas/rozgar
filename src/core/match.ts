import type { Profile } from "./cv";
import { allSkills, type Job } from "./schema";

export interface Match {
  job: Job;
  /** 0 to 100. A rough guide for ordering, not a promise of fit. */
  score: number;
  /** Skills the person has that the job names, title skills first. */
  have: string[];
  /** Skills the job names that the CV does not. */
  missing: string[];
  /** Short plain facts behind the score, for example "Office in Johar Town, your area". */
  reasons: string[];
}

const WEIGHT = { skills: 55, field: 15, years: 15, place: 15 } as const;
/** Below this a job shares too little with the CV to be worth showing. */
export const MIN_SCORE = 35;

const skillPart = (job: Job, mine: ReadonlySet<string>): { part: number; have: string[]; missing: string[] } => {
  const all = allSkills(job);
  const have = all.filter((s) => mine.has(s));
  const missing = all.filter((s) => !mine.has(s));
  const weigh = (list: string[]): number => list.reduce((n, s) => n + (job.tags.includes(s) ? 2 : 1), 0);
  // A post that names one skill is weak evidence, so short lists are measured against at least four points.
  const part = all.length === 0 ? 0 : weigh(have) / Math.max(weigh(all), 4);
  return { part, have, missing };
};

const yearsPart = (job: Job, years: number | null): { part: number; reason: string | null } => {
  if (years === null || (job.yearsMin === null && job.yearsMax === null)) return { part: 0.5, reason: null };
  const min = job.yearsMin ?? 0;
  if (years < min) return years >= min - 1 ? { part: 0.5, reason: `Asks for ${min} years, you have ${years}` } : { part: 0, reason: `Asks for ${min} years, you have ${years}` };
  if (years > (job.yearsMax ?? min + 6) + 2) return { part: 0.3, reason: "You have more experience than it asks for" };
  return { part: 1, reason: "Your experience fits" };
};

const placePart = (job: Job, city: string | null, area: string | null): { part: number; reason: string | null } => {
  if (job.workMode === "remote" && job.remoteFromPakistan === "yes") return { part: 1, reason: "Remote from Pakistan" };
  if (city === null) return { part: 0.5, reason: null };
  if (job.cities.includes(city)) {
    const near = area !== null && job.offices.some((o) => o.city === city && o.area === area);
    return near ? { part: 1, reason: `Office in ${area}, your area` } : { part: area ? 0.85 : 1, reason: `In ${city}` };
  }
  if (job.cities.length > 0) return { part: 0, reason: `In ${job.cities.join(", ")}, not ${city}` };
  return { part: 0.4, reason: null };
};

/** Scores one job against a profile. Pure; `rankJobs` and the MCP server's `match_jobs` tool depend on it. */
export const scoreJob = (job: Job, profile: Profile): Match => {
  const { part, have, missing } = skillPart(job, new Set(profile.skills));
  const sameField = profile.fields.includes(job.field);
  const years = yearsPart(job, profile.years);
  const place = placePart(job, profile.city, profile.area);
  const score = Math.round(WEIGHT.skills * part + (sameField ? WEIGHT.field : 0) + WEIGHT.years * years.part + WEIGHT.place * place.part);
  const reasons = [sameField ? `${job.field} work, like yours` : null, place.reason, years.reason].filter((r): r is string => r !== null);
  return { job, score, have, missing, reasons };
};

/** Best matches first. A job must share a skill or a kind of work with the CV: being in the right city is not a match. */
export const rankJobs = (jobs: readonly Job[], profile: Profile): Match[] =>
  jobs.map((job) => scoreJob(job, profile))
    // Without any known skill the kind of work is all there is to go on, so it decides alone. Otherwise a short CV could empty the list.
    .filter((m) => (profile.skills.length === 0 ? profile.fields.includes(m.job.field) : m.score >= MIN_SCORE && (m.have.length > 0 || profile.fields.includes(m.job.field))))
    .toSorted((a, b) => b.score - a.score || (b.job.posted ?? "").localeCompare(a.job.posted ?? ""));
