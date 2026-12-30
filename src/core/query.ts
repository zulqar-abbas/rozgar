import { tokenize, type LevelWord, type Meaning, type Vocabulary } from "./words";

/** One understood piece of a search. */
export interface Part {
  meaning: Meaning;
  /** From "not", "without" or a minus: jobs with it are left out. */
  not: boolean;
  /** Joined to the part before it by "or". */
  or: boolean;
  /** Which words of the text it came from, including fillers such as "in" before it. */
  from: readonly number[];
}
export interface Query {
  parts: readonly Part[];
  /** The whole text as cleaned words, for recognising an exact job title. */
  words: string;
  /** The text as it was read, when typing mistakes were corrected. */
  corrected: string | null;
  /** The text with some parts taken out, for the remove button beside each. */
  without(...gone: Part[]): string;
}

const NOT = new Set(["-", "not", "no", "without", "except", "excluding", "exclude"]);
const MAX_PHRASE = 6;
/** Nobody types more than this. The search is open to the public, so the work one request can cause has a ceiling. */
const MAX_WORDS = 16;
const MAX_CORRECTIONS = 4;
const LEVEL_LABEL: Readonly<Record<LevelWord, string>> = { intern: "Internship", fresher: "Fresher", junior: "Junior", mid: "Mid-level", senior: "Senior", lead: "Lead" };

/** What a part is called on screen, or null when it needs no label ("developer" is not a limit anyone wants to switch off). */
export const partLabel = ({ meaning: m, not }: Part): string | null => {
  const label = ((): string | null => {
    switch (m.kind) {
      case "skill": return m.skill;
      case "role": case "area": case "company": return m.label;
      case "city": return m.city;
      case "mode": return { remote: "Remote", hybrid: "Hybrid", onsite: "On-site" }[m.mode];
      case "level": return LEVEL_LABEL[m.level];
      case "days": return m.days <= 2 ? "Since yesterday" : `Last ${m.days} days`;
      case "shift": return { Night: "Night shift", Evening: "Evening shift", Day: "Day shift" }[m.shift];
      case "paid": return "Paid";
      case "years": return `${m.years} ${m.years === 1 ? "year" : "years"}`;
      case "pay": return `PKR ${m.min.toLocaleString("en-US")} or more`;
      case "word": return m.word;
      case "maker": return null;
    }
  })();
  return label === null ? null : not ? `Not ${label}` : label;
};

const UNIT: Readonly<Record<string, number>> = { k: 1_000, thousand: 1_000, lac: 100_000, lacs: 100_000, lakh: 100_000, lakhs: 100_000, m: 1_000_000 };
const YEARS = /^(years?|yrs?|y|saal)$/;
const MONEY = new Set(["pkr", "rs", "salary", "pay", "package", "above", "over", "min", "minimum"]);

/** Reads "3 years", "2-4 yrs", "100k", "1.5 lakh", "150,000" or "last 3 days" at `i`. `used` is how many words it took. */
const readNumber = (words: readonly string[], i: number): { meaning: Meaning; used: number } | null => {
  const m = /^(\d+(?:\.\d+)?)(\p{L}*)\+?$/u.exec(words[i] ?? "");
  if (!m) return null;
  const n = Number(m[1]);
  const glued = m[2] ?? "";
  const next = glued || (words[i + 1] ?? "").replace(/\+$/, "");
  const used = glued ? 1 : 2;
  if (YEARS.test(next) && n <= 45) return { meaning: { kind: "years", years: Math.round(n) }, used };
  // "2-4 years": someone in that range has at least the upper number in mind.
  if (!glued && /^\d{1,2}\+?$/.test(next) && YEARS.test(words[i + 2] ?? "")) return { meaning: { kind: "years", years: Number(next.replace("+", "")) }, used: 3 };
  if (!glued && /^exp(erience)?$/.test(next) && n <= 45) return { meaning: { kind: "years", years: Math.round(n) }, used };
  if (/^days?$/.test(next) && n <= 365) return { meaning: { kind: "days", days: Math.max(1, Math.round(n)) }, used };
  const unit = UNIT[next];
  const amount = unit ? n * unit : glued ? NaN : n;
  const looksLikePay = unit !== undefined || n >= 10_000 || MONEY.has(words[i - 1] ?? "");
  if (looksLikePay && amount >= 5_000 && amount <= 5_000_000) return { meaning: { kind: "pay", min: Math.round(amount) }, used: unit && !glued ? 2 : 1 };
  return null;
};

/** Turns what someone typed into parts the search can use. Pure; the same text and vocabulary always give the same parts. */
export const readQuery = (text: string, vocabulary: Vocabulary): Query => {
  const tokens = tokenize(text).slice(0, MAX_WORDS);
  let tries = 0;
  const isLast = (i: number): boolean => i === tokens.length - 1 && !/\s$/.test(text);
  let fixed = false;
  const words = tokens.map(({ norm }, i) => {
    if (NOT.has(norm) || norm === "or" || norm === "|" || /\d/.test(norm) || vocabulary.knows(norm)) return norm;
    if (isLast(i) && vocabulary.city(norm)) return vocabulary.city(norm) ?? norm;
    if (isLast(i) && vocabulary.startsAny(norm)) return norm;
    if (++tries > MAX_CORRECTIONS) return norm;
    const better = vocabulary.correct(norm);
    if (better === null) return norm;
    fixed = true;
    return better;
  });

  const parts: Part[] = [];
  let waiting: number[] = [];
  let not = false;
  let or = false;
  const push = (meaning: Meaning, i: number, used: number): void => {
    parts.push({ meaning, not, or: or && parts.length > 0, from: [...waiting, ...Array.from({ length: used }, (_, k) => i + k)] });
    waiting = [];
    not = false;
    or = false;
  };
  for (let i = 0; i < words.length;) {
    const number = readNumber(words, i);
    if (number) { push(number.meaning, i, number.used); i += number.used; continue; }
    let found = false;
    for (let n = Math.min(MAX_PHRASE, words.length - i); n > 0 && !found; n--) {
      const phrase = words.slice(i, i + n).join(" ");
      const meaning = vocabulary.company(phrase, n) ?? vocabulary.meaning(phrase);
      if (!meaning) continue;
      push(meaning.kind === "maker" ? { ...meaning, word: phrase } : meaning, i, n);
      i += n;
      found = true;
    }
    if (found) continue;
    const word = words[i] ?? "";
    if (NOT.has(word)) { not = true; waiting.push(i); }
    else if (word === "or" || word === "|") { or = true; waiting.push(i); }
    else if (vocabulary.isFiller(word)) waiting.push(i);
    else if (parts.some((p) => p.meaning.kind === "word" && p.meaning.word === word && p.not === not)) {
      // Typing a word twice asks for nothing new.
      const same = parts.findIndex((p) => p.meaning.kind === "word" && p.meaning.word === word && p.not === not);
      const old = parts[same];
      if (old) parts[same] = { ...old, from: [...old.from, ...waiting, i] };
      waiting = [];
      not = false;
      or = false;
    } else push({ kind: "word", word, prefix: isLast(i) && word.length > 1 }, i, 1);
    i++;
  }
  return {
    parts,
    words: words.join(" "),
    corrected: fixed ? words.join(" ") : null,
    without: (...gone) => tokens.filter((_, i) => !gone.some((p) => p.from.includes(i))).map((t) => t.raw).join(" ").replace(/- /g, "-"),
  };
};
