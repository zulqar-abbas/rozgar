/** Reads the facts of one job from its own words: kind of work, level, experience, skills, dates. Pure functions, no guessing. */
import fieldData from "../../src/core/data/fields.json";
import skillData from "../../src/core/data/skills.json";
import type { Job } from "../../src/core/schema";
import { ABOUT_COMPANY, NEGATED, ROLE } from "./patterns";
import { labelled } from "./places";

const FIELDS = fieldData.map((f) => ({ name: f.name, re: new RegExp(f.pattern, f.flags) }));
const SKILLS = skillData.map((s) => ({ name: s.name, re: new RegExp(s.pattern, s.flags), all: new RegExp(s.pattern, `${s.flags}g`) }));

/** The kind of work a title names, using the site's own names. */
export const fieldOf = (title: string): string => FIELDS.find((f) => f.re.test(title))?.name ?? "Other";

/** A title without the clutter around it: "Hiring: React Developer - Example Co" becomes "React Developer". */
export const tidyTitle = (raw: string, company: string): string => {
  let t = raw.slice(0, 300).normalize("NFKC").replace(/[\u{1F000}-\u{1FFFF}\u2600-\u27BF\uFE0F*]/gu, "").trim();
  for (let i = 0; i < 2; i += 1) t = t.replace(/^(karachi (?=[a-z])|(view job|product view job|new|hot|urgent(ly)?( hiring| required)?|we are hiring|hiring|now hiring|job title|title|position|apply for|details|category|job opportunity|open position for|job description for|job for|looking for)\b\s*[:!–-]*)\s*/i, "");
  t = t.replace(new RegExp(`\\s*[|–—-]\\s*${company.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}.*$`, "i"), "")
    .replace(/\s+(on-?site|remote|hybrid)?\s*[·•]\s.*$/, "").replace(/(?<=[a-z])(FULL TIME|Full[- ]Time|Part[- ]Time).*$/, "")
    .replace(/\s+jobs?( in (lahore|karachi|islamabad).*)?$/i, "").replace(/(?<=[a-z)])\s+(Lahore|Karachi|Islamabad)( Cantt\.?)?( G\.P\.O\.?)?(,.*)?$/, "").replace(/\s+new$/, "");
  const short = t.replace(/\s+(Data & AI|Engineering|Security|IoT|Design|Marketing|Sales)?\s*(Remote|Hybrid|Islamabad|Lahore|Karachi)?,?\s*(Pakistan)?\s*Full[- ]?time\b.*$/i, "");
  if (ROLE.test(short)) t = short;
  return t.replace(/(?<=[a-z)])\s+(Lahore|Karachi|Islamabad)\s+(On-?site|Remote|Hybrid)\b.*$/, "").replace(/^\d+\.?\s+|\s*\(\d{1,2}\)$/g, "")
    .replace(/[\s,]*,\s*(Lahore|Karachi|Islamabad)?\s*$/, "").replace(/\s+/g, " ").replace(/\b(\w{3,}) \1\b/gi, "$1").replace(/^[ \-–|:·,!]+|[ \-–|:·,!]+$/g, "");
};

