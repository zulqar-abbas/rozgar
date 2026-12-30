import type { Dataset, Job } from "../../src/core/schema";
import { groupBy } from "./files";
import type { Company } from "./types";
import { visit, type Visit } from "./visit";
import type { Web } from "./web";

/** Many companies share one hiring site and wait in one line there, so this is long. */
export const MAX_MINUTES = 60;
export interface RunOptions {
  today: string;
  /** Companies that asked not to be listed. They are never visited. */
  left: ReadonlySet<string>;
  /** One company only, by name. */
  only?: string | undefined;
  maxMs?: number;
  onDone?(done: number, all: number): void;
  onTrouble?(company: string, error: unknown): void;
}

/** Every company to visit. A job added by hand can belong to one the file does not know yet; its page is checked all the same. */
export const companiesToVisit = (known: readonly Company[], jobs: readonly Job[], { left, only }: Pick<RunOptions, "left" | "only">): Company[] => {
  const names = new Set(known.map((c) => c.name));
  const byHand = [...groupBy(jobs, (j) => j.company)].filter(([name]) => !names.has(name)).map(([name, own]): Company => ({ name, website: own[0]?.website ?? null, careers: [], cities: [], offices: [], foreignHq: null }));
  return [...known, ...byHand].filter((c) => !left.has(c.name) && (only === undefined || c.name === only));
};

/** Visits all companies side by side. One company's trouble never ends or holds up the run: it counts as "not read", and its jobs stay. */
export const visitAll = async (web: Web, companies: readonly Company[], before: Dataset, options: RunOptions): Promise<Visit[]> => {
  const listed = groupBy(before.jobs, (job) => job.company), limit = options.maxMs ?? MAX_MINUTES * 60_000;
  let done = 0;
  return Promise.all(companies.map(async (company): Promise<Visit> => {
    let timer: NodeJS.Timeout | undefined, over = false;
    // After the limit its waiting requests must not keep others waiting.
    const own: Web = { get: (url, json) => (over ? Promise.resolve({ status: 0, url, body: "", problem: "unreachable" }) : web.get(url, json)) };
    const tooLong = new Promise<never>((_, reject) => { timer = setTimeout(() => { over = true; reject(new Error("took too long")); }, limit); });
    try { return await Promise.race([visit(own, company, listed.get(company.name) ?? [], options.today), tooLong]); }
    catch (error) { options.onTrouble?.(company.name, error); return { company: company.name, read: false, checks: new Map(), found: [], onBoards: new Set() }; }
    finally { clearTimeout(timer); done += 1; options.onDone?.(done, companies.length); }
  }));
};
