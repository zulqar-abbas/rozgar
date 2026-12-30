import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Profile } from "../core/cv";
import { NO_FILTERS, type Filters, type Sort } from "../core/filters";
import { scoreJob } from "../core/match";
import { todayInPakistan, type Job } from "../core/schema";
import { REPO, SITE_NAME, SITE_TITLE } from "../core/site";
import type { Places } from "../core/search";
import { AboutPage } from "./AboutPage";
import { AiPage } from "./AiPage";
import { Count } from "./Count";
import { CvDialog } from "./CvDialog";
import { profileText } from "./cvText";
import { FilterBar } from "./FilterBar";
import { Header, ThemeButton } from "./Header";
import { JobInside } from "./JobInside";
import { JobRow, type RowItem } from "./JobRow";
import { plainClick } from "./links";
import { Reading } from "./Reading";
import { SearchBar } from "./SearchBar";
import { useDataset } from "./useDataset";
import { useJobs } from "./useJobs";
import { useRoute } from "./useRoute";
import { useStoredIds } from "./useStored";

const PAGE = 20;
const NO_LOGOS = {};
const DAY = 86_400_000;

const placeName = (f: Filters, typed: Places): string => {
  if (f.areas.length === 1) return `in ${f.areas[0]?.split("/").reverse().join(", ") ?? ""}`;
  if (typed.area) return `in ${typed.area}`;
  if (f.cities.length === 0 && typed.cities.length === 1) return `in ${typed.cities[0]}`;
  if (f.cities.length === 1) return `in ${f.cities[0]}`;
  if (f.cities.length > 1) return `in ${f.cities.length} cities`;
  return typed.remote || (f.modes.length === 1 && f.modes[0] === "remote-pk") ? "from home" : "in Pakistan";
};
/** Heading over a run of jobs when the list is sorted by date. */
const ageGroup = (job: Job, today: string): string => {
  if (job.posted === null) return "No date shown";
  const d = Math.round((Date.parse(today) - Date.parse(job.posted)) / DAY);
  return d < 1 ? "Today" : d < 2 ? "Yesterday" : d < 8 ? "This week" : d < 31 ? "This month" : "Earlier";
};