const spelled = (text: string): string => text.toLowerCase().replace(/full[- ]?stack/g, "fullstack").replace(/front[- ]?end/g, "frontend").replace(/back[- ]?end/g, "backend")
  .replace(/\bsr\b\.?/g, "senior").replace(/\bjr\b\.?/g, "junior").replace(/\bdeveloper\b/g, "engineer").replace(/\.js\b/g, "").replace(/[^a-z0-9+#.]+/g, " ").trim();
/** Words in a title that say where or how, not what. */
const PLACE_WORDS = /\b(lahore|karachi|islamabad|rawalpindi|pakistan|remote|hybrid|on-?site|in-?office|full-?time|part-?time)\b/gi;
/** The whole title in one spelling. Only equal keys are the same job: "Engineer - Java" and "Engineer - Python" are not. */
export const sameTitleKey = (title: string): string => spelled(title.replace(PLACE_WORDS, " "));
/** The main part of a title, for finding it on a page. Two spellings of the same title give the same key: "Sr. React.js Developer (Lahore)" and "Senior React Engineer". */
export const titleKey = (title: string): string => spelled((title.replace(/\(.*?\)|\[.*?\]|\{.*?[\]}]/g, " ").split(/\s[-–—|]\s|,/)[0] ?? "")).trim();
/** True when a page shows this title, in any of those spellings. A single word such as "Engineer" proves nothing, so then the whole title must be there. */
export const showsTitle = (page: string, title: string): boolean => {
  const short = titleKey(title), key = short.includes(" ") ? short : spelled(title);
  return key !== "" && ` ${spelled(page)} `.includes(` ${key} `);
};

/** Experience asked for, in years. `max` is null when there is no upper limit. */
export interface Years { min: number; max: number | null }
const WORDS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
/** The first experience requirement in a text, or null. Ignores ages, company history and contract lengths. */
export const yearsIn = (raw: string): Years | null => {
  const text = raw.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b(?: \(\d+\))?(?=(?: or more|\+| plus| to \w+)? years?)/gi, (w) => String(WORDS.indexOf((w.split(" ")[0] ?? "").toLowerCase()) + 1)).replace(/(\d) or more years/g, "$1+ years")
    .split("\n").filter((l) => !/\bselect\b|choose/i.test(l) && (l.match(/years?/gi)?.length ?? 0) < 5).join("\n");
  const found: { at: number; years: Years }[] = [];
  const nearExperience = (at: number, length: number): boolean => /experien|minimum|at least|required|background|expertise|exp\b|seniority/i.test(text.slice(Math.max(0, at - 110), at + length + 110));
  for (const m of text.matchAll(/\bfresh(?:er|ers)?\s*(?:to|-|–|\/)\s*(\d{1,2})\s*(month|year)/gi)) found.push({ at: m.index, years: { min: 0, max: /month/i.test(m[2] ?? "") ? 1 : Number(m[1]) } });
  for (const m of text.matchAll(/(\d{1,2})\s*months?\s*(?:to|-|–|—)\s*(\d{1,2})\s*\+?\s*(?:years?|yrs?)\b/gi)) if (nearExperience(m.index, m[0].length)) found.push({ at: m.index, years: { min: 0, max: Number(m[2]) } });
  for (const m of text.matchAll(/\b(?:up to|maximum(?: of)?|less than)\s*(\d{1,2}|one|two)\s*(?:years?|yrs?)\b/gi)) if (nearExperience(m.index, m[0].length)) found.push({ at: m.index, years: { min: 0, max: WORDS.indexOf((m[1] ?? "").toLowerCase()) + 1 || Number(m[1]) } });
  for (const m of text.matchAll(/(?<![\d.])(\d{1,2})(?:\.\d)?\s*(?:\+|plus)?\s*(?:(?:-|–|—|to)\s*(\d{1,2})(?:\.\d)?\s*\+?)?\s*(?:\(\w+\)\s*)?(?:years?|yrs?)\b/gi)) {
    const end = m.index + m[0].length, before = text.slice(Math.max(0, m.index - 20), m.index), near = text.slice(Math.max(0, m.index - 70), end + 70);
    if (!nearExperience(m.index, m[0].length)) continue;
    if (/(over|for|past|last|more than|with|up to|months? (to|-|–)) (the (past|last) )?(over )?$/i.test(before) && !/experien/i.test(text.slice(end, end + 40))) continue;
    if (/\bage\b|years? old|founded|we have|our \d|contract (of|for)|bond/i.test(near)) continue;
    const min = Number(m[1]), max = m[2] ? Number(m[2]) : null;
    if (min <= 20 && (max === null || max >= min)) found.push({ at: m.index, years: { min, max } });
  }
  return found.toSorted((a, b) => a.at - b.at || a.years.min - b.years.min)[0]?.years ?? null;
};
/** Experience for one job: a "Fresh" label, then the title, then labelled lines, then the text. */
export const yearsOf = (title: string, page: string, text: string): Years | null => {
  const labels = labelled(page).experience;
  if (/^\W*fresh/i.test(labels[0] ?? "")) return { min: 0, max: 1 };
  return yearsIn(`${title} experience`) ?? yearsIn(labels.map((l) => `experience ${l}`).join("\n")) ?? yearsIn(text);
};

