import type { Filters, ListKey } from "../core/filters";

export const MODE_LABEL: Readonly<Record<string, string>> = { "remote-pk": "Remote from Pakistan", remote: "Remote", hybrid: "Hybrid", onsite: "On-site" };

/** One choice in a single-choice filter, and what choosing it sets. */
export interface Choice { label: string; set: Partial<Filters>; on: (f: Filters) => boolean }
export type FilterDef = { key: string; label: string; list: ListKey } | { key: string; label: string; choices: readonly Choice[]; none: Partial<Filters> };

const years = [0, 1, 2, 3, 4, 5, 6, 8, 10].map((n): Choice => ({ label: n === 0 ? "Just starting" : n === 10 ? "10 years or more" : `${n} ${n === 1 ? "year" : "years"}`, set: { years: n }, on: (f) => f.years === n }));
const pay: Choice[] = [
  { label: "Shows any pay", set: { statesPay: true, minPay: null }, on: (f) => f.statesPay && f.minPay === null },
  ...[50_000, 100_000, 200_000, 300_000].map((n): Choice => ({ label: `PKR ${n.toLocaleString("en-US")} or more`, set: { statesPay: false, minPay: n }, on: (f) => f.minPay === n })),
];
const posted = [[1, "Last 24 hours"], [3, "Last 3 days"], [7, "Last 7 days"], [14, "Last 14 days"], [30, "Last 30 days"]] as const;

/** The filter buttons, in the order they appear. */
export const FILTERS: readonly FilterDef[] = [
  { key: "fields", label: "Kind of work", list: "fields" },
  { key: "skills", label: "Skills", list: "skills" },
  { key: "years", label: "Experience", choices: years, none: { years: null } },
  { key: "pay", label: "Pay", choices: pay, none: { statesPay: false, minPay: null } },
  { key: "modes", label: "Work type", list: "modes" },
  { key: "areas", label: "Area", list: "areas" },
  { key: "cities", label: "City", list: "cities" },
  { key: "levels", label: "Level", list: "levels" },
  { key: "days", label: "Date posted", choices: posted.map(([n, label]): Choice => ({ label, set: { days: n }, on: (f) => f.days === n })), none: { days: null } },
];

/** What an option is called on screen. Areas are stored as "City/Area" and shown with their city, because several cities have a DHA. */
export const optionLabel = (list: ListKey, value: string): string =>
  list === "modes" ? MODE_LABEL[value] ?? value : list === "areas" ? value.split("/").reverse().join(", ") : value;

/** Text for the button when the filter is on, or null when it is off. Values from a hand-made link are shown too, so nothing filters in secret. */
export const activeLabel = (def: FilterDef, f: Filters): string | null => {
  if ("list" in def) {
    const [first, ...more] = f[def.list];
    return first === undefined ? null : more.length === 0 ? optionLabel(def.list, first) : `${def.label} (${more.length + 1})`;
  }
  const known = def.choices.find((c) => c.on(f));
  if (known) return known.label;
  if (def.key === "years" && f.years !== null) return `${f.years} years`;
  if (def.key === "pay" && f.minPay !== null) return `PKR ${f.minPay.toLocaleString("en-US")} or more`;
  if (def.key === "days" && f.days !== null) return `Last ${f.days} days`;
  return null;
};
