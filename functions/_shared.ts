import { countOptions, NO_FILTERS, type ListKey } from "../src/core/filters";
import { createSearch } from "../src/core/search";
import { todayInPakistan } from "../src/core/schema";
import { dataset } from "../src/generated/dataset.mjs";

/*
 * Cloudflare's free plan allows 10 ms of CPU per request but a full second while a worker starts.
 * Indexing the list takes about 0.1 s, so it happens here, once, at start-up. Keep per-request work small:
 * `npx tsx scripts/measure-cpu.mts` shows what each step costs.
 */
export const { checkedOn, jobs } = dataset;
export const search = createSearch(jobs);
// The first searches after a start are the slowest. These run now, so no visitor pays for them.
for (const q of ["senior react developer lahore 3 years 100k", "pythn enginer remote not django"]) search.run({ ...NO_FILTERS, q }, checkedOn);
export const byId = new Map(jobs.map((job) => [job.id, job]));

const LISTS = ["cities", "areas", "fields", "skills"] as const satisfies readonly ListKey[];
/** Values each filter accepts, most common first, counted on the day the list was checked. */
export const values = Object.fromEntries(LISTS.map((key) => [key, [...countOptions(jobs, NO_FILTERS, key, checkedOn)].toSorted((a, b) => b[1] - a[1])])) as Record<(typeof LISTS)[number], [string, number][]>;
const spelling = Object.fromEntries(LISTS.map((key) => [key, new Map(values[key].map(([v]) => [v.toLowerCase(), v]))])) as Record<(typeof LISTS)[number], Map<string, string>>;

/** Agents rarely know exact spellings, so "nodejs", "fullstack" and "lahore" become the real values. Unknown ones are passed on and match nothing. */
export const realValues = (key: (typeof LISTS)[number], given: readonly string[] | undefined): string[] => (given ?? []).map((g) => spelling[key].get(g.trim().toLowerCase()) ?? (key === "skills" ? search.skill(g) : key === "fields" ? search.field(g) : null) ?? g);
/** Which of these values the list does not know, so an agent can be told instead of getting a silent zero. */
export const unknown = (key: (typeof LISTS)[number], real: readonly string[]): string[] => real.filter((v) => !spelling[key].has(v.toLowerCase()) && !(key === "skills" && search.skill(v)));

/** Read per request: workers have no clock at start-up, and jobs must drop off when their closing day ends in Pakistan. */
export const today = (): string => todayInPakistan(new Date());

export const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version, Last-Event-ID", "Access-Control-Expose-Headers": "Mcp-Session-Id" };

/** The API envelope: `success`, `data`, `error`. */
export const reply = (status: number, body: { data: unknown } | { error: string }): Response =>
  new Response(JSON.stringify("error" in body ? { success: false, data: null, error: body.error } : { success: true, data: body.data, error: null }), {
    status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": status === 200 ? "public, max-age=300" : "no-store" },
  });

/** Turns an unexpected failure into a plain 503 without leaking details. The detail goes to the worker log. */
export const unavailable = (where: string, error: unknown): Response => {
  console.error(where, error instanceof Error ? error.message : "unknown error");
  return reply(503, { error: "The search is not available right now. Try again in a minute." });
};
