import { applyFilters, fitsYears, monthlyPkr, type Filters } from "./filters";
import { SKILL_NAMES } from "./cv";
import { partLabel, readQuery, type Part, type Query } from "./query";
import { allSkills, type Job } from "./schema";
import { buildVocabulary, impliedBy, isHome, tokenize, type LevelWord, type Meaning } from "./words";

export interface ReadPart { label: string; /** The search text without this part. */ without: string }
export interface Found {
  jobs: Job[];
  /** How many of `jobs`, from the top, are best matches. The rest only mention what was asked, or leave part of it unsaid. */
  best: number;
  /** What the text was read as, for showing beside the results. */
  read: ReadPart[];
  /** Plain sentences about corrections and anything that was loosened. */
  notes: string[];
  /** Places named in the text, so the page can show them as chosen. */
  places: Places;
  /** Skills named in the text, so rows can show them first. */
  skills: string[];
}
export interface Places { cities: string[]; /** The one area named, such as "Johar Town". */ area: string | null; remote: boolean; /** The search text without them. */ without: string }
export interface JobSearch {
  /** The site's own names for a skill or a kind of work, however they were written. Null when unknown. */
  skill(text: string): string | null;
  field(text: string): string | null;
  /** The places a text names, without searching. */
  places(text: string): Places;
  find(filters: Filters, today: string): Found;
  /** Just the jobs from `find`, in order. */
  run(filters: Filters, today: string): Job[];
}

const TRUST = { strong: 0, good: 1, fair: 2 } as const;
/** On a tech job site an untouched list should open with tech work. Other jobs stay in the list, lower down. */
const NOT_TECH = new Set(["Sales & Business Development", "Marketing & Content", "HR & Recruitment", "Finance & Accounts", "Customer Support", "Admin & Operations", "Engineering (non-software)", "Other"]);
const techFirst = (job: Job): number => (NOT_TECH.has(job.field) ? 1 : 0);
/** How much a post tells the reader. An untouched list opens with posts that state pay, experience and skills, not with bare titles. */
const fullness = (job: Job): number =>
  (job.pay ? 2 : 0) + (job.yearsMin !== null || job.yearsMax !== null ? 1 : 0) + (job.workMode !== "unknown" ? 1 : 0) + (allSkills(job).length > 3 ? 1 : 0);
/** First posting date within `days`. Dates are YYYY-MM-DD, so they compare as text, which is far cheaper than parsing thousands of them. */
const since = (today: string, days: number): string => new Date(Date.parse(today) - days * 86_400_000).toISOString().slice(0, 10);
/** Plain comparison, not `localeCompare`: the free server plan allows 10 ms per request and dates need no language rules. */
const newest = (a: Job, b: Job): number => ((a.posted ?? "") < (b.posted ?? "") ? 1 : (a.posted ?? "") > (b.posted ?? "") ? -1 : 0);

/** Rupee pay first, then jobs paid in dollars, then jobs that state nothing. No exchange rate is assumed. */
const payOrder = (job: Job): number => monthlyPkr(job) ?? (job.pay ? 0 : -1);

interface Result { jobs: Job[]; best: number; notes: string[]; gone?: readonly Meaning["kind"][] }

/** A job prepared once for matching. */
interface Entry { job: Job; title: string; titleWords: string[]; companyWords: string[]; placeWords: string[]; otherWords: string[]; implied: readonly string[]; quality: number }
const PLACE = new Set<Meaning["kind"]>(["city", "area"]);
/** `gone` are kinds of limit the search had to give up, which the page must then not claim. */
const placesIn = (query: Query, gone: readonly Meaning["kind"][] = []): Places => {
  const named = query.parts.filter((p) => !p.not && !gone.includes(p.meaning.kind) && (PLACE.has(p.meaning.kind) || (p.meaning.kind === "mode" && p.meaning.mode === "remote")));
  const cities = named.flatMap(({ meaning: m }) => {
    if (m.kind === "city") return [m.city];
    const of = m.kind === "area" ? [...new Set(m.keys.map((k) => k.slice(0, k.indexOf("/"))))] : [];
    return of.length === 1 ? of : [];
  });
  const areas = named.flatMap(({ meaning: m }) => (m.kind === "area" ? [m.label] : []));
  return { cities: [...new Set(cities)], area: areas.length === 1 ? areas[0] ?? null : null, remote: named.some((p) => p.meaning.kind === "mode"), without: query.without(...named) };
};
const wordsOf = (text: string): string[] => tokenize(text).flatMap((t) => (t.norm === "-" || t.norm === "|" ? [] : [t.norm]));
const prepare = (job: Job): Entry => ({
  job, title: wordsOf(job.title).join(" "), titleWords: wordsOf(job.title), companyWords: wordsOf(job.company), placeWords: wordsOf([...job.cities, ...job.offices.map((o) => o.area)].join(" ")),
  otherWords: wordsOf(`${allSkills(job).join(" ")} ${job.field} ${job.level}`), implied: impliedBy(job.title), quality: fullness(job) * 0.3 + (2 - TRUST[job.trust]) * 0.4,
});

