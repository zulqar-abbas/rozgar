/** Where is this job? Works out the cities in Pakistan a job names, or that it is somewhere else. Pure functions. */
import areaData from "../../src/core/data/areas.json";
import type { Office } from "../../src/core/schema";
import { ABROAD, ABROAD_CARD, CITY, INDIA, LABEL, PAKISTAN, UK_US_ENDING } from "./patterns";
import type { Company, Posting } from "./types";

/** Cities in Pakistan that a text names. Hyderabad is also a much larger city in India, so it needs Pakistan or Sindh beside it. */
export const citiesIn = (text: string): string[] => {
  const found = CITY.filter(([, re]) => re.test(text)).map(([name]) => name);
  return found.includes("Hyderabad") && (INDIA.test(text) || !/pakistan|sindh/i.test(text)) ? found.filter((c) => c !== "Hyderabad") : found;
};

/** Values of labelled lines such as "Location: Lahore" or "Experience: 3 years". */
export const labelled = (text: string): { place: string[]; experience: string[]; mode: string[] } => {
  const out = { place: [] as string[], experience: [] as string[], mode: [] as string[] };
  for (const [, name = "", value = ""] of text.slice(0, 15_000).matchAll(LABEL)) {
    if (/select|choose|\*/i.test(value)) continue;
    const key = /^(location|city)$/i.test(name) ? "place" : /exper/i.test(name) ? "experience" : "mode";
    out[key].push(value);
  }
  for (const [, value = ""] of text.matchAll(/(?:job|work|office) location\s*[:\-–]\s*([^\n.]{2,80})/gi)) out.place.push(value);
  return out;
};

const COUNTRY_LIST = /\b(afghanistan|albania|algeria|bangladesh|india|panama|oman|norway|palau|qatar|nepal)\b/gi;
/** True when a real line of the job names Pakistan, and not only a "choose your country" list. */
export const namesPakistan = (text: string): boolean => text.split("\n").some((line) => line.length > 12 && /\bpakistan\b/i.test(line) && (line.match(COUNTRY_LIST)?.length ?? 0) < 2);

/** `cities` is empty when the job names Pakistan but no city, and `basis` says which words it came from, as shown on the site. */
export type Place = { kind: "pakistan"; cities: string[]; basis: string } | { kind: "abroad" } | { kind: "unstated" };
const inPakistan = (cities: string[], basis: string): Place => ({ kind: "pakistan", cities, basis });
const ABROAD_PLACE: Place = { kind: "abroad" };
const NO_CITY = "Pakistan, city not stated";
const names = (re: RegExp, text: string): boolean => re.test(text) && !(re === PAKISTAN && INDIA.test(text) && !/\bpakistan\b/i.test(text));
const elsewhere = (text: string): boolean => (names(ABROAD, text) || INDIA.test(text)) && !names(PAKISTAN, text) && citiesIn(text).length === 0;
/** "This is an on-site role in Dubai": the job's own sentence about its place. */
const OWN_PLACE = /\b(?:on-?site|role|position|job|opportunity|based|office-based|work)(?: is| will be)?(?: based| located)? (?:in|at|from|out of) ([^.\n;]{2,40})/gi;

/**
 * The place a job states, strongest evidence first: its location field, labelled lines, title, address, opening lines, the
 * careers page, then the text. Returns `unstated` instead of guessing.
 */
