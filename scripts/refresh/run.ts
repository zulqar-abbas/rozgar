import type { Dataset, Job } from "../../src/core/schema";
import { decide, options, type Decision, type LastSeen } from "./decide";
import { filesFor, groupBy } from "./files";
import { companiesToHelp, helpNote, readHelp, toHelp, withHelp } from "./help";
import { report } from "./report";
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

/** Everything the commands read from disk. `help` is the text of the second computer's file, or null. */
export interface Inputs { list: Dataset; lastSeen: LastSeen; companies: readonly Company[]; left: ReadonlySet<string>; blocked: readonly string[]; help: string | null }
type Hooks = Pick<RunOptions, "onDone" | "onTrouble">;

/** `npm run refresh`: the whole check. Returns what to write, by path; the list itself only when `args` allow it. */
export const refresh = async (web: Web, input: Inputs, args: readonly string[], today: string, hooks: Hooks = {}): Promise<{ decision: Decision; files: Record<string, string>; visited: number; before: number }> => {
  const { only, save } = options(args), before = { ...input.list, jobs: input.list.jobs.filter((job) => only === undefined || job.company === only) };
  const companies = companiesToVisit(input.companies, input.list.jobs, { left: input.left, only });
  const visits = await visitAll(web, companies, before, { ...hooks, today, left: input.left, only });
  const help = readHelp(input.help), decision = decide(before, input.lastSeen, withHelp(visits, help === "unusable" ? null : help, today), today, input.left);
  const text = report(decision, before.jobs.length, companies.length, helpNote(help, today));
  return { decision, files: filesFor(decision, text, save(decision), visits.filter((v) => !v.read).map((v) => v.company)), visited: companies.length, before: before.jobs.length };
};

/** `npm run refresh:help`: the second computer looks at what the last run could not see. Returns the text of the help file. */
export const lookForHelp = async (web: Web, input: Omit<Inputs, "help">, today: string, hooks: Hooks = {}): Promise<{ text: string; visits: Visit[] }> => {
  const all = companiesToVisit(input.companies, input.list.jobs, { left: input.left }), wanted = companiesToHelp(input.list, input.lastSeen, input.blocked, all);
  const visits = await visitAll(web, all.filter((c) => wanted.has(c.name)), input.list, { ...hooks, today, left: input.left });
  return { text: JSON.stringify(toHelp(visits, today)), visits };
};