/** Seniority from the title, then from the experience asked for, then from the text. */
export const levelOf = (title: string, years: Years | null, text: string): string => {
  const says = (re: RegExp): boolean => re.test(title);
  if (says(/\bintern(ship|ee|s)?\b|trainee|apprentice/i)) return "Intern / Trainee";
  if (says(/\b(head|director|vp|vice president|chief|cto|ceo|coo|cfo|avp|general manager)\b/i)) return "Head / Director";
  if (says(/\b(principal|staff)\b/i) && !says(/staff (nurse|account)/i)) return "Staff / Principal";
  if (says(/\b(lead|team lead)\b(?! gen)/i)) return "Lead";
  if (says(/\b(senior|sr\.?|snr)\b|\bIII\b/i)) return "Senior";
  if (says(/\barchitect\b/i)) return "Staff / Principal";
  if (says(/\b(junior|jr\.?|entry[- ]level|fresh|graduate|associate)\b/i)) return "Junior / Associate";
  if (says(/\bmid\b|mid[- ]level|intermediate|\bII\b/i)) return "Mid-level";
  if (says(/\bmanager\b/i) && !says(/assistant manager/i)) return "Manager";
  if (years) return years.min < 2 ? "Junior / Associate" : years.min < 5 ? "Mid-level" : "Senior";
  if (/mid[- ]level/i.test(text.slice(0, 900))) return "Mid-level";
  if (/entry[- ]level|fresh (graduate|candidate)|freshers?\b|recent graduate/i.test(text.slice(0, 3_000))) return /internship|completion certificate|placement/i.test(text) ? "Intern / Trainee" : "Junior / Associate";
  return "Not stated";
};

