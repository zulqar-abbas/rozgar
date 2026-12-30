import { useDeferredValue, useMemo } from "react";
import type { Profile } from "../core/cv";
import { NO_FILTERS, type Filters } from "../core/filters";
import { rankJobs } from "../core/match";
import { createSearch, type Found, type Places } from "../core/search";
import { isOpen, type Job } from "../core/schema";
import type { RowItem } from "./JobRow";

export interface Jobs {
  jobs: Job[];
  rows: RowItem[];
  pool: Job[];
  /** How many rows, from the top, are best matches for the typed text. */
  best: number;
  /** What the typed text was read as. */
  reading: Pick<Found, "read" | "notes" | "places" | "skills">;
  /** The places a text names, for deciding what a new search replaces. */
  placesIn: (text: string) => Places;
}

/**
 * Turns the list, the filters and an optional CV into rows. `pool` is what the filter counts are counted from:
 * with a CV it holds only matches, so the number beside an option is the number of rows it gives.
 */
export const useJobs = (all: readonly Job[] | undefined, filters: Filters, profile: Profile | null, today: string): Jobs => {
  const slow = useDeferredValue(filters);
  const jobs = useMemo(() => (all ?? []).filter((j) => isOpen(j, today)), [all, today]);
  const search = useMemo(() => createSearch(jobs), [jobs]);
  const pool = useMemo(() => {
    const hits = search.run({ ...NO_FILTERS, q: slow.q }, today);
    return profile ? rankJobs(hits, profile).map((m) => m.job) : hits;
  }, [search, slow.q, profile, today]);
  const { rows, best, reading } = useMemo(() => {
    const { jobs: found, best: top, read, notes, places, skills } = search.find(slow, today);
    const reading = { read, notes, places, skills };
    if (!profile) return { rows: found.map((job): RowItem => ({ job, match: null })), best: top, reading };
    const order = new Map(found.map((j, i) => [j.id, i]));
    const at = (r: RowItem): number => order.get(r.job.id) ?? 0;
    const ranked = rankJobs(found, profile).map((match): RowItem => ({ job: match.job, match }));
    if (slow.sort !== "best") return { rows: ranked.toSorted((a, b) => at(a) - at(b)), best: ranked.length, reading };
    // What was typed comes first, the CV second: best matches for the text stay on top and are ordered by the CV.
    const first = ranked.filter((r) => at(r) < top);
    return { rows: [...first, ...ranked.filter((r) => at(r) >= top)], best: first.length, reading };
  }, [search, slow, profile, today]);
  return { jobs, rows, pool, best, reading, placesIn: search.places };
};
