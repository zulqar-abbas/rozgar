import { ChevronDown, X } from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { activeCount, countOptions, NO_FILTERS, type Filters } from "../core/filters";
import type { Job } from "../core/schema";
import { activeLabel, FILTERS, optionLabel, type FilterDef } from "./options";

interface Props { jobs: readonly Job[]; filters: Filters; today: string; onChange: (f: Filters) => void }

const Options = ({ def, jobs, filters, today, onChange, onDone }: Props & { def: FilterDef; onDone: () => void }) => {
  const [find, setFind] = useState("");
  // The order is set when the box opens, chosen options first, and then stays put, so nothing jumps while someone is ticking boxes.
  const order = useRef<Map<string, number> | null>(null);
  const all = useMemo(() => {
    if (!("list" in def)) return [];
    const counts = countOptions(jobs, filters, def.list, today);
    for (const v of [...filters[def.list], ...(order.current?.keys() ?? [])]) if (!counts.has(v)) counts.set(v, 0);
    const chosen = new Set(filters[def.list]);
    order.current ??= new Map([...counts].toSorted((a, b) => Number(chosen.has(b[0])) - Number(chosen.has(a[0])) || b[1] - a[1]).map(([v], i) => [v, i]));
    const place = order.current;
    return [...counts].toSorted((a, b) => (place.get(a[0]) ?? Infinity) - (place.get(b[0]) ?? Infinity) || b[1] - a[1]);
  }, [def, jobs, filters, today]);

  if (!("list" in def)) {
    return (
      // A mouse or finger picks one and is done. Arrow keys only move the choice, so every option can be reached; Enter closes.
      <div className="opts" onClick={(e) => { if (e.detail > 0 && e.target instanceof HTMLInputElement) onDone(); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onDone(); } }}>
        <label><input type="radio" name={def.key} checked={activeLabel(def, filters) === null} onChange={() => onChange({ ...filters, ...def.none })} />Any</label>
        {def.choices.map((c) => <label key={c.label}><input type="radio" name={def.key} checked={c.on(filters)} onChange={() => onChange({ ...filters, ...c.set })} />{c.label}</label>)}
      </div>
    );
  }
  const { list } = def;
  const seen = all.filter(([v]) => optionLabel(list, v).toLowerCase().includes(find.trim().toLowerCase())).slice(0, 100);
  return (
    <>
      {all.length > 9 && <input type="search" className="find" aria-label={`Find in ${def.label}`} placeholder="Type to find" value={find} onChange={(e) => setFind(e.target.value)} />}
      <div className="opts">
        {list === "skills" && filters.skills.length > 1 && <label className="every"><input type="checkbox" checked={filters.allSkills} onChange={(e) => onChange({ ...filters, allSkills: e.target.checked })} />Must have all of these</label>}
        {seen.map(([v, n]) => (
          <label key={v}>
            <input type="checkbox" checked={filters[list].includes(v)} onChange={(e) => onChange({ ...filters, [list]: e.target.checked ? [...filters[list], v] : filters[list].filter((x) => x !== v) })} />
            {optionLabel(list, v)}<data value={n}>{n.toLocaleString("en-US")}</data>
          </label>
        ))}
        {seen.length === 0 && <p>Nothing by that name.</p>}
      </div>
    </>
  );
};

/** One button per filter. Its box opens under it, or from the bottom of the screen on a phone. */
export const FilterBar = (props: Props) => {
  const { filters, onChange } = props;
  const [open, setOpen] = useState<string | null>(null);
  const [left, setLeft] = useState(0);
  const bar = useRef<HTMLDivElement>(null);
  const def = FILTERS.find((f) => f.key === open);
  const close = (): void => { bar.current?.querySelector<HTMLElement>(`[data-filter="${open}"]`)?.focus(); setOpen(null); };

  useEffect(() => {
    if (open === null) return;
    const away = (e: PointerEvent): void => { if (e.target instanceof Element && !e.target.closest(".drop, .filter")) setOpen(null); };
    const key = (e: KeyboardEvent): void => { if (e.key === "Escape") { bar.current?.querySelector<HTMLElement>(`[data-filter="${open}"]`)?.focus(); setOpen(null); } };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", key); };
  }, [open]);

  return (
    <div className="filters" ref={bar}>
      {FILTERS.map((f) => {
        const label = activeLabel(f, filters);
        return (
          <Fragment key={f.key}>
          <button type="button" data-filter={f.key} className={label ? "filter on" : "filter"} aria-expanded={open === f.key} aria-label={label ? `${f.label}: ${label}` : f.label}
            onClick={(e) => { setLeft(Math.max(0, Math.min(e.currentTarget.offsetLeft, (bar.current?.clientWidth ?? 0) - 350))); setOpen(open === f.key ? null : f.key); }}>
            {label ?? f.label}<ChevronDown size={16} strokeWidth={2.2} aria-hidden="true" />
          </button>
          {/* Right after its button, so the next Tab goes into the box. */}
          {def?.key === f.key && (
            <div className="drop" role="group" aria-label={f.label} style={{ left }} onBlur={(e) => { if (e.relatedTarget instanceof Element && !e.relatedTarget.closest(`.drop, [data-filter="${f.key}"]`)) setOpen(null); }}>
              <Options {...props} def={f} onDone={close} />
              <button type="button" className="done" onClick={close}>Done</button>
            </div>
          )}
          </Fragment>
        );
      })}
      {filters.companySiteOnly && <button type="button" className="filter on" onClick={() => onChange({ ...filters, companySiteOnly: false })} aria-label="Remove: on the company's own site">On the company's own site<X size={16} aria-hidden="true" /></button>}
      {(activeCount(filters) > 0 || filters.q !== "") && <button type="button" className="clear" onClick={() => { setOpen(null); onChange({ ...NO_FILTERS, sort: filters.sort }); bar.current?.querySelector<HTMLElement>(".filter")?.focus(); }}>Clear all</button>}
    </div>
  );
};
