import areaData from "./data/areas.json";
import fieldData from "./data/fields.json";
import skillData from "./data/skills.json";

/** What we read from a CV. The visitor can correct every part before it is used. */
export interface Profile {
  skills: string[];
  /** Kinds of work, using the same names as `Job.field`, strongest first. */
  fields: string[];
  years: number | null;
  city: string | null;
  /** Neighbourhood inside `city`, for example "Johar Town". */
  area: string | null;
}

export const EMPTY_PROFILE: Profile = { skills: [], fields: [], years: null, city: null, area: null };

const SKILLS = skillData.map((s) => ({ name: s.name, re: new RegExp(s.pattern, `${s.flags}u`.replace("u", "")) }));
const FIELDS = fieldData.map((f) => ({ name: f.name, re: new RegExp(f.pattern, f.flags) }));
const AREAS: Record<string, { name: string; pattern: string }[]> = areaData;

/** Every skill name the site knows, for the "add a skill" box. */
export const SKILL_NAMES: readonly string[] = SKILLS.map((s) => s.name);
/** Neighbourhoods we can recognise in a city. */
export const areaNames = (city: string): string[] => (AREAS[city] ?? []).map((a) => a.name);

const CITIES: readonly [string, RegExp][] = [
  ["Lahore", /\blahore\b/i], ["Karachi", /\bkarachi\b/i], ["Islamabad", /\bislamabad\b/i], ["Rawalpindi", /\brawalpindi\b/i],
  ["Faisalabad", /\bfaisalabad\b/i], ["Multan", /\bmultan\b/i], ["Peshawar", /\bpeshawar\b/i], ["Hyderabad", /\bhyderabad\b/i],
];
const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const SUBJECT = "(?:in|computer|software|information|data|electrical|electronics?|artificial|business|cs|it|se|ai)";
/** Words that mark study. "MS" and "BS" need a subject after them, because "MS SQL" and "MS Office" are not degrees. */
const STUDY = new RegExp(`universit|college|\\bschool\\b|bachelor|\\bmaster'?s\\b|\\bmaster (?:of|in)\\b|\\b[bm]\\.?sc\\b|\\b[bm]\\.?s\\.?(?=\\s*\\(|\\s+${SUBJECT}\\b|\\s*$)|\\bbs(?:cs|se|it)\\b|\\bdegree|\\bintermediate (?:in|\\()|matric|\\bf\\.?sc\\b|\\bc?gpa\\b|education`, "i");
/** Section headings of a CV. Everything under a study heading is study until the next heading. */
const HEADINGS: readonly [section: "study" | "work" | "other", re: RegExp][] = [
  ["study", /^(?:academic|education|educational|qualifications?|certifications?|certificates?|courses|training)\b/i],
  ["work", /^(?:(?:work|professional|employment|relevant|job|industry|career)\s+)*(?:experiences?|history|employment)$/i],
  ["other", /^(?:(?:technical|key|core|professional|personal|career|other|selected|notable|side)\s+)*(?:skills?|projects?|summary|profile|objective|languages?|interests|hobbies|awards|achievements|references?|tools|technologies|publications)\b/i],
];
/** The section a line opens, or null when it is not a heading. Headings are short and end in no sentence. */
const headingOf = (line: string): "study" | "work" | "other" | null => {
  const words = line.replace(/[:\s–—-]+$/, "");
  if (words.length > 40 || /[.,|\d]/.test(words)) return null;
  return HEADINGS.find(([, re]) => re.test(words))?.[0] ?? null;
};

const monthIndex = (month: string | undefined, year: string, fallback: number): number => {
  const m = month ? MONTHS.indexOf(month.slice(0, 3).toLowerCase()) : -1;
  return Number(year) * 12 + (m >= 0 ? m : fallback);
};

