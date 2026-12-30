import type { Profile } from "../core/cv";

/** Matching needs at least one skill or kind of work. Years and city alone would rank nothing. */
export const usable = (p: Profile): boolean => p.skills.length > 0 || p.fields.length > 0;

/** One line saying what the list is ranked by, for example "Full-stack, 8 years, Johar Town, Lahore, 12 skills". */
export const profileText = (p: Profile): string =>
  [p.fields[0], p.years === null ? null : `${p.years} ${p.years === 1 ? "year" : "years"}`, p.city && (p.area ? `${p.area}, ${p.city}` : p.city), p.skills.length > 0 ? `${p.skills.length} ${p.skills.length === 1 ? "skill" : "skills"}` : null]
    .filter(Boolean).join(", ");
