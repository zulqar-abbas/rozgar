import { createHash } from "node:crypto";
import { jobSchema, type Job } from "../../src/core/schema";
import { extrasOf, fieldOf, levelOf, skillsOf, tidyTitle, yearsOf } from "./facts";
import { HEADING, ROLE } from "./patterns";
import { siteOf } from "./pages";
import { payOf } from "./pay";
import { officesOf, placeOf } from "./places";
import { around, modeOf, remoteOf } from "./remote";
import type { Company, Posting } from "./types";

const DAY = 86_400_000;
export const daysBetween = (from: string, to: string): number => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
const slug = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60).replace(/-$/, "");
/** The same recipe as the first collection, so a job found again gets the id it had. */
export const jobId = (job: Pick<Job, "title" | "company" | "cities" | "url">): string =>
  `${slug(`${job.title}-${job.company}`)}-${createHash("sha1").update([job.company, job.title, job.cities.join(","), job.url].join("|")).digest("hex").slice(0, 6)}`;

/** `job`: safe to publish. `ask`: a person should look. `skip`: not a job in Pakistan, nothing to report. */
export type Reading = { kind: "job"; job: Job } | { kind: "ask"; title: string; url: string; why: string } | { kind: "skip"; why: string };
const OLD_DAYS = 180;
const FRESH_DAYS = 90;
const POOL = /general application|talent pool|open application|spontaneous|future opportunit|expression of interest/i;

const LEGAL = /\b(pvt|ltd|llc|inc|private|limited|corp|corporation|company|co|smc|gmbh|plc|pakistan)\b\.?/g;
const GENERIC = /^(the|and|for|group|technolog\w*|tech|solutions?|software|systems?|services?|digital|labs?|global|international|pakistan|consult\w*)$/;
const nameWords = (name: string): string[] => name.toLowerCase().replace(LEGAL, " ").split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !GENERIC.test(w));
const joined = (name: string): string => name.toLowerCase().replace(LEGAL, " ").replace(/[^a-z0-9]/g, "");
/** True when the page names an employer that is not ours, for example on a news site or a hiring vendor's demo page. */
const otherEmployer = (employer: string, company: Company): boolean => {
  const theirs = joined(employer), ours = [joined(company.name), company.website ? joined(siteOf(company.website).split(".")[0] ?? "") : ""].filter((n) => n.length > 2);
  if (theirs.length < 3 || ours.length === 0) return false;
  return !ours.some((o) => o === theirs || (Math.min(o.length, theirs.length) > 4 && (o.startsWith(theirs) || theirs.startsWith(o)))) && !nameWords(employer).some((w) => nameWords(company.name).includes(w));
};

/**
 * Turns a posting into a job for the site. Publishes only what the post itself states: a job that names no place in Pakistan is
 * handed to a person instead of being guessed from the company's address.
 */
export const readPosting = (posting: Posting, company: Company, today: string): Reading => {
  const title = tidyTitle(posting.title, company.name);
  const ask = (why: string): Reading => ({ kind: "ask", title: title || posting.title, url: posting.url, why });
  if (title.length < 3 || HEADING.test(title) || POOL.test(title)) return { kind: "skip", why: "not a job title" };
  if (posting.closes && posting.closes < today) return { kind: "skip", why: "closing date has passed" };
  if (!/^https?:\/\//.test(posting.url)) return { kind: "skip", why: "it has no address" };
  const named = { ...posting, title }, place = placeOf(named, company);
  if (place.kind === "abroad") return { kind: "skip", why: "outside Pakistan" };
  const states = place.kind === "pakistan";
  const mode = modeOf(named), said = remoteOf(named, states && place.cities.length > 0);
  // "Hybrid" and "on-site" on the page win over a loose mention of remote work.
  const settled = mode === "hybrid" || mode === "onsite";
  const work = settled ? { remote: false, fromPakistan: said.fromPakistan === "possible" ? "possible" as const : "no" as const } : said;
  if (work.remote && work.fromPakistan === "no") return { kind: "skip", why: "remote, but not for people in Pakistan" };
  if (!states) return ask(work.remote ? "remote, but it does not say Pakistan" : "it does not say where the job is");
  if (!ROLE.test(title)) return ask("the title may not be a job");
  if (otherEmployer(posting.employer, company)) return ask(`the page names another employer, ${posting.employer.slice(0, 60)}`);
  const posted = posting.posted && posting.posted <= today && posting.posted >= "2015" ? posting.posted : "";
  const age = posted ? daysBetween(posted, today) : null;
  if (age === null && posting.changed && daysBetween(posting.changed, today) > OLD_DAYS) return { kind: "skip", why: "its page has not changed for six months" };
  if (age !== null && age > OLD_DAYS) return { kind: "skip", why: "posted more than six months ago" };

  const page = posting.page || posting.text, years = yearsOf(title, page, posting.text), near = around(named);
  const facts = {
    title, company: company.name, cities: place.cities, offices: officesOf(place.cities, near, company), cityBasis: place.basis,
    workMode: work.remote ? "remote" as const : mode === "remote" ? "unknown" as const : mode, remoteFromPakistan: work.fromPakistan,
    level: levelOf(title, years, posting.text), yearsMin: years?.min ?? null, yearsMax: years?.max ?? null, field: fieldOf(title), ...skillsOf(title, posting.text), pay: payOf(near), ...extrasOf(posting.text),
    posted: posted || null, closes: posting.closes || null, trust: age !== null && age <= FRESH_DAYS ? "strong" as const : "good" as const, confirmedOn: "company" as const, source: "Company site",
    url: posting.url, boardUrl: null, website: company.website, foreignHq: company.foreignHq,
  };
  // One odd posting goes to a person. It must not make the whole list invalid.
  const job = jobSchema.safeParse({ id: jobId(facts), ...facts });
  return job.success ? { kind: "job", job: job.data } : ask(`its details are not usable: ${job.error.issues[0]?.path.join(".") ?? "unknown"}`);
};
