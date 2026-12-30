import { useCallback, useEffect, useMemo, useState } from "react";
import { fromQuery, toQuery, type Filters } from "../core/filters";

interface Route { path: string; search: string }
const read = (): Route => ({ path: window.location.pathname, search: window.location.search });
const JOB = /^\/jobs\//;
/** Set on history entries this site added on top of the list, so closing can step back instead of adding another entry. */
const LAYER = { layer: true };
const onLayer = (): boolean => (window.history.state as { layer?: boolean } | null)?.layer === true;

/**
 * Keeps the whole search in the address bar, so reload, Back and shared links work.
 * `/jobs/{id}` opens a job inside the list, `/ai` and `/about` are pages, anything else is the list.
 */
export const useRoute = () => {
  const [route, setRoute] = useState<Route>(read);

  useEffect(() => {
    // Jobs open inside the list, so Back must not move the page under the reader.
    window.history.scrollRestoration = "manual";
    const sync = (): void => setRoute(read());
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  const go = useCallback((url: string, how: "push" | "replace", state: unknown = null) => {
    window.history[how === "push" ? "pushState" : "replaceState"](state, "", url);
    setRoute(read());
  }, []);
  /** Leaves an open job or the AI page. Steps back when we added the entry, so Back never reopens what was just closed. */
  const close = useCallback(() => {
    if (onLayer()) window.history.back();
    else go(`/${window.location.search}`, "replace");
  }, [go]);

  const openPage = useCallback((path: string) => { go(`${path}${window.location.search}`, onLayer() ? "replace" : "push", LAYER); window.scrollTo(0, 0); }, [go]);

  return {
    filters: useMemo(() => fromQuery(new URLSearchParams(route.search)), [route.search]),
    jobId: /^\/jobs\/([a-z0-9-]+)\/?$/.exec(route.path)?.[1] ?? null,
    isAiPage: /^\/ai\/?$/.test(route.path),
    isAboutPage: /^\/about\/?$/.test(route.path),
    search: route.search,
    /** Filter changes replace the current entry, so Back leaves the search instead of undoing each choice. They also close an open job. */
    setFilters: useCallback((next: Filters) => {
      const query = toQuery(next).toString();
      go(query ? `/?${query}` : "/", "replace");
    }, [go]),
    /** The first job adds one history entry; moving on to another job reuses it. */
    openJob: useCallback((id: string) => {
      // Someone who arrived on a job by a direct link has no list behind it, so the next job takes its place too.
      const landed = !onLayer() && JOB.test(window.location.pathname);
      go(`/jobs/${id}${window.location.search}`, onLayer() || landed ? "replace" : "push", landed ? null : LAYER);
    }, [go]),
    openAi: useCallback(() => openPage("/ai"), [openPage]),
    openAbout: useCallback(() => openPage("/about"), [openPage]),
    close,
  };
};