/** Years worked, from an explicit statement or else from job dates. Overlapping jobs count once and study dates are skipped. */
const readYears = (text: string, lines: readonly string[], today: string): number | null => {
  const said = /(\d{1,2})(?:\.\d)?\s*\+?\s*years?(?:\s+of)?(?:\s+[\w-]+){0,4}\s+experience|experience\s*(?:of|:)?\s*(\d{1,2})\s*\+?\s*years?/i.exec(text);
  const stated = Number(said?.[1] ?? said?.[2] ?? NaN);
  if (Number.isFinite(stated) && stated <= 45) return stated;

  const now = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1;
  const range = /(?:\b([A-Za-z]{3,9})\.?,?\s+|\b\d{1,2}[/.])?((?:19|20)\d{2})\s*(?:-|–|—|to)\s*(?:(?:([A-Za-z]{3,9})\.?,?\s+|\d{1,2}[/.])?((?:19|20)\d{2})|(present|current|now|today|(?:till |to )?date|ongoing))/gi;
  const spans: [number, number][] = [];
  const near = (line: string | undefined): string => (line === undefined || headingOf(line) ? "" : line);
  let section: ReturnType<typeof headingOf> = null;
  lines.forEach((line, i) => {
    section = headingOf(line) ?? section;
    if (section === "study") return;
    // Under a work heading every date is work, even at a university. Without one, the neighbouring lines tell.
    if (section !== "work" && [near(lines[i - 1]), line, near(lines[i + 1])].some((l) => STUDY.test(l))) return;
    for (const m of line.matchAll(range)) {
      const from = monthIndex(m[1], m[2] ?? "", 0);
      const to = m[5] ? now : monthIndex(m[3], m[4] ?? "", 11);
      if (to >= from && to <= now + 1 && from > now - 45 * 12) spans.push([from, to + 1]);
    }
  });
  if (spans.length === 0) return null;
  let months = 0;
  let end = -Infinity;
  for (const [a, b] of spans.toSorted((x, y) => x[0] - y[0])) {
    months += Math.max(0, b - Math.max(a, end));
    end = Math.max(end, b);
  }
  return Math.round(months / 12);
};

/** Contact details sit at the top of a CV, so the first lines decide the city; employers' cities further down only count if nothing is there. */
const readPlace = (text: string, lines: readonly string[]): Pick<Profile, "city" | "area"> => {
  const head = lines.slice(0, 14).join("\n");
  const find = (s: string): string | null => CITIES.find(([, re]) => re.test(s))?.[0] ?? null;
  const city = find(head) ?? find(text);
  if (!city) return { city: null, area: null };
  const area = (AREAS[city] ?? []).find((a) => new RegExp(a.pattern, "i").test(head))?.name ?? null;
  return { city, area };
};

/** The headline counts most, then short lines that look like job titles. */
const readFields = (lines: readonly string[]): string[] => {
  const score = new Map<string, number>();
  lines.forEach((line, i) => {
    if (line.length > 90 || STUDY.test(line)) return;
    if (!/engineer|developer|lead|manager|designer|analyst|architect|executive|officer|specialist|consultant|intern|scientist|writer|accountant|recruiter|tester|administrator|associate/i.test(line)) return;
    const hit = FIELDS.find((f) => f.re.test(line));
    if (hit) score.set(hit.name, (score.get(hit.name) ?? 0) + (i < 4 ? 5 : 1));
  });
  return [...score].toSorted((a, b) => b[1] - a[1]).slice(0, 3).map(([name]) => name);
};

/**
 * Reads a CV's plain text. Pure and offline: nothing is sent or stored, which is the promise the site makes.
 * `today` (YYYY-MM-DD) closes "2021 – Present" ranges.
 */
export const readCv = (raw: string, today: string): Profile => {
  const text = raw.slice(0, 60_000).replace(/[^\S\n]+/g, " ").replace(/\s*\n\s*/g, "\n");
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  return {
    skills: SKILLS.filter((s) => s.re.test(text)).map((s) => s.name),
    fields: readFields(lines),
    years: readYears(text, lines, today),
    ...readPlace(text, lines),
  };
};
