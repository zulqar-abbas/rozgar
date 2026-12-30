import { ArrowUpRight, Bookmark, ChevronRight } from "lucide-react";
import { dateText, payText, yearsText } from "../core/format";
import type { Match } from "../core/match";
import { allSkills, type Job } from "../core/schema";
import { plainClick } from "./links";
import { reportUrl } from "../core/site";
import { MODE_LABEL } from "./options";

const list = (words: readonly string[], last = "and"): string => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} ${last} ${words.at(-1)}`);
const officeOf = (job: Job): string | null => {
  // The area is known for some cities only, so the others are named beside it.
  const rest = job.cities.filter((c) => !job.offices.some((o) => o.city === c));
  const areas = job.offices.map((o) => `${o.area}, ${o.city}`);
  if (areas.length === 0) return job.cities.length > 0 ? list(job.cities) : null;
  return `${areas.join("; ")}${rest.length > 0 ? `, and ${list(rest)}` : ""}`;
};
const years = (job: Job): string | null => yearsText(job)?.replace(/^([UN])/, (c) => c.toLowerCase()) ?? null;

/** A plain sentence made only from facts we hold. With a CV it says why the job fits instead. */
const summary = (job: Job, match: Match | null): string => {
  const total = allSkills(job).length;
  if (match) return [...match.reasons, total > 0 ? `You have ${match.have.length} of the ${total} skills in the post` : null].filter(Boolean).map((s) => `${s}.`).join(" ");
  const y = years(job);
  return [
    job.cities.length === 0 && job.workMode === "remote" ? `${job.company} is hiring for a remote job.` : `${job.company} is hiring in ${job.offices[0] && job.cities.length <= 1 ? `${job.offices[0].area}, ${job.offices[0].city}` : job.cities.length > 0 ? list(job.cities) : "Pakistan"}.`,
    y === null ? null : y === "no experience needed" ? "You need no experience." : `You need ${y} of experience.`,
    job.workMode === "remote" && job.remoteFromPakistan === "yes" ? "You can work remotely from Pakistan." : null,
  ].filter(Boolean).join(" ");
};
const hostOf = (url: string): string => new URL(url).hostname.replace(/^www\./, "");

interface Props { job: Job; match: Match | null; checkedOn: string; saved: boolean; others: readonly Job[]; onSave: (on: boolean) => void; onOpen: (id: string) => void; hrefFor: (id: string) => string }

/** Everything known about one job, shown under its row. The full description stays on the original post, one click away. */
export const JobInside = ({ job, match, checkedOn, saved, others, onSave, onOpen, hrefFor }: Props) => {
  const own = job.confirmedOn === "company";
  const have = new Set(match?.have);
  const skills = allSkills(job).toSorted((a, b) => Number(have.has(b)) - Number(have.has(a)));
  const mode = MODE_LABEL[job.workMode];
  const facts: [string, string | null][] = [
    ["Pay", job.pay ? payText(job.pay) : null], ["Experience", yearsText(job)], ["Work", mode ?? null], ["Office", officeOf(job)],
    ["Level", job.level === "Not stated" ? null : job.level], ["Education", job.education], ["Hours", job.shift], ["Closes", job.closes ? dateText(job.closes) : null],
  ];
  const gone = [job.pay || job.unpaid ? null : "pay", yearsText(job) ? null : "experience", mode ? null : "work type"].filter((v): v is string => v !== null);
  return (
    <div className="inside">
      <div>
        <p className="big">{summary(job, match)}</p>
        <dl>{facts.flatMap(([k, v]) => (v === null ? [] : [<div key={k}><dt>{k}</dt><dd>{v}</dd></div>]))}</dl>
        {skills.length > 0 && <><h3>Skills in the post</h3><ul className="chips">{skills.map((s) => <li key={s} className={have.has(s) ? "chip has" : "chip"}>{s}{have.has(s) && <span className="sr"> (on your CV)</span>}</li>)}</ul></>}
        <p className="note">
          {gone.length > 0 && `The post does not state ${list(gone, "or")}. `}
          {job.unpaid && "The post says this is unpaid. "}
          {job.viaRecruiter && "Posted by a recruiter. "}
          {job.workMode === "remote" && job.remoteFromPakistan !== "yes" && "Ask whether you can do this remote job from Pakistan: the post does not say so. "}
          {job.offices.some((o) => o.basis === "company") && "The office area comes from the company's registered address and may be out of date."}
        </p>
      </div>
      <div className="act">
        <a className="apply" href={job.url} target="_blank" rel="noopener noreferrer">{own ? "Apply on company site" : `Apply on ${job.source}`}<ArrowUpRight size={24} strokeWidth={2.3} aria-hidden="true" /><span className="sr"> (opens a new tab)</span></a>
        <button type="button" className="save" aria-pressed={saved} onClick={() => onSave(!saved)}><Bookmark size={19} fill={saved ? "currentColor" : "none"} aria-hidden="true" />{saved ? "Saved" : "Save"}</button>
        <p className="note">Opens {hostOf(job.url)}. Seen on {own ? "the company's own site" : job.source} on {dateText(checkedOn)}. <a href={reportUrl(job.id, `${job.title} at ${job.company}`)} target="_blank" rel="noopener noreferrer">Wrong or closed? Report it</a></p>
        {others.length > 0 && (
          <div className="others">
            <h3>More at {job.company}</h3>
            {others.slice(0, 4).map((o) => <a key={o.id} href={hrefFor(o.id)} onClick={plainClick(() => onOpen(o.id))}>{o.title}<ChevronRight size={18} strokeWidth={2.2} aria-hidden="true" /></a>)}
          </div>
        )}
      </div>
    </div>
  );
};
