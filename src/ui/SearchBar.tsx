import { Search, X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Filters } from "../core/filters";
import type { Places as Typed } from "../core/search";

const REMOTE = "remote-pk";
const CITIES = ["Lahore", "Karachi", "Islamabad"] as const;

/** The place button that is on: a city, "remote", "" for everywhere, or null when the filters are something else. */
const placeOf = (f: Filters, typed: Typed): string | null => {
  const remote = f.modes.includes(REMOTE);
  if (f.cities.length === 0 && !remote && (typed.cities.length > 0 || typed.remote)) return typed.cities.length > 0 ? (typed.cities.length === 1 && !typed.remote ? typed.cities[0] ?? null : null) : "remote";
  if (f.cities.length === 0) return remote ? "remote" : "";
  return f.cities.length === 1 && !remote ? f.cities[0] ?? null : null;
};

const Places = ({ filters, typed, onChange, className }: { filters: Filters; typed: Typed; onChange: (f: Filters) => void; className: string }) => {
  const now = placeOf(filters, typed);
  const modes = filters.modes.filter((m) => m !== REMOTE);
  const pick = (cities: string[], remote = false): void =>
    // A button replaces a place that was typed, so "react karachi" and then Lahore looks in Lahore.
    onChange({ ...filters, q: typed.cities.length > 0 || typed.remote ? typed.without : filters.q, cities, areas: [], modes: remote ? [REMOTE] : modes });
  return (
    <div className={`places ${className}`} role="group" aria-label="Place">
      <button type="button" aria-pressed={now === ""} onClick={() => pick([])}>All</button>
      {CITIES.map((c) => <button key={c} type="button" aria-pressed={now === c} onClick={() => pick([c])}>{c}</button>)}
      <button type="button" aria-pressed={now === "remote"} onClick={() => pick([], true)}>Remote</button>
    </div>
  );
};

/** One search box that filters while you type, with the main places beside it. "/" jumps to it. */
export const SearchBar = ({ filters, typed, onChange }: { filters: Filters; typed: Typed; onChange: (f: Filters) => void }) => {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select")) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <div role="search">
      <div className="search">
        <Search size={27} strokeWidth={2.2} aria-hidden="true" />
        <input ref={input} type="search" aria-label="Search jobs" placeholder="React, Johar Town, 100k" autoComplete="off" maxLength={200} enterKeyHint="search" value={filters.q}
          onChange={(e) => onChange({ ...filters, q: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
        <Places filters={filters} typed={typed} onChange={onChange} className="in-box" />
        {filters.q !== "" && <button type="button" className="wipe" aria-label="Clear the search text" onClick={() => { onChange({ ...filters, q: "" }); input.current?.focus(); }}><X size={22} /></button>}
      </div>
      <Places filters={filters} typed={typed} onChange={onChange} className="below" />
    </div>
  );
};
