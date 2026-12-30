import { existsSync, readFileSync } from "node:fs";
import { z } from "zod";
import { datasetSchema } from "../../src/core/schema";
import type { Inputs } from "./run";
import { companySchema } from "./types";

const load = <T,>(path: string, schema: z.ZodType<T>, empty?: T): T => (empty !== undefined && !existsSync(path) ? empty : schema.parse(JSON.parse(readFileSync(path, "utf8"))));
/** Reads the project's data files. Those a new copy does not have yet count as empty; a damaged one stops the command. */
export const loadInputs = (): Inputs => ({
  list: load("data/jobs.source.json", datasetSchema),
  lastSeen: load("data/last-seen.json", z.record(z.string(), z.iso.date()), {}),
  companies: load("data/companies.json", z.array(companySchema)),
  left: new Set(load("data/removed.json", z.array(z.string()), [])),
  blocked: load("data/blocked.json", z.array(z.string()), []),
  help: existsSync(".refresh/help.json") ? readFileSync(".refresh/help.json", "utf8") : null,
});
