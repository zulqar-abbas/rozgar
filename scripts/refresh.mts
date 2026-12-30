/**
 * Checks every listed job at its company's own site and looks for new ones.
 *   npm run refresh                          looks only, and writes .refresh/report.md
 *   npm run refresh -- --write               also saves the new list
 *   npm run refresh -- --company "10Pearls"  one company, for trying things out (never saves)
 * Exit code 2 means the run looked wrong and nothing was saved.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { todayInPakistan } from "../src/core/schema";
import { loadInputs } from "./refresh/load";
import { refresh } from "./refresh/run";
import { liveWeb } from "./refresh/web";

const started = Date.now(), seconds = (): number => Math.round((Date.now() - started) / 1_000);
const { decision, files, visited, before } = await refresh(liveWeb(), loadInputs(), process.argv.slice(2), todayInPakistan(new Date()), {
  onDone: (done, of) => { if (done % 100 === 0) console.log(`${done} of ${of} companies, ${seconds()} s`); },
  onTrouble: (company, error) => console.error(`${company}: ${error instanceof Error ? error.message : String(error)}`),
});
if (visited === 0) { console.error("No such company in data/companies.json"); process.exit(1); }

mkdirSync(".refresh", { recursive: true });
for (const [path, text] of Object.entries(files)) writeFileSync(path, text);
console.log(`${before} jobs before, ${decision.dataset.jobs.length} now: ${decision.added.length} added, ${decision.removed.length} removed, ${decision.unconfirmed.length} not confirmed, ${decision.questions.length} for a person. ${seconds()} s. Wrote ${Object.keys(files).join(", ")}`);
if (decision.stop.length > 0) console.error(`Stopped, the list was not saved:\n- ${decision.stop.join("\n- ")}`);
// A company that ran out of time may still have a request open.
process.exit(decision.stop.length > 0 ? 2 : 0);
