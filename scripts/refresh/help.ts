/**
 * Some hosting companies block GitHub's servers, so the robot there cannot see whether those jobs are still open. A second
 * computer that can reach them looks at just these companies and leaves its answers in one file, on the branch `refresh-help`.
 * This module writes and reads that file and fills the gaps of the main run. Pure functions.
 */
import { z } from "zod";
import { jobSchema, type Dataset } from "../../src/core/schema";
import type { LastSeen } from "./decide";
import { daysBetween } from "./job";
import type { Visit } from "./visit";

/** Older answers are not used: too much can have changed. */
export const MAX_AGE_DAYS = 10;
/** The report warns from this age on, while there is still time to start the second computer. */
export const WARN_AGE_DAYS = 6;

const day = z.iso.date(), words = z.string().max(300);
const checkSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("open"), movedTo: jobSchema.shape.url.optional() }),
  z.object({ state: z.literal("gone"), reason: words }),
  z.object({ state: z.literal("unsure"), reason: words }),
  z.object({ state: z.literal("refused") }),
]);
const readingSchema = z.discriminatedUnion("kind", [z.object({ kind: z.literal("job"), job: jobSchema }), z.object({ kind: z.literal("ask"), title: words, url: z.string().max(2_000), why: words })]);
export const helpSchema = z.object({ on: day, visits: z.array(z.object({ company: z.string(), read: z.boolean(), checks: z.record(z.string(), checkSchema), found: z.array(readingSchema), onBoards: z.array(z.string()) })) });
export type Help = z.infer<typeof helpSchema>;

/**
 * Companies with at least one job the last run could not confirm. Before the first run nothing is known, so then it is all of
 * them. The day of the last run comes from `lastSeen`, because the list itself is older while an update waits to be merged.
 */
export const companiesToHelp = (list: Dataset, lastSeen: LastSeen): Set<string> => {
  const lastRun = Object.values(lastSeen).reduce((a, b) => (a > b ? a : b), list.checkedOn);
  return new Set(list.jobs.filter((j) => (lastSeen[j.id] ?? "") < lastRun).map((j) => j.company));
};

export const toHelp = (visits: readonly Visit[], on: string): Help => ({
  on, visits: visits.map((v) => ({ company: v.company, read: v.read, checks: Object.fromEntries(v.checks), found: v.found.filter((r) => r.kind !== "skip"), onBoards: [...v.onBoards] })),
});

/**
 * Fills the gaps in `visits`. What the main run saw itself always wins, because it is newer. Jobs taken from the help keep the
 * day they were really seen, so a second computer that stays off cannot keep a job on the list.
 */
export const withHelp = (visits: readonly Visit[], help: Help | null, today: string): Visit[] => {
  if (help === null || help.on > today || daysBetween(help.on, today) > MAX_AGE_DAYS) return [...visits];
  const byCompany = new Map(help.visits.map((v) => [v.company, v]));
  return visits.map((v) => {
    const h = byCompany.get(v.company);
    if (!h) return v;
    const checks: Visit["checks"] = new Map([...v.checks].map(([id, check]) => {
      const other = h.checks[id];
      return [id, check.state === "unsure" && other !== undefined && other.state !== "unsure" ? { ...other, on: help.on } : check] as const;
    }));
    // A company that crashed or timed out in the main run has no checks at all.
    if (v.checks.size === 0) for (const [id, other] of Object.entries(h.checks)) checks.set(id, { ...other, on: help.on });
    return { company: v.company, read: v.read || h.read, checks, onBoards: new Set([...v.onBoards, ...h.onBoards]), ...(v.read ? { found: v.found } : { found: h.found, foundOn: help.on }) };
  });
};

/** One sentence for the report about the second computer, or "" when all is well or it was never set up. */
export const helpNote = (help: Help | null | "unusable", today: string): string => {
  if (help === null) return "";
  if (help === "unusable") return "The answers of the second computer could not be read, so they were not used.";
  const age = daysBetween(help.on, today);
  return age < WARN_AGE_DAYS ? "" : `The second computer last looked ${age} days ago (${help.on}). ${age > MAX_AGE_DAYS ? "Its answers are too old and were not used." : "Please turn it on."} Jobs that only it can see leave the list 14 days after they were last seen.`;
};
