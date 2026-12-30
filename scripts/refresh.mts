/**
 * Checks every listed job at its company's own site and looks for new ones.
 *   npm run refresh                          looks only, and writes .refresh/report.md
 *   npm run refresh -- --write               also saves the new list
 *   npm run refresh -- --company "10Pearls"  one company, for trying things out (never saves)
 * Exit code 2 means the run looked wrong and nothing was saved.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { datasetSchema, todayInPakistan } from "../src/core/schema";
import { decide, options } from "./refresh/decide";
import { filesFor } from "./refresh/files";
import { helpNote, helpSchema, withHelp, type Help } from "./refresh/help";
import { report } from "./refresh/report";
import { companiesToVisit, visitAll } from "./refresh/run";
import { companySchema } from "./refresh/types";
import { liveWeb } from "./refresh/web";

const { only, save } = options(process.argv.slice(2));
const load = <T,>(path: string, schema: z.ZodType<T>, empty?: T): T => (empty !== undefined && !existsSync(path) ? empty : schema.parse(JSON.parse(readFileSync(path, "utf8"))));

const today = todayInPakistan(new Date());
const all = load("data/jobs.source.json", datasetSchema), before = { ...all, jobs: all.jobs.filter((job) => only === undefined || job.company === only) };
const lastSeen = load("data/last-seen.json", z.record(z.string(), z.iso.date()), {});
const left = new Set(load("data/removed.json", z.array(z.string()), []));
const companies = companiesToVisit(load("data/companies.json", z.array(companySchema)), all.jobs, { left, only });
if (companies.length === 0) { console.error(`No company called "${only}" in data/companies.json`); process.exit(1); }

const started = Date.now(), seconds = (): number => Math.round((Date.now() - started) / 1_000);
const visits = await visitAll(liveWeb(), companies, before, {
  today, left, only,
  onDone: (done, of) => { if (done % 100 === 0) console.log(`${done} of ${of} companies, ${seconds()} s`); },
  onTrouble: (company, error) => console.error(`${company}: ${error instanceof Error ? error.message : String(error)}`),
});
/** Answers of a second computer for sites that block this one. A broken file is reported, and does not stop the run. */
const help = ((): Help | null | "unusable" => {
  if (!existsSync(".refresh/help.json")) return null;
  try { return helpSchema.parse(JSON.parse(readFileSync(".refresh/help.json", "utf8"))); }
  catch (error) { console.error(`.refresh/help.json is not usable: ${error instanceof Error ? error.message.slice(0, 300) : String(error)}`); return "unusable"; }
})();
const decision = decide(before, lastSeen, withHelp(visits, help === "unusable" ? null : help, today), today, left);

mkdirSync(".refresh", { recursive: true });
const files = filesFor(decision, report(decision, before.jobs.length, companies.length, helpNote(help, today)), save(decision));
for (const [path, text] of Object.entries(files)) writeFileSync(path, text);
console.log(`${before.jobs.length} jobs before, ${decision.dataset.jobs.length} now: ${decision.added.length} added, ${decision.removed.length} removed, ${decision.unconfirmed.length} not confirmed, ${decision.questions.length} for a person. ${seconds()} s. Wrote ${Object.keys(files).join(", ")}`);
if (decision.stop.length > 0) console.error(`Stopped, the list was not saved:\n- ${decision.stop.join("\n- ")}`);
// A company that ran out of time may still have a request open.
process.exit(decision.stop.length > 0 ? 2 : 0);
