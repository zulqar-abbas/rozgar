import { useCallback, useState } from "react";

const MAX = 500;
const read = (key: string): ReadonlySet<string> => {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return new Set(Array.isArray(raw) ? raw.filter((v): v is string => typeof v === "string") : []);
  } catch {
    // Storage can be blocked or edited by hand. The list still works, it just starts empty.
    return new Set();
  }
};

/** A set of job ids kept in this browser only (saved and viewed jobs). Nothing from a CV is ever stored. */
export const useStoredIds = (key: string): [ReadonlySet<string>, (id: string, on: boolean) => void] => {
  const [ids, setIds] = useState(() => read(key));
  const set = useCallback((id: string, on: boolean) => setIds((old) => {
    if (old.has(id) === on) return old;
    const next = new Set([...[...old].filter((x) => x !== id), ...(on ? [id] : [])].slice(-MAX));
    try { localStorage.setItem(key, JSON.stringify([...next])); } catch { /* Full or blocked storage: keep it for this visit only. */ }
    return next;
  }), [key]);
  return [ids, set];
};
