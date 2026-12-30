/**
 * The second computer's part of the refresh: looks at the companies the robot on GitHub could not read, and writes the answers
 * to .refresh/help.json. `scripts/mac/help.sh` runs this and puts the file on the branch `refresh-help`.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { todayInPakistan } from "../src/core/schema";
import { loadInputs } from "./refresh/load";
import { lookForHelp } from "./refresh/run";
import { liveWeb } from "./refresh/web";

const started = Date.now(), today = todayInPakistan(new Date());
const { text, visits } = await lookForHelp(liveWeb(), loadInputs(), today, { onTrouble: (company, error) => console.error(`${company}: ${error instanceof Error ? error.message : String(error)}`) });
mkdirSync(".refresh", { recursive: true });
writeFileSync(".refresh/help.json", text);
const states = visits.flatMap((v) => [...v.checks.values()].map((c) => c.state)), count = (s: string): number => states.filter((x) => x === s).length;
console.log(`${today}: ${visits.length} companies, ${visits.filter((v) => v.read).length} could be read. ${count("open")} jobs open, ${count("gone")} gone, ${count("unsure")} not clear. ${Math.round((Date.now() - started) / 1_000)} s`);
process.exit(0);