export const placeOf = (job: Posting, company: Pick<Company, "foreignHq">): Place => {
  const { title, location, text } = job;
  const page = job.page || text;
  let path = "";
  try { path = decodeURIComponent(new URL(job.url).pathname).replace(/[-/_]/g, " "); } catch { /* An odd address says nothing about the place. */ }
  if (job.from === "page" && names(/\b(rio de janeiro|brazil|sao paulo|dubai|uae|ksa|saudi|riyadh|qatar|london|egypt|india|canada|kenya|nairobi|philippines)\b/i, path) && citiesIn(path).length === 0 && !names(PAKISTAN, path)) return ABROAD_PLACE;
  if (job.applicants && elsewhere(job.applicants)) return ABROAD_PLACE;

  const stated = citiesIn(location);
  if (stated.length > 0) return inPakistan(stated, "Stated on the job");
  const labels = labelled(page);
  if (/\bhyderabad\b/i.test(location) && !/pakistan|sindh/i.test(location + title)) return INDIA.test(location) ? ABROAD_PLACE : { kind: "unstated" };
  if (names(PAKISTAN, location)) {
    const early = page.split("\n").slice(0, 14).filter((l) => l.length < 60).flatMap(citiesIn);
    const cities = [citiesIn(title), citiesIn(labels.place[0] ?? ""), [...new Set(early)].slice(0, 3)].find((c) => c.length > 0);
    return cities ? inPakistan(cities, "Stated on the job page") : inPakistan([], NO_CITY);
  }
  const titleSilent = citiesIn(title).length === 0 && !names(PAKISTAN, title);
  if (/\w/.test(location) && (job.from === "system" || names(ABROAD, location)) && titleSilent && !/^\W*(remote|anywhere|worldwide|global|on-?site|hybrid|head office|office|full.?time|n\/?a|\d+ locations)\W*$/i.test(location)) return ABROAD_PLACE;
  if (job.from === "system" && /remote|anywhere|worldwide|global/i.test(location) && company.foreignHq && titleSilent && !namesPakistan(text)) return ABROAD_PLACE;

  const label = /region \*/i.test(labels.place[0] ?? "") ? "" : labels.place[0] ?? "";
  const lines = [...page.matchAll(/(?:(?:job|work|office|working) location|work ?site)\s*[:\-–]\s*([^\n]{2,80})/gi)].map((m) => (m[1] ?? "").trim());
  const first = lines[0];
  if (first && (elsewhere(first) || (/,\s*[A-Z]{2}\b/.test(first) && !names(PAKISTAN, first) && citiesIn(first).length === 0))) return ABROAD_PLACE;
  const fromLabels = [...lines, label, ...labels.place.slice(1, 4)].map(citiesIn).find((c) => c.length >= 1 && c.length <= 3);
  if (fromLabels) return inPakistan(fromLabels, "Stated on the job page");
  if (label && (names(ABROAD, label) || UK_US_ENDING.test(label)) && !names(PAKISTAN, label)) return ABROAD_PLACE;

  const own = [...text.matchAll(OWN_PLACE)].map((m) => m[1] ?? "").filter((p) => !/hours|shift|\btime|clients?|customers?|market/i.test(p) && (citiesIn(p).length > 0 || elsewhere(p)));
  // When the text names a city in Pakistan as well, a person decides.
  if (own[0] && own.every(elsewhere)) return citiesIn(text).length > 0 ? { kind: "unstated" } : ABROAD_PLACE;
  if (citiesIn(title).length > 0) return inPakistan(citiesIn(title), "Stated on the job");
  if (names(PAKISTAN, title)) return inPakistan([], NO_CITY);
  // "US Healthcare Recruiter" and "UK shift" describe the customers or the hours, not the office.
  const titlePlace = title.replace(/\b(usa?|uk|emea|latam|noram|cedex|u\.s\.|america|canada|uae|ksa|gulf|europe|australia)\b(?!\)?\s*$)/gi, " ").replace(/\(?\b(us|uk|usa|uae|ksa)[ /&-]*(us|uk|usa|uae|ksa|canada)*\s+(shift|market|time|hours|based|client)s?.*$/gi, "");
  if (names(ABROAD, titlePlace)) return ABROAD_PLACE;
  if (citiesIn(path).length > 0) return inPakistan(citiesIn(path), "Stated on the job");

  const cityMenu = page.split("\n").filter((l) => l.trim().length < 16 && citiesIn(l).length > 0).length >= 6;
  const opening = text.split("\n").slice(0, 25).map((l) => l.trim()).filter((l) => l.length > 2 && l.length < 60);
  const early = opening.filter((l) => !(cityMenu && l.length < 16)).flatMap(citiesIn);
  // A list of offices names Lahore and London alike, and says nothing about this job.
  const offices = opening.some((l) => l.length < 30 && elsewhere(l) && !/shift|client|market|time|hours/i.test(l));
  if (early.length > 0 && offices) return { kind: "unstated" };
  if (early.length > 0) return inPakistan([...new Set(early)].slice(0, 3), "Stated on the job page");
  if (citiesIn(job.beside).length > 0) return inPakistan(citiesIn(job.beside), "Stated on the careers page");
  const besideAbroad = ABROAD_CARD.test(job.beside) && !names(PAKISTAN, job.beside) && !/shift|client|market/i.test(job.beside);
  if (besideAbroad || (!namesPakistan(text) && (opening.some((l) => UK_US_ENDING.test(l)) || /£ ?\d/.test(text)))) return ABROAD_PLACE;
  const phrases = [...text.matchAll(/(?:location|based in|onsite in|on-site in|work from|our office in|office in|relocate to|residing in|living in)[^\n]{0,60}/gi)].map((m) => m[0]).join(" ");
  const inText = citiesIn(phrases);
  if (inText.length > 0 && inText.length <= 3) return inPakistan(inText, "Stated in the description");
  if (names(ABROAD, path.replace(/\b(join|about|contact|with|for|hire|work)[ _]?us\b|\b(us|uk) (shift|market|sales|client|healthcare|based|time)\b/gi, " "))) return ABROAD_PLACE;
  return namesPakistan(text) ? inPakistan([], NO_CITY) : { kind: "unstated" };
};

