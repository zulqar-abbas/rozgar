import type { Dataset } from "../../src/core/schema";
import type { Decision } from "./decide";

/** One job per line, so a pull request shows exactly which jobs changed. */
export const datasetText = (d: Dataset): string => `{"checkedOn": ${JSON.stringify(d.checkedOn)}, "jobs": [\n${d.jobs.map((j) => JSON.stringify(j)).join(",\n")}\n]}\n`;

export const groupBy = <T,>(items: readonly T[], key: (item: T) => string): Map<string, T[]> => {
  const groups = new Map<string, T[]>();
  for (const item of items) { const k = key(item), group = groups.get(k); if (group) group.push(item); else groups.set(k, [item]); }
  return groups;
};

/** What a run writes, by path. The list itself is only among them when `save` is true. `blocked`: companies this computer could not read. */
export const filesFor = (decision: Decision, report: string, save: boolean, blocked: readonly string[]): Record<string, string> => ({
  ".refresh/report.md": report,
  ".refresh/decision.json": JSON.stringify(decision, null, 1),
  ...(save ? { "data/jobs.source.json": datasetText(decision.dataset), "data/last-seen.json": `${JSON.stringify(decision.lastSeen, null, 1)}\n`, "data/blocked.json": `${JSON.stringify(blocked.toSorted(), null, 1)}\n` } : {}),
});
