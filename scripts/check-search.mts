/** Checks the search against the real list: what people type must agree with the filters, and every company and title must be findable. Run after a data refresh: `npx tsx scripts/check-search.mts`. */
import { NO_FILTERS, applyFilters, fitsYears, monthlyPkr } from "../src/core/filters"; import { createSearch } from "../src/core/search"; import { dataset } from "../src/generated/dataset.mjs"; import { allSkills } from "../src/core/schema";
const WEEK = new Date(Date.parse(dataset.checkedOn) - 7 * 864e5).toISOString().slice(0, 10);
const s = createSearch(dataset.jobs), T = dataset.checkedOn, ask = (q: string) => s.find({ ...NO_FILTERS, q }, T); let bad = 0, n = 0, empty = 0;
const fail = (q: string, why: string) => { if (bad++ < 12) console.log("WRONG", q, "->", why); };
// 1. every skill x city x years x pay: nothing in the results may break what was typed, and nothing the filters find may be missing
const skills = ["React", "Node.js", "Python", "PHP", "Java", "Flutter", "WordPress", "SEO", "Figma", "AWS", "SQL", "Excel", "Angular", "Laravel", "Shopify", "Docker", "Odoo", "Unity"];
for (const k of skills) for (const c of ["Lahore", "Karachi", "Islamabad"]) for (const [text, test] of [["", () => true], ["2 years", (j: any) => fitsYears(j, 2)], ["100k", (j: any) => (monthlyPkr(j) ?? 0) >= 100000], ["remote", (j: any) => j.workMode === "remote"], ["last 7 days", (j: any) => j.posted && j.posted >= WEEK]] as const) {
  const q = `${k} ${c} ${text}`.trim(), f = ask(q); n++; const loose = f.notes.length > 0; if (!f.jobs.length) empty++;
  const truth = applyFilters(dataset.jobs, { ...NO_FILTERS, cities: [c], skills: [k] }, T).filter(test as any);
  if (!loose) { for (const j of f.jobs) if (!j.cities.includes(c) || !allSkills(j).includes(k) && !/mern|mean/i.test(j.title) || !(test as any)(j)) fail(q, `${j.title} | ${j.company}`); for (const j of truth) if (!f.jobs.includes(j)) fail(q, `missing ${j.title} | ${j.company}`); } else if (truth.length) fail(q, `loosened although ${truth.length} fit`); }
// 2. every area by its own name
for (const a of new Set(dataset.jobs.flatMap((j) => j.offices.map((o) => `${o.area}|${o.city}`)))) { const [area, city] = a.split("|"); const f = ask(`${area} ${city}`); n++; const t = dataset.jobs.filter((j) => j.offices.some((o) => o.area === area && o.city === city)); if (t.some((j) => !f.jobs.includes(j))) fail(`${area} ${city}`, `missing ${t.filter((j) => !f.jobs.includes(j)).length} of ${t.length} [${f.read.map((r) => r.label)}] ${f.notes}`); }
// 3. every company by its name, every job by its own title
const co = [...new Set(dataset.jobs.map((j) => j.company))]; let cm = 0; for (const c of co) { n++; const f = ask(c); if (!f.jobs.slice(0, 10).some((j) => j.company === c)) { cm++; if (cm < 12) console.log("company not on top:", c, "|", f.read.map((r) => r.label).join(","), f.jobs.length, f.notes.join(" ")); } }
let tm = 0, tn = 0; for (let i = 0; i < dataset.jobs.length; i += 4) { const j = dataset.jobs[i]!; tn++; const f = ask(j.title); if (!f.jobs.slice(0, 20).some((x) => x.title === j.title)) { tm++; if (tm < 16) console.log("title not on top:", j.title, "|", f.read.map((r) => r.label).join(","), f.jobs.length); } }
console.log({ checks: n, wrong: bad, empty, companies: co.length, companyMissed: cm, titles: tn, titleMissed: tm });
