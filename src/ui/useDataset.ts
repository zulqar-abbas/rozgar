import { useCallback, useEffect, useState } from "react";
import type { Logos } from "../core/logos";
import type { Dataset } from "../core/schema";

/** `public/data/jobs.json`, written by `scripts/build-data.ts`. */
export type SiteData = Dataset & { logos: Logos };

/** Loads the published list once. It was validated when the site was built, so it is trusted here. */
export const useDataset = (): { data: SiteData | null; failed: boolean; retry: () => void } => {
  const [data, setData] = useState<SiteData | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const stop = new AbortController();
    fetch("/data/jobs.json", { signal: stop.signal })
      .then(async (r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); setData((await r.json()) as SiteData); setFailed(false); })
      .catch((e: unknown) => { if (!stop.signal.aborted) { console.error("Job list did not load", e); setFailed(true); } });
    return () => stop.abort();
  }, [attempt]);
  return { data, failed, retry: useCallback(() => setAttempt((n) => n + 1), []) };
};
