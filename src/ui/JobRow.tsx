import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { agoText, payText, shortPlace, yearsText } from "../core/format";
import type { Logos } from "../core/logos";
import type { Match } from "../core/match";
import { allSkills, type Job } from "../core/schema";
import { Logo } from "./Logo";
import { MODE_LABEL } from "./options";

const SHOWN = 4;
export interface RowItem { job: Job; match: Match | null }
interface Props extends RowItem { logos: Logos; today: string; city: string | null; href: string; open: boolean; viewed: boolean; showScore: boolean; /** Skills named in the search. */ asked: readonly string[]; onToggle: (row: HTMLElement) => void; children?: ReactNode }

/** One job in the list. The row is a real link, so it can be opened in a new tab; a plain click opens the job in place. */
export const JobRow = ({ job, match, logos, today, city, href, open, viewed, showScore, asked, onToggle, children }: Props) => {
  // Green marks what the reader cares about: skills on their CV, or without one the skills they searched for.
  const have = new Set(match ? match.have : asked);
  const first = (s: string): number => (asked.includes(s) ? 2 : 0) + (have.has(s) ? 1 : 0);
  const skills = allSkills(job).toSorted((a, b) => first(b) - first(a));
  const pay = job.pay ? payText(job.pay).replace(" a month", "") : null;
  const facts = [yearsText(job), MODE_LABEL[job.workMode]].filter((v): v is string => Boolean(v));
  const [strong, ...rest] = pay ? [pay, ...facts] : facts;
  const score = match && showScore ? match.score : null;
  return (
    <li className={`job${open ? " open" : ""}${viewed ? " viewed" : ""}`} data-id={job.id}>
      <a className="row" href={href} aria-expanded={open} onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        onToggle(e.currentTarget);
      }}>
        <Logo company={job.company} logos={logos} />
        <span className="what">
          <strong className="title">{job.title}</strong>
          <span className="meta"><b>{job.company}</b>{[shortPlace(job, city), job.posted && agoText(job.posted, today)].filter(Boolean).join(", ")}{score !== null && pay && <b className="also">{pay}</b>}</span>
        </span>
        {!open && (
          <span className="chips">
            {skills.slice(0, SHOWN).map((s) => <span key={s} className={have.has(s) ? "chip has" : "chip"}>{s}</span>)}
            {skills.length > SHOWN && <span className="chip more">+{skills.length - SHOWN}<span className="sr"> more skills</span></span>}
          </span>
        )}
        {score !== null
          ? <span className="side score"><b>{score}</b>%<span className="sr"> match with your CV</span></span>
          : <span className="side">{strong && <b>{strong}</b>}{rest.length > 0 && <span>{rest.join(", ")}</span>}</span>}
        <span className="mark" aria-hidden="true"><Plus size={22} strokeWidth={2.2} /></span>
      </a>
      {open && <div className="inside-wrap"><div className="inside-clip">{children}</div></div>}
    </li>
  );
};