const NO = 0, WEAK = 1, UNSURE = 2, YES = 3;
/** How well a job fits one part. WEAK: only mentioned. UNSURE: the post does not say. */
type Fit = readonly [fit: 0 | 1 | 2 | 3, points: number];
const no: Fit = [NO, 0];

const MAKER = /\bdevelopers?\b|engineer|programmer|architect|full[- ]?stack|\bm(er|ea)n\b|\bdev\b|\bsde\b|coder|scientist/i;
const LEVELS: Readonly<Record<LevelWord, (job: Job) => Fit>> = {
  intern: (j) => (j.level === "Intern / Trainee" || /\bintern(ee|ship)?s?\b|trainee/i.test(j.title) ? [YES, 4] : no),
  fresher: (j) => (/senior|lead|manager|head/i.test(`${j.level} ${j.title}`) || (j.yearsMin ?? 0) > 1 ? no
    : j.level === "Intern / Trainee" || (j.yearsMin === 0) || /fresh|graduate|trainee/i.test(j.title) ? [YES, 5] : j.level === "Junior / Associate" ? [YES, 3] : no),
  junior: (j) => (j.level === "Junior / Associate" ? [YES, 4] : j.level === "Not stated" && j.yearsMin !== null && j.yearsMin <= 1 ? [UNSURE, 1] : no),
  mid: (j) => (j.level === "Mid-level" ? [YES, 4] : no),
  senior: (j) => (j.level === "Senior" || /\b(senior|sr)\b/i.test(j.title) ? [YES, 5] : j.level === "Lead" || j.level === "Staff / Principal" ? [YES, 1] : no),
  lead: (j) => (j.level === "Lead" || /\blead\b/i.test(j.title) ? [YES, 5] : j.level === "Staff / Principal" ? [WEAK, 1] : no),
};
const has = (words: readonly string[], w: string, prefix: boolean): boolean => words.some((x) => x === w || (prefix && x.startsWith(w)) || x === `${w}s` || `${x}s` === w);

const fitOf = ({ job, titleWords, companyWords, placeWords, otherWords, implied }: Entry, m: Meaning, today: string): Fit => {
  switch (m.kind) {
    case "skill":
      if (job.tags.includes(m.skill)) return [YES, 10];
      if (implied.includes(m.skill)) return [YES, 8];
      return !job.skills.includes(m.skill) ? no : isHome(m.skill, job.field) ? [YES, 5] : [WEAK, 3];
    case "role":
      if (m.title.test(job.title)) return [YES, 10];
      if (m.fields?.includes(job.field)) return [YES, 6];
      if (m.skill && job.tags.includes(m.skill)) return [YES, 6];
      return m.near?.includes(job.field) || (m.skill && job.skills.includes(m.skill)) ? [WEAK, 2] : no;
    case "maker": return has(titleWords, m.word, false) ? [YES, 4] : MAKER.test(job.title) && job.field !== "Engineering (non-software)" ? [YES, 3] : [WEAK, 0];
    case "city": return job.cities.includes(m.city) ? [YES, 0] : no;
    case "area": return job.offices.some((o) => m.keys.includes(`${o.city}/${o.area}`)) ? [YES, 0] : no;
    case "mode": return job.workMode !== m.mode ? no : m.mode !== "remote" || job.remoteFromPakistan === "yes" ? [YES, 2] : [UNSURE, 0];
    case "level": return LEVELS[m.level](job);
    case "days": return job.posted !== null && job.posted >= since(today, m.days) ? [YES, 0] : no;
    case "shift": return m.shift === "Day" ? (/morning|day shift/i.test(job.title) ? [YES, 3] : job.shift === null ? [UNSURE, 0] : no) : job.shift?.startsWith(m.shift) ? [YES, 1] : no;
    case "paid": return job.unpaid ? no : [YES, 0];
    case "company": return m.names.has(job.company) ? [YES, 10] : no;
    case "years": return !fitsYears(job, m.years) ? no : job.yearsMin === null && job.yearsMax === null ? [UNSURE, 0] : [YES, 4 - Math.min(3, Math.abs(m.years - (job.yearsMin ?? 0)))];
    case "pay": { const pkr = monthlyPkr(job); return pkr !== null && pkr >= m.min ? [YES, 1] : no; }
    case "word":
      if (has(titleWords, m.word, m.prefix)) return [YES, 9];
      if (has(companyWords, m.word, m.prefix)) return [YES, 7];
      if (has(placeWords, m.word, m.prefix)) return [YES, 4];
      return has(otherWords, m.word, m.prefix) ? [WEAK, 3] : no;
  }
};

