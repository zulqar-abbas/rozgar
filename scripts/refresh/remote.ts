/** Is this job really remote, and can someone in Pakistan take it? Many pages say "remote" about support, sites or Fridays. Pure functions. */
import type { Job } from "../../src/core/schema";
import { AWAY, ONLY_ELSEWHERE, PAKISTAN, REMOTE, REMOTE_ALONE, REMOTE_OR_OFFICE, REMOTE_OTHER, REMOTE_SOMETIMES, REMOTE_STRICT } from "./patterns";
import { labelled } from "./places";
import type { Posting } from "./types";
import { lower } from "./html";

const REMOTE_WORD = /\bremote\b|work from home|\bwfh\b/i;
const DAYS = /(fridays?|mondays?|days?)\W{0,6}remote|remote (days?|fridays)/i;

/** The part of a long page that belongs to this job, then its text. Pages often list other jobs too. */
export const around = (job: Pick<Posting, "title" | "page" | "text">): string => {
  const key = lower(job.title).slice(0, 24), low = lower(job.page);
  const first = low.indexOf(key), second = first >= 0 ? low.indexOf(key, first + 30) : -1;
  const part = second >= 0 ? job.page.slice(Math.max(0, second - 150), second + 3_500) : first >= 0 ? job.page.slice(first, first + 1_500) : "";
  return [part, job.text.slice(0, 6_000)].filter(Boolean).join("\n");
};

export type FromPakistan = Job["remoteFromPakistan"];
export interface RemoteWork {
  remote: boolean;
  fromPakistan: FromPakistan;
}
/** `statesCity`: the job itself names a city in Pakistan. A remote job that is closed to Pakistan gives `fromPakistan: "no"`. */
export const remoteOf = (job: Posting, statesCity: boolean): RemoteWork => {
  const near = around(job);
  const lines = near.split("\n").map((l) => l.trim()).filter((l) => /remote|work from home|\bwfh\b|anywhere/i.test(l) && !REMOTE_OTHER.test(l));
  const clear = lines.filter((l) => !REMOTE_SOMETIMES.test(l) && ((l.length < 90 && REMOTE_ALONE.test(l)) || (l.length > 150 ? REMOTE_STRICT : REMOTE).test(l)));
  const source = REMOTE_WORD.test(job.title) && !REMOTE_OTHER.test(job.title) ? "title" : /\bremote\b/i.test(job.location) ? "location" : job.remote === "remote" ? "system" : clear.length > 0 ? "text" : null;
  const either = REMOTE_OR_OFFICE.test(`${job.title}\n${job.location}\n${near}`);
  const not = (possible: boolean): RemoteWork => ({ remote: false, fromPakistan: possible || either ? "possible" : "no" });
  if (source === null) return not(lines.some((l) => REMOTE_SOMETIMES.test(l)) && !/remote work experience/i.test(lines.join(" ")));
  if (source === "text" && /\boffice\b|on-?site/i.test(job.location)) return not(false);
  if ((source === "text" || source === "system") && DAYS.test(lines.join(" "))) return not(true);
  if (source === "text" && job.remote === "onsite") return not(true);

  const yes = (fromPakistan: FromPakistan): RemoteWork => ({ remote: true, fromPakistan: either ? "possible" : fromPakistan });
  const named = PAKISTAN.test(job.location) || PAKISTAN.test(job.title);
  if (ONLY_ELSEWHERE.test(near) && !named) return { remote: true, fromPakistan: "no" };
  if (named || statesCity || clear.some((l) => PAKISTAN.test(l))) return yes("yes");
  if (near.split("\n").some((l) => /pakistan/i.test(l) && /candidate|applicant|based|resid|from|anywhere|locat|remote|open to|hiring/i.test(l))) return yes("yes");
  const awayLine = clear.some((l) => l.length < 60 && AWAY.test(l) && !l.toLowerCase().includes(job.title.toLowerCase().slice(0, 12)) && !/shift|time|hours|client|market/i.test(l));
  return awayLine ? { remote: true, fromPakistan: "no" } : yes("unclear");
};

const KINDS: readonly (readonly [mode: "hybrid" | "onsite" | "remote", re: RegExp])[] = [["hybrid", /\bhybrid\b/i], ["onsite", /\bon-?site\b|\bin[- ]?(person|office)\b/i], ["remote", /\bremote\b/i]];
const kindsIn = (text: string): Set<Job["workMode"]> => new Set(KINDS.filter(([, re]) => re.test(text)).map(([mode]) => mode));
const single = (kinds: Set<Job["workMode"]>): Job["workMode"] | null => (kinds.has("hybrid") ? "hybrid" : kinds.size === 1 ? [...kinds][0] ?? null : null);
const TAG_LINE = /^\W*(on-?site|remote|hybrid|in[- ]?(office|person)|full[- ]?time|part[- ]?time|[|•·,/()\s-])+\W*$/i;

/** Office, hybrid or remote, from short labels first and sentences last. `unknown` when the page does not say or says both. */
export const modeOf = (job: Posting): Job["workMode"] => {
  const page = job.page || job.text, head = `${job.title} ${job.location}`;
  if (!/remote|hybrid|on-?site/i.test(job.title)) {
    const short = page.split("\n").slice(0, 70).map((l) => l.trim()).filter((l) => l.length > 3 && l.length < 70 && !/support|first|culture|access|monitor|jobs|teams?\b|services|visit|client|benefit|facility/i.test(l));
    const top = single(short.reduce((all, l) => new Set([...all, ...kindsIn(l)]), new Set<Job["workMode"]>()));
    if (top) return top;
  }
  if (/\bhybrid\b/i.test(head) || job.remote === "hybrid") return "hybrid";
  if (REMOTE_WORD.test(head) || job.remote === "remote") return "remote";
  if (/\bon-?site\b|in-?office/i.test(head) || job.remote === "onsite") return "onsite";
  const labels = labelled(page);
  const tags = page.split("\n").slice(0, 80).filter((l) => TAG_LINE.test(l.trim()));
  const said = single(kindsIn([...labels.place, ...labels.mode, ...tags].join(" ")));
  if (said) return said;
  if (/work on-?site at our|on-?site at our .{0,20}office/i.test(page)) return "onsite";
  if (/\bhybrid\b(?=.{0,25}(work|model|role|position|setup|schedule|\)|remote))|(location|mode|type|work)[^\n]{0,25}\bhybrid\b/i.test(page)) return "hybrid";
  const office = /\bon-?site (role|position|job|work|only|in|from|at)\b|(this is an?|fully|100%|strictly|must be|work) on-?site|work from office|office[- ]based|in-?office/i.test(page);
  const remote = /(fully|100%|permanent(ly)?|completely) remote|\bremote (position|role|job|work|opportunit|full)|(location|mode|type|work)[^\n]{0,20}\bremote\b/i.test(page);
  return office === remote ? "unknown" : office ? "onsite" : "remote";
};