const AREAS: Readonly<Record<string, readonly { name: string; re: RegExp }[]>> = Object.fromEntries(Object.entries(areaData).map(([city, areas]) => [city, areas.map((a) => ({ name: a.name, re: new RegExp(a.pattern, "i") }))]));
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
/** Neighbourhoods of `city` that a text names. */
export const areasIn = (city: string, text: string): string[] => {
  const found: string[] = (AREAS[city] ?? []).filter((a) => a.re.test(text)).map((a) => a.name);
  if (city === "Lahore") {
    const [, after, before] = /(?:dha|defence|housing authority)[^\n]{0,20}phase\W{0,3}(\d{1,2}|[ivx]{1,5})\b|phase\W{0,3}(\d{1,2}|[ivx]{1,5})\b[^\n]{0,30}(?:dha|defence)/i.exec(text) ?? [];
    const said = (after ?? before ?? "").toUpperCase();
    const phase = Number(said) || ROMAN.indexOf(said) + 1;
    if (phase >= 1 && phase <= 13) return found.map((a) => (a === "DHA" ? `DHA Phase ${phase}` : a)).filter((a, _, all) => a !== "Canal Road" || all.length === 1);
  }
  if (city === "Islamabad" && !found.some((a) => a !== "DHA")) {
    const [, letter, number] = /\b(?:sector )?([D-I])-? ?(\d{1,2})(?:[/ -][1-4])?\b/i.exec(text) ?? [];
    if (letter && Number(number) >= 5 && Number(number) <= 17) found.push(`${letter.toUpperCase()}-${number}`);
  }
  if (found.includes("North Nazimabad")) return found.filter((a) => a !== "Nazimabad");
  if (found.includes("Gulistan-e-Johar") && found.includes("Gulshan-e-Iqbal")) return [/gulistan/i.test(text) ? "Gulistan-e-Johar" : "Gulshan-e-Iqbal"];
  return found.length > 1 ? found.filter((a) => a !== "Canal Road") : found;
};

/** The office area for each city: from the job when it names exactly one, otherwise the company's known office. */
export const officesOf = (cities: readonly string[], around: string, company: Pick<Company, "offices">): Office[] => cities.flatMap((city): Office[] => {
  const lines = around.split("\n").filter((l) => l.length < 220 && new RegExp(`locat|office|address|based|on-?site|${city}`, "i").test(l) && (!/\bI-9\b/.test(l) || /slamabad/.test(l)));
  const stated = cities.length === 1 ? areasIn(city, lines.join("\n")) : [];
  if (stated.length === 1 && stated[0]) return [{ city, area: stated[0], basis: "job" }];
  const known = company.offices.find((o) => o.city === city);
  return known ? [{ city, area: known.area, basis: "company" }] : [];
});
