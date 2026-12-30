import type { Job } from "../../src/core/schema";
import type { Decision } from "./decide";
import { groupBy } from "./files";

/** Company pages are untrusted, and this text becomes a pull request: no links, mentions or formatting may come from them. */
export const plain = (text: string): string => text.replace(/[\r\n]+/g, " ").replace(/&/g, "&amp;").replace(/[\\`*_{}[\]<>|#~]/g, "\\$&").replace(/@/g, "@\u200b").replace(/:\/\//g, ":\u200b//").replace(/www\./gi, "www\u200b.").replace(/\bGH-(?=\d)/gi, "GH\u200b-").slice(0, 200);
const link = (url: string): string => (/^https?:\/\/[^\s<>()"]+$/.test(url) ? `[open](${url})` : "");
const count = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;
const jobLine = (j: Job): string => `${plain(j.title)}, ${plain(j.company)}, ${j.cities.length > 0 ? j.cities.join(" and ") : j.workMode === "remote" ? "remote" : "Pakistan"}`;
/** The jobs that change are shown in full; the lists for later reading are shortened. */
const CHANGES = 250;
const FOR_LATER = 60;
/** GitHub cuts a pull request off at 65,536 characters. */
const MAX_LENGTH = 60_000;
const section = (title: string, intro: string, lines: readonly string[], most: number, open = false): string => lines.length === 0 ? "" :
  `<details${open ? " open" : ""}><summary><b>${title}</b> (${lines.length})</summary>\n\n${intro ? `${intro}\n\n` : ""}${lines.slice(0, most).map((l) => `- ${l}`).join("\n")}${lines.length > most ? `\n- and ${lines.length - most} more` : ""}\n\n</details>\n`;

/** The summary the owner reads before merging. Plain words first, details folded. `note` is one sentence that needs attention. */
export const report = (d: Decision, before: number, visited: number, note = ""): string => {
  const reasons = groupBy(d.removed, (r) => r.reason.replace(/\d{4}-\d\d-\d\d|\d+ days?/g, "…").replace(/: .*/, ""));
  const body = [
    d.stop.length > 0 ? `## Stopped: nothing was changed\n\n${d.stop.map((s) => `- ${s}`).join("\n")}\n\nThis usually means a fault in the check, not in the jobs.\n` : "",
    `**${count(d.dataset.jobs.length, "job")} on the list**, ${before.toLocaleString("en")} before. ${count(d.added.length, "job")} added, ${d.removed.length} removed. ${count(visited, "company", "companies")} checked on ${d.dataset.checkedOn}.\n`,
    note ? `**Please look:** ${plain(note)}\n` : "",
    d.emptied.length > 0 ? `**Please look:** these companies lost all their jobs at once, which can mean their site moved: ${d.emptied.map(plain).join(", ")}.\n` : "",
    section("Added", "", d.added.toSorted((a, b) => a.company.localeCompare(b.company)).map((j) => `${jobLine(j)} ${link(j.url)}`), CHANGES, true),
    section("Removed", [...reasons].toSorted((a, b) => b[1].length - a[1].length).map(([why, list]) => `${list.length}: ${plain(why)}`).join("  \n"), d.removed.map((r) => `${jobLine(r.job)}: ${plain(r.reason)} ${link(r.job.url)}`), CHANGES),
    section("Not published, a person should look", "These may be real jobs, but the page leaves something out.", d.questions.map((q) => `${plain(q.title)}, ${plain(q.company)}: ${plain(q.why)} ${link(q.url)}`), FOR_LATER),
    section("Could not be confirmed today", "They stay for now, and leave after 14 days without a good check.", d.unconfirmed.map((u) => `${jobLine(u.job)}: ${plain(u.reason)}, last seen ${count(u.days, "day")} ago ${link(u.job.url)}`), FOR_LATER),
    section("New address, same job", "", d.moved.map((m) => `${jobLine(m.job)}`), CHANGES),
    section("Companies that could not be read", "", d.unread.map(plain), FOR_LATER),
  ].filter(Boolean).join("\n");
  return body.length > MAX_LENGTH ? `${body.slice(0, MAX_LENGTH)}\n\n(cut here, the rest is in the run's files)\n` : body;
};