const SUBJECT = new Set<Meaning["kind"]>(["skill", "role", "word", "company"]);
/** What to give up, in this order, when nothing fits everything. What the search is about is never given up. */
const LOOSEN: readonly Meaning["kind"][] = ["area", "shift", "days", "pay", "years", "paid", "level", "mode", "city"];

/** Parts that must each be met. A group has several members when they are joined by "or", or when several places are named. */
type Group = Part[];
const groupsOf = (parts: readonly Part[]): Group[] => {
  const groups: Group[] = [];
  const places: Group = [];
  // "dha lahore" is one place, but "lahore karachi" is two, either of which will do.
  const areaCities = new Set(parts.flatMap(({ meaning: m, not }) => (m.kind === "area" && !not ? m.keys.map((k) => k.slice(0, k.indexOf("/"))) : [])));
  const cities = parts.flatMap(({ meaning: m, not }) => (m.kind === "city" && !not ? [m.city] : []));
  for (const p of parts) {
    const { meaning: m } = p;
    if (p.not) { groups.push([p]); continue; }
    if (m.kind === "city") { if (!areaCities.has(m.city)) places.push(p); continue; }
    if (m.kind === "area") {
      const keys = m.keys.filter((k) => cities.length === 0 || cities.includes(k.slice(0, k.indexOf("/"))));
      places.push(keys.length > 0 ? { ...p, meaning: { ...m, keys } } : p);
      continue;
    }
    const last = groups.at(-1);
    if (p.or && last && !last[0]?.not) last.push(p); else groups.push([p]);
  }
  if (places.length > 0) groups.push(places);
  return groups;
};

