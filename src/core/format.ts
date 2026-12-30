import type { Job, Pay } from "./schema";

const n = (v: number): string => v.toLocaleString("en-US");
const PERIOD = { month: "a month", hour: "an hour", year: "a year" } as const;

/** Pay in words, for example "PKR 60,000–80,000 a month". Only ever shows what the job itself states. */
export const payText = (pay: Pay): string => {
  const unit = pay.currency === "USD" ? "$" : "PKR ";
  const amount = pay.min !== null && pay.max !== null
    ? pay.min === pay.max ? `${unit}${n(pay.min)}` : `${unit}${n(pay.min)}–${n(pay.max)}`
    : pay.min !== null ? `From ${unit}${n(pay.min)}` : `Up to ${unit}${n(pay.max ?? 0)}`;
  return `${amount} ${PERIOD[pay.period]}`;
};

/** Experience in words, or null when the job does not say. */
export const yearsText = (job: Pick<Job, "yearsMin" | "yearsMax">): string | null => {
  const { yearsMin: a, yearsMax: b } = job;
  if (a === null) return b === null ? null : `Up to ${b} years`;
  if (b !== null && b !== a) return `${a}–${b} years`;
  return a === 0 ? "No experience needed" : `${a}+ ${a === 1 ? "year" : "years"}`;
};

/** Where the work is, for example "Lahore · Johar Town" or "Remote from Pakistan". */
export const placeText = (job: Job): string => {
  if (job.cities.length === 0) {
    if (job.workMode === "remote") return job.remoteFromPakistan === "yes" ? "Remote from Pakistan" : "Remote";
    return "City not stated";
  }
  const [city] = job.cities;
  const area = job.cities.length === 1 ? job.offices.find((o) => o.city === city)?.area : undefined;
  return area ? `${city} · ${area}` : job.cities.join(", ");
};

/**
 * The office in one short phrase for a list row. When the visitor has narrowed to one `city`, that city's office is
 * chosen and its name is left out, because the page already says it. A job in several cities never shows another city's area.
 */
export const shortPlace = (job: Job, city: string | null): string => {
  if (city !== null && job.cities.includes(city)) return job.offices.find((o) => o.city === city)?.area ?? city;
  const office = job.offices[0];
  if (office && job.cities.length <= 1) return `${office.area}, ${office.city}`;
  if (job.cities.length > 0) return job.cities.join(", ");
  return job.workMode === "remote" ? (job.remoteFromPakistan === "yes" ? "Remote from Pakistan" : "Remote") : "Pakistan";
};

/** "today", "3 days ago", "2 months ago". `today` is YYYY-MM-DD. */
export const agoText = (date: string, today: string): string => {
  const days = Math.max(0, Math.round((Date.parse(today) - Date.parse(date)) / 86_400_000));
  if (days === 0) return "today";
  if (days < 14) return days === 1 ? "yesterday" : `${days} days ago`;
  return days < 60 ? `${Math.round(days / 7)} weeks ago` : `${Math.round(days / 30)} months ago`;
};

/** A calendar date for people, for example "28 Dec 2026". */
export const dateText = (date: string): string =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