const MAX_SKILLS = 14;
/** `tags`: skills in the title. `skills`: skills the text mentions, without lines about the company itself or "no React needed". */
export const skillsOf = (title: string, text: string): Pick<Job, "tags" | "skills"> => {
  const tags = SKILLS.filter((s) => s.re.test(title)).map((s) => s.name);
  const own = text.split("\n").filter((l) => !NEGATED.test(l) && (!ABOUT_COMPANY.test(l) || /experience|proficien|knowledge|skills?\b|familiar|you will|responsib/i.test(l))).join("\n");
  const count = (name: string): number => { const s = SKILLS.find((k) => k.name === name); return s ? [...own.matchAll(s.all)].length : 0; };
  const wanted = (re: RegExp): boolean => [...own.matchAll(re)].some((m) => !/\b(no|not|without|other than|excluding|except|don't)\b[^.\n,;]{0,22}$/i.test(own.slice(Math.max(0, m.index - 34), m.index)));
  let skills = SKILLS.filter((s) => !tags.includes(s.name) && s.name !== "Recruitment" && wanted(s.all)).map((s) => s.name);
  // A recruiter's post lists the skills of the people they hire, not their own.
  if (fieldOf(title) === "HR & Recruitment") skills = skills.filter((s) => s === "Excel");
  // In sales, SQL is a "sales qualified lead". One "SAP" or "AI" is usually a customer's name or a slogan.
  if (/\bMQLs?\b|\bSQLs\b/.test(own) && !/database|quer/i.test(own)) skills = skills.filter((s) => s !== "SQL");
  if (count("SAP") < 3) skills = skills.filter((s) => s !== "SAP");
  if (count("AI") < 2) skills = skills.filter((s) => s !== "AI");
  return { tags, skills: skills.slice(0, MAX_SKILLS) };
};

export const extrasOf = (text: string): Pick<Job, "education" | "shift" | "unpaid" | "viaRecruiter"> => ({
  education: /\b(bachelor'?s?|BS ?CS|BSc?|B\.S\.?|BBA|BE|undergraduate degree|16 years of education)\b/.test(text) || /\bbachelor/i.test(text) ? "Bachelor's"
    : /\bmaster'?s? (degree|in)\b|\bMBA\b|\bMS (degree|in|CS)\b/.test(text) ? "Master's"
      : /\bACCA\b|chartered accountant|CA (qualified|inter|finalist)/.test(text) && /account|financ|audit/i.test(text) ? "ACCA / CA" : null,
  shift: /night[- ]?shift|graveyard|\b(us|est|pst|cst) (shift|time|hours)|\b(5|6|7|8|9)(:\d\d)? ?p\.?m\.?.{0,12}\b(1|2|3|4|5|6)(:\d\d)? ?a\.?m/i.test(text) ? "Night / US hours"
    : /evening shift|uk (shift|time|hours)/i.test(text) ? "Evening / UK hours" : null,
  unpaid: /\bunpaid (intern|position|role|training|for)|(internship|position) (is|will be) unpaid/i.test(text),
  viaRecruiter: /\bon behalf of (our|a) client|\bfor (our|one of our|a) client\b|\bour client is\b|client roles?\b|recruited by/i.test(text),
});

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DATE = String.raw`(\d{4}-\d\d-\d\d|\d{1,2}(?:st|nd|rd|th)?\s+(?:of\s+)?[A-Za-z]{3,9},?\s+\d{4}|[A-Za-z]{3,9}\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4})`;
const POSTED = new RegExp(String.raw`(?:posted|published|date posted|posting date|job posted|posted date)(?: on)?\s*[:\-–]?\s*\n?\s*${DATE}`, "i");
const CLOSES = new RegExp(String.raw`(?:deadline|last date|closing date|application closing|apply (?:before|by)|valid (?:until|through)|expir\w+(?: date| on)?|applications? close)[^\n\d]{0,30}\n?[^\n\d]{0,12}${DATE}`, "i");
const APPLY_BY = new RegExp(String.raw`(?:apply|submit|send|cv|resume|application|email)[^\n]{0,140}?\b(?:by|before|until|no later than)\s+${DATE}`, "i");
/** "5th of March, 2027" or "2027-03-05T00:00" to YYYY-MM-DD; "" when it is not a real date. */
export const toDate = (text: string): string => {
  const iso = /^(\d{4})-(\d\d)-(\d\d)/.exec(text);
  const day = iso ? Number(iso[3]) : Number(/\b(\d{1,2})(?:st|nd|rd|th)?\b/.exec(text)?.[1] ?? 0);
  const month = iso ? Number(iso[2]) : MONTHS.indexOf((/[A-Za-z]{3,9}/.exec(text.replace(/(?<=\d)(st|nd|rd|th)|\bof\b/g, ""))?.[0] ?? "").slice(0, 3).toLowerCase()) + 1;
  const year = Number(iso?.[1] ?? /\d{4}/.exec(text)?.[0] ?? 0);
  const date = new Date(Date.UTC(year, month - 1, day));
  return month > 0 && day > 0 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date.toISOString().slice(0, 10) : "";
};
const daysBefore = (today: string, days: number): string => new Date(Date.parse(today) - days * 86_400_000).toISOString().slice(0, 10);
/** Dates written in the text, such as "Posted 3 days ago" and "Deadline: 5 March 2027". */
export const datesIn = (text: string, today: string): { posted: string; closes: string } => {
  const closes = toDate((CLOSES.exec(text) ?? APPLY_BY.exec(text))?.[1] ?? "");
  const written = toDate(POSTED.exec(text)?.[1] ?? "");
  if (written) return { posted: written, closes };
  const [, month, day, year] = /(?:posted on|date opened|date posted)\W{0,3}(\d\d)\/(\d\d)\/(20\d\d)/i.exec(text) ?? [];
  if (month && Number(month) <= 12) return { posted: toDate(`${year}-${month}-${day}`), closes };
  const [, count = "", unit = ""] = /\bposted\W{0,3}(?:about |over )?(\d{1,2}|an?)\s+(day|week|month|year)s?\s+ago/i.exec(text) ?? [];
  if (!unit) return { posted: "", closes };
  const perUnit: Readonly<Record<string, number>> = { day: 1, week: 7, month: 30, year: 365 };
  return { posted: daysBefore(today, (/^a/i.test(count) ? 1 : Number(count)) * (perUnit[unit.toLowerCase()] ?? 0)), closes };
};