const names = (list: readonly string[]): string => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} or ${list.at(-1)}`);

/**
 * Builds the search once per dataset. The site and the server functions both use it,
 * so a person and an AI agent asking the same question get the same jobs.
 */
export const createSearch = (jobs: readonly Job[]): JobSearch => {
  const vocabulary = buildVocabulary(jobs, SKILL_NAMES);
  const entries = new Map(jobs.map((j) => [j.id, prepare(j)]));
  // Everything about the untouched order that does not depend on the date is worked out once, here.
  const ordered = jobs.toSorted((a, b) => techFirst(a) - techFirst(b) || TRUST[a.trust] - TRUST[b.trust] || newest(a, b));
  const base = new Map(jobs.map((j) => [j.id, fullness(j) - 100 * techFirst(j)]));

  /** Jobs that meet every group, best first. `strict` drops jobs that only mention two or more of the things asked for. */
  const rank = (pool: readonly Entry[], groups: readonly Group[], query: Query, today: string, strict: boolean): { jobs: Job[]; best: number } => {
    const about = query.parts.filter((p) => !p.not && SUBJECT.has(p.meaning.kind));
    const alone = about.length === 0;
    // "jobs in lahore" or a company name says nothing about the kind of work, so those lists open like the untouched one.
    const general = about.every((p) => p.meaning.kind === "company") && !query.parts.some((p) => p.meaning.kind === "maker");
    const phrase = query.parts.filter((p) => !p.not && (SUBJECT.has(p.meaning.kind) || p.meaning.kind === "maker")).flatMap((p) => p.from).length;
    const said = query.words.split(" ");
    const core = query.parts.filter((p) => !p.not && (SUBJECT.has(p.meaning.kind) || p.meaning.kind === "maker")).map((p) => p.from.map((i) => said[i] ?? "").filter((w) => !vocabulary.isFiller(w)).join(" ")).join(" ");
    const recent = since(today, 14);
    const titled = query.words.includes(" ") ? query.words : null;
    const kept: { job: Job; best: boolean; score: number }[] = [];
    for (const e of pool) {
      // Someone who types a whole job title gets that job, however its words would otherwise be read.
      if (e.title === titled) { kept.push({ job: e.job, best: true, score: 100 + e.quality }); continue; }
      let score = (general ? base.get(e.job.id) ?? 0 : e.quality) + (e.job.posted !== null && e.job.posted >= recent ? 1 : 0);
      let weak = 0;
      let unsure = 0;
      let inTitle = 0;
      let out = false;
      for (const g of groups) {
        let top: Fit = no;
        for (const p of g) {
          const fit = fitOf(e, p.meaning, today);
          if (p.not) { if (fit[0] !== NO && !(p.meaning.kind === "maker" && fit[0] === WEAK)) out = true; continue; }
          if (fit[0] > top[0] || (fit[0] === top[0] && fit[1] > top[1])) top = fit;
        }
        if (g[0]?.not) { if (out) break; continue; }
        // "developer" on its own must be in the title. Beside a skill it only decides how high the job ranks.
        if (top[0] === NO || (alone && g[0]?.meaning.kind === "maker" && top[0] === WEAK)) { out = true; break; }
        score += top[1];
        if (top[0] === WEAK) weak++;
        if (top[0] === UNSURE) unsure++;
        if (top[1] >= 9 || (g[0]?.meaning.kind === "maker" && top[0] === YES)) inTitle++;
      }
      if (out || (strict && weak > 1)) continue;
      // A short title that is all about the search beats a long one that also covers other things.
      if (phrase > 0 && inTitle > 0) score += 8 * Math.min(1, (inTitle + (groups.some((g) => g[0]?.meaning.kind === "level") ? 1 : 0)) / Math.max(1, e.titleWords.length));
      // "product designer" as one phrase beats a title that has both words apart.
      if (core.includes(" ") && ` ${e.title} `.includes(` ${core} `)) score += 6;
      kept.push({ job: e.job, best: weak === 0 && unsure === 0, score });
    }
    kept.sort((a, b) => Number(b.best) - Number(a.best) || b.score - a.score || newest(a.job, b.job));
    return { jobs: kept.map((k) => k.job), best: kept.reduce((n, k) => n + (k.best ? 1 : 0), 0) };
  };

  const search = (query: Query, pool: readonly Entry[], today: string): Result => {
    const notes = query.corrected === null ? [] : [`Searched for “${query.corrected}”.`];
    // A word found in no job at all would empty every search. It is set aside, unless it is all there is.
    const lost = query.parts.filter((p) => p.meaning.kind === "word" && !p.not && ((/^\d+$/.test(p.meaning.word) && query.parts.length > 1) || !(vocabulary.knows(p.meaning.word) || (p.meaning.prefix && vocabulary.startsAny(p.meaning.word))) || ![...entries.values()].some((e) => fitOf(e, p.meaning, today)[0] !== NO)));
    const about = query.parts.some((p) => !p.not && SUBJECT.has(p.meaning.kind) && !lost.includes(p));
    // "cobol developer" with no COBOL jobs must not turn into every developer job.
    if (!about && lost.some((p) => p.meaning.kind === "word" && !/^\d+$/.test(p.meaning.word))) return { jobs: [], best: 0, notes: [...notes, `No open job mentions ${names(lost.map((p) => `“${partLabel(p) ?? ""}”`))}.`] };
    if (lost.length > 0) notes.push(`Nothing fits ${names(lost.map((p) => `“${partLabel(p) ?? ""}”`))}, so that was left out.`);
    const groups = groupsOf(query.parts.filter((p) => !lost.includes(p)));
    for (const strict of [true, false]) {
      const exact = rank(pool, groups, query, today, strict);
      if (exact.jobs.length > 0) return { ...exact, notes };
    }
    // Nothing fits everything. Give up one limit, then more, and say which.
    const loose = LOOSEN.filter((kind) => groups.some((g) => !g[0]?.not && g.some((p) => p.meaning.kind === kind)));
    const plans = [...loose.map((k) => [k]), ...loose.slice(1).map((_, i) => loose.slice(0, i + 2))];
    for (const plan of plans) {
      const gone = groups.filter((g) => !g[0]?.not && g.some((p) => plan.includes(p.meaning.kind)));
      const left = groups.filter((g) => !gone.includes(g));
      if (!left.some((g) => !g[0]?.not && g.some((p) => SUBJECT.has(p.meaning.kind) || p.meaning.kind === "maker" || p.meaning.kind === "level"))) continue;
      // Leaving an area still means its city.
      const cities = plan.includes("area") && !plan.includes("city") ? [...new Set(gone.flat().flatMap(({ meaning: m }) => (m.kind === "area" ? m.keys.map((k) => k.slice(0, k.indexOf("/"))) : [])))] : [];
      const nearby: Group[] = cities.length > 0 ? [cities.map((city): Part => ({ meaning: { kind: "city", city }, not: false, or: false, from: [] }))] : [];
      const found = rank(pool, [...left, ...nearby], query, today, false);
      if (found.jobs.length === 0) continue;
      const what = gone.flat().filter((p) => p.meaning.kind !== "city" || plan.includes("city")).flatMap((p) => partLabel(p) ?? []);
      return { jobs: found.jobs, best: 0, gone: plan, notes: [...notes, `Nothing fits all of that. These leave out: ${what.join(", ")}.${cities.length > 0 ? ` They are in ${names(cities)}.` : ""}`] };
    }
    // Still nothing. Plain words go first ("female hr"), then any one of the skills or kinds of work will do.
    const subjects = groups.filter((g) => !g[0]?.not && g.some((p) => SUBJECT.has(p.meaning.kind)));
    const plain = subjects.filter((g) => g.every((p) => p.meaning.kind === "word"));
    if (plain.length > 0 && plain.length < subjects.length) {
      const found = rank(pool, groups.filter((g) => !plain.includes(g)), query, today, false);
      if (found.jobs.length > 0) return { jobs: found.jobs, best: 0, notes: [...notes, `Nothing fits all of that. These leave out: ${plain.flat().flatMap((p) => partLabel(p) ?? []).join(", ")}.`] };
    }
    if (subjects.length > 1) {
      const found = rank(pool, [...groups.filter((g) => !subjects.includes(g)), subjects.flat()], query, today, false);
      if (found.jobs.length > 0) return { jobs: found.jobs, best: 0, notes: [...notes, `No job has all of ${subjects.flat().flatMap((p) => partLabel(p) ?? []).join(", ")}. These have at least one.`] };
    }
    return { jobs: [], best: 0, notes };
  };

  const find = (filters: Filters, today: string): Found => {
    const kept = applyFilters(ordered, filters, today);
    const query = readQuery(filters.q, vocabulary);
    const labels = [...new Set(query.parts.flatMap((p) => partLabel(p) ?? []))];
    const read = labels.map((label) => ({ label, without: query.without(...query.parts.filter((p) => partLabel(p) === label)) }));
    let result: Result;
    if (query.parts.length > 0) result = search(query, kept.flatMap((j) => entries.get(j.id) ?? []), today);
    else {
      const from = since(today, 14);
      const order = new Map(kept.map((j) => [j.id, (base.get(j.id) ?? 0) + (j.posted !== null && j.posted >= from ? 2 : 0)]));
      result = { jobs: kept.toSorted((a, b) => (order.get(b.id) ?? 0) - (order.get(a.id) ?? 0)), best: kept.length, notes: [] };
    }
    const found = { read, notes: result.notes, places: placesIn(query, result.gone), skills: query.parts.flatMap((p) => (!p.not && p.meaning.kind === "skill" ? [p.meaning.skill] : [])) };
    if (filters.sort === "newest") return { ...found, jobs: result.jobs.toSorted(newest), best: result.jobs.length };
    if (filters.sort === "pay") return { ...found, jobs: result.jobs.toSorted((a, b) => payOrder(b) - payOrder(a) || newest(a, b)), best: result.jobs.length };
    return { ...found, jobs: result.jobs, best: result.best };
  };
  return { find, skill: vocabulary.skill, field: vocabulary.field, places: (text) => placesIn(readQuery(text, vocabulary)), run: (filters, today) => find(filters, today).jobs };
};