/** The whole site: one searchable list where jobs open in place, CV matching, saved jobs and the AI page. */
export const App = () => {
  const { data, failed, retry } = useDataset();
  const route = useRoute();
  const { filters, jobId } = route;
  const [today] = useState(() => todayInPakistan(new Date()));
  const [profile, setProfile] = useState<Profile | null>(null);
  const [cvOpen, setCvOpen] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [saved, setSaved] = useStoredIds("saved-jobs");
  const [viewed, setViewed] = useStoredIds("viewed-jobs");
  const { jobs, rows: found, pool, best, reading, placesIn } = useJobs(data?.jobs, filters, profile, today);
  const anchor = useRef<{ id: string; top: number } | null>(null);
  const reveal = useRef<string | null>(null);

  const byId = useMemo(() => new Map(jobs.map((j) => [j.id, j])), [jobs]);
  const kinds = useMemo(() => [...new Set(jobs.map((j) => j.field))].toSorted(), [jobs]);
  // Saved jobs ignore the search, so a saved job can never seem lost.
  const rows = useMemo<RowItem[]>(() => (savedOnly ? jobs.filter((j) => saved.has(j.id)).map((job) => ({ job, match: profile ? scoreJob(job, profile) : null })) : found), [savedOnly, jobs, saved, profile, found]);
  const job = jobId ? byId.get(jobId) ?? null : null;
  const shown = useMemo<RowItem[]>(() => {
    const page = rows.slice(0, limit);
    // A shared link, or "More at", can point at a job outside the rows on screen. It then goes on top.
    return job && !page.some((r) => r.job.id === job.id) ? [{ job, match: profile ? scoreJob(job, profile) : null }, ...page] : page;
  }, [rows, limit, job, profile]);

  useEffect(() => setLimit(PAGE), [filters, profile, savedOnly]);
  useEffect(() => { document.title = job ? `${job.title} at ${job.company} | ${SITE_NAME}` : route.isAiPage ? `For AI agents: ${SITE_NAME}` : route.isAboutPage ? `Why this exists: ${SITE_NAME}` : SITE_TITLE; }, [job, route.isAiPage, route.isAboutPage]);
  useEffect(() => { if (job) setViewed(job.id, true); }, [job, setViewed]);
  useLayoutEffect(() => {
    // The job that was open above may just have closed. Keep the row that was clicked under the finger.
    const row = (id: string): Element | null => document.querySelector(`.job[data-id="${id}"]`);
    if (anchor.current) {
      const { id, top } = anchor.current;
      const moved = (): number => (row(id)?.getBoundingClientRect().top ?? top) - top;
      window.scrollBy(0, moved());
      // Near the top of the page there is nothing left to scroll, so the rest of the way is a short slide instead of a jump.
      const rest = moved();
      if (Math.abs(rest) > 1 && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) document.querySelector(".list")?.animate([{ transform: `translateY(${-rest}px)` }, { transform: "none" }], { duration: 280, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
    if (reveal.current) {
      row(reveal.current)?.scrollIntoView({ block: "start" });
      row(reveal.current)?.querySelector<HTMLElement>(".row")?.focus({ preventScroll: true });
    }
    anchor.current = null;
    reveal.current = null;
  }, [jobId]);

  const change = (next: Filters): void => {
    setSavedOnly(false);
    // A place typed now replaces one chosen before with a button. Otherwise "karachi" with Lahore on would find nothing.
    const typed = next.q !== filters.q && (next.cities.length > 0 || next.areas.length > 0 || next.modes.includes("remote-pk")) ? placesIn(next.q) : null;
    const replaces = typed !== null && (typed.cities.length > 0 || typed.remote);
    route.setFilters(replaces ? { ...next, cities: [], areas: [], modes: next.modes.filter((m) => m !== "remote-pk") } : next);
  };
  const openCv = (): void => setCvOpen(true);
  if (route.isAboutPage) return <AboutPage data={data} onBack={route.close} />;
  if (route.isAiPage) return <AiPage count={data ? jobs.length : null} onBack={route.close} />;

  const everywhere = placeName(filters, reading.places);
  // "223 matches" says enough on its own when no place was chosen.
  const place = profile && everywhere === "in Pakistan" ? "" : everywhere;
  const count = rows.length;
  const noun = savedOnly ? `saved ${count === 1 ? "job" : "jobs"}` : profile ? (count === 1 ? "match" : "matches") : count === 1 ? "job" : "jobs";
  const typedCity = filters.cities.length === 0 && reading.places.cities.length === 1 ? reading.places.cities[0] ?? null : null;
  const city = savedOnly ? null : filters.cities.length === 1 ? filters.cities[0] ?? null : typedCity;
  const stillOpen = jobs.reduce((n, j) => n + (saved.has(j.id) ? 1 : 0), 0);
  // With text typed, the list has two parts: jobs that are what was asked for, and jobs that only touch on it.
  const split = filters.q.trim() !== "" && filters.sort === "best" && !savedOnly && best > 0 && best < count;
  const hrefFor = (id: string): string => `/jobs/${id}${route.search}`;
  const sorts: [Sort, string][] = [["best", profile ? "Best match" : "Best"], ["newest", "Newest"], ["pay", "Highest pay"]];
  return (
    <>
      <Header hasCv={profile !== null} onCv={openCv} onAi={route.openAi} onAbout={route.openAbout} onHome={() => { change(NO_FILTERS); window.scrollTo(0, 0); }} />
      <div className="sticky"><div className="wrap"><SearchBar filters={filters} typed={reading.places} onChange={change} /><FilterBar jobs={pool} filters={filters} today={today} onChange={change} /></div></div>
      <main className="wrap">
        <div className="top">
          <h1>{data && <><span aria-hidden="true"><Count value={count} /> {noun} {!savedOnly && <span className="where">{place}</span>}</span><span className="sr" role="status">{count.toLocaleString("en-US")} {noun} {savedOnly ? "" : place}</span></>}{!data && (failed ? "No connection" : "Loading jobs…")}</h1>
          <div className="sorts" role="group" aria-label="Sort and view">
            {sorts.map(([v, label]) => <button key={v} type="button" aria-pressed={!savedOnly && filters.sort === v} onClick={() => change({ ...filters, sort: v })}>{label}</button>)}
            {(stillOpen > 0 || savedOnly) && <button type="button" aria-pressed={savedOnly} onClick={() => { if (jobId) route.close(); setSavedOnly(!savedOnly); }}>Saved ({stillOpen})</button>}
          </div>
        </div>
        {!savedOnly && filters.q.trim() !== "" && <Reading {...reading} onChange={(q) => change({ ...filters, q })} />}
        {profile && <div className="ranked"><p><b>Ranked for you:</b> {profileText(profile)}</p><button type="button" onClick={openCv}>Change</button><button type="button" onClick={() => setProfile(null)}>Remove CV</button></div>}
        {data && jobId && !job && <p className="notice">That job has closed or was removed. These are still open.</p>}
        {failed && <div className="empty"><p>The job list did not load. Check your connection and try again.</p><button type="button" className="pill" onClick={retry}>Try again</button></div>}
        {data && count === 0 && (savedOnly
          ? <div className="empty"><p>You have no saved jobs that are still open.</p><button type="button" className="pill" onClick={() => setSavedOnly(false)}>Back to all jobs</button></div>
          : <div className="empty"><p>{profile ? "Nothing here is close to your CV." : "No jobs fit all of that."} Try removing a filter or using another word.</p><button type="button" className="pill" onClick={() => { setProfile(null); change(NO_FILTERS); }}>{profile ? "Clear filters and CV" : "Clear search and filters"}</button></div>)}
        <ul className="list">
          {shown.map(({ job: j, match }, i) => {
            const group = filters.sort === "newest" && !savedOnly ? ageGroup(j, today) : null;
            const before = shown[i - 1];
            const extra = shown.length - Math.min(limit, rows.length); // A job on top from a link is outside both parts.
            const part = !split ? null : i === extra ? `${best.toLocaleString("en-US")} best ${best === 1 ? "match" : "matches"}` : i === extra + best ? `${(count - best).toLocaleString("en-US")} related. The post only mentions it, or leaves part of it out` : null;
            const isOpenRow = j.id === job?.id;
            return (
              <Fragment key={j.id}>
                {part && <li className="age">{part}</li>}
                {group && (!before || ageGroup(before.job, today) !== group) && <li className="age">{group}</li>}
                <JobRow job={j} match={match} logos={data?.logos ?? NO_LOGOS} today={today} city={city} href={hrefFor(j.id)} open={isOpenRow} viewed={viewed.has(j.id)} asked={reading.skills} showScore={savedOnly || filters.sort === "best"}
                  onToggle={(row) => { anchor.current = { id: j.id, top: row.parentElement?.getBoundingClientRect().top ?? 0 }; if (isOpenRow) route.close(); else route.openJob(j.id); }}>
                  {isOpenRow && data && <JobInside job={j} match={match} checkedOn={data.checkedOn} saved={saved.has(j.id)} onSave={(on) => setSaved(j.id, on)} others={jobs.filter((o) => o.company === j.company && o.id !== j.id)} hrefFor={hrefFor} onOpen={(id) => { reveal.current = id; route.openJob(id); }} />}
                </JobRow>
              </Fragment>
            );
          })}
        </ul>
        {count > limit && <button type="button" className="more-jobs" onClick={() => setLimit(limit + PAGE)}>Show more</button>}
      </main>
      {cvOpen && <CvDialog profile={profile} today={today} matches={found.length} kinds={kinds} onProfile={(p) => { setSavedOnly(false); setProfile(p); }} onClose={() => { setCvOpen(false); window.scrollTo(0, 0); }} />}
      <footer className="wrap foot">
        <p>Every job here was seen on the company's own site. A post can close at any time, so confirm there before you apply. Logos belong to their companies. No sign-up and no tracking, and your CV never leaves your browser.</p>
        <nav aria-label="About the site">
          <a href="/about" onClick={plainClick(route.openAbout)}>Why this exists</a>
          <a href={REPO} target="_blank" rel="noopener noreferrer">Open source on GitHub</a>
          <a href="/ai" onClick={plainClick(route.openAi)}>Use it from Claude or ChatGPT</a>
        </nav>
        <ThemeButton />
      </footer>
    </>
  );
};
