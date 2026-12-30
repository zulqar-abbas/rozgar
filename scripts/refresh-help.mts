/**
 * The second computer's part of the refresh: looks at the companies the robot on GitHub could not read, and writes the answers
 * to .refresh/help.json. `scripts/mac/help.sh` runs this and puts the file on the branch `refresh-help`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { datasetSchema, todayInPakistan } from "../src/core/schema";
import { companiesToHelp, toHelp } from "./refresh/help";
import { companiesToVisit, visitAll } from "./refresh/run";
import { companySchema } from "./refresh/types";
import { liveWeb } from "./refresh/web";

const read = <T,>(path: string, schema: z.ZodType<T>, empty?: T): T => (empty !== undefined && !existsSync(path) ? empty : schema.parse(JSON.parse(readFileSync(path, "utf8"))));
const today = todayInPakistan(new Date()), list = read("data/jobs.source.json", datasetSchema);
const wanted = companiesToHelp(list, read("data/last-seen.json", z.record(z.string(), z.iso.date()), {}));
const left = new Set(read("data/removed.json", z.array(z.string()), []));
const companies = companiesToVisit(read("data/companies.json", z.array(companySchema)), list.jobs, { left }).filter((c) => wanted.has(c.name));

const started = Date.now();
const visits = await visitAll(liveWeb(), companies, list, { today, left, onTrouble: (company, error) => console.error(`${company}: ${error instanceof Error ? error.message : String(error)}`) });
const states = visits.flatMap((v) => [...v.checks.values()].map((c) => c.state)), count = (s: string): number => states.filter((x) => x === s).length;
mkdirSync(".refresh", { recursive: true });
writeFileSync(".refresh/help.json", JSON.stringify(toHelp(visits, today)));
console.log(`${today}: ${companies.length} companies, ${visits.filter((v) => v.read).length} could be read. ${count("open")} jobs open, ${count("gone")} gone, ${count("unsure")} not clear. ${Math.round((Date.now() - started) / 1_000)} s`);
process.exit(0);
