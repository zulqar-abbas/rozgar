import { describe, expect, it } from "vitest";
import { decide, KEEP_UNSEEN_DAYS } from "../scripts/refresh/decide";
import { datesIn, levelOf, skillsOf, tidyTitle, yearsIn } from "../scripts/refresh/facts";
import { readPosting } from "../scripts/refresh/job";
import { checkPage, readJob } from "../scripts/refresh/pages";
import { payOf } from "../scripts/refresh/pay";
import { plain, report } from "../scripts/refresh/report";
import { parseRobots } from "../scripts/refresh/robots";
import { jobKey, systemOf } from "../scripts/refresh/systems";
import type { Company, Posting } from "../scripts/refresh/types";
import { visit, type Visit } from "../scripts/refresh/visit";
import { isPrivate, type Page, type Web } from "../scripts/refresh/web";
import type { Job } from "../src/core/schema";
import { job, TODAY } from "./make";

const company: Company = { name: "Example Co", website: "https://example.com", careers: ["https://example.com/careers"], cities: ["Lahore"], offices: [{ city: "Lahore", area: "Gulberg" }], foreignHq: null };
const posting = (over: Partial<Posting>): Posting => ({ title: "React Developer", url: "https://example.com/careers/react", location: "", posted: "2026-12-20", closes: "", remote: null, text: "", page: "", from: "page", applicants: "", beside: "", employer: "", changed: "", ...over });
const read = (over: Partial<Posting>, by: Partial<Company> = {}): ReturnType<typeof readPosting> => readPosting(posting(over), { ...company, ...by }, TODAY);
const page = (over: Partial<Page> = {}): Page => ({ status: 200, url: "https://example.com/careers/react", body: "", problem: null, ...over });
const jobs = (n: number, over: Partial<Job> = {}): Job[] => Array.from({ length: n }, (_, i) => job({ id: `job-${i}`, title: `Engineer ${i}`, url: `https://example.com/careers/${i}`, ...over }));
type Check = Visit["checks"] extends Map<string, infer C> ? C : never;
const seen = (list: readonly Job[], check: (j: Job, i: number) => Check, over: Partial<Visit> = {}): Visit => ({ company: "Example Co", read: true, checks: new Map(list.map((j, i) => [j.id, check(j, i)])), found: [], onBoards: new Set(), ...over });
const OPEN: Check = { state: "open" };
const run = (list: Job[], visits: Visit[], lastSeen: Record<string, string> = {}, today = TODAY): ReturnType<typeof decide> => decide({ checkedOn: "2026-12-30", jobs: list }, lastSeen, visits, today);

describe("what happens to a listed job", () => {
  const list = jobs(20);
  it("removes a job its company closed, and says why", () => {
    const d = run(list, [seen(list, (_, i) => (i === 3 ? { state: "gone", reason: "the page no longer exists" } : OPEN))]);
    expect(d.removed.map((r) => [r.job.id, r.reason])).toEqual([["job-3", "the page no longer exists"]]);
    expect(d.dataset.jobs).toHaveLength(19);
  });
  it("keeps a job while its site is down, and drops it only after two weeks without a good check", () => {
    const down = seen(list, (_, i) => (i === 0 ? { state: "unsure", reason: "the site did not answer" } : OPEN));
    const early = run(list, [down], { "job-0": "2026-12-30" }, "2027-01-12"), late = run(list, [down], { "job-0": "2026-12-30" }, "2027-01-13");
    expect([early.dataset.jobs.length, early.unconfirmed[0]?.days, late.dataset.jobs.length]).toEqual([20, KEEP_UNSEEN_DAYS - 1, 19]);
    expect(early.lastSeen["job-0"]).toBe("2026-12-30");
    expect(early.lastSeen["job-1"]).toBe("2027-01-12");
  });
  it("removes jobs past their closing date, also when the page still opens", () => {
    const old = [...list, job({ id: "old", closes: "2026-12-29", url: "https://example.com/careers/old" })];
    expect(run(old, [seen(old, () => OPEN)]).removed.map((r) => r.job.id)).toEqual(["old"]);
  });
  it("takes down jobs of a site that asks automated readers to stay out", () => {
    expect(run(list, [seen(list, (_, i) => (i === 5 ? { state: "refused" } : OPEN))]).removed[0]?.reason).toContain("stay out");
  });
  it("keeps the checked facts and the id when only the address changed", () => {
    const d = run(list, [seen(list, (_, i) => (i === 1 ? { state: "open", movedTo: "https://example.com/jobs/new-1" } : OPEN))]);
    expect(d.dataset.jobs.find((j) => j.id === "job-1")).toEqual({ ...list[1], url: "https://example.com/jobs/new-1" });
  });
});

describe("the brakes", () => {
  it("stops when too many jobs would be removed", () => {
    const list = jobs(100), lose = (n: number): string[] => run(list, [seen(list, (_, i) => (i < n ? { state: "gone", reason: "x" } : OPEN))]).stop;
    expect(lose(15)).toEqual([]);
    expect(lose(16)[0]).toContain("16 of 100 jobs");
  });
  it("stops when too many companies could not be read", () => {
    const list = Array.from({ length: 8 }, (_, i) => job({ id: `c-${i}`, company: `Co ${i}`, url: `https://co${i}.com/careers/1` }));
    const stop = (down: number): string[] => run(list, list.map((j, i) => seen([j], () => (i < down ? { state: "unsure", reason: "down" } : OPEN), { company: j.company, read: i >= down }))).stop;
    expect(stop(2)).toEqual([]);
    expect(stop(3)[0]).toContain("3 of 8 companies");
  });
  it("points out a company that lost everything at once", () => {
    const list = [...jobs(60), ...jobs(5, { company: "Moved Co" }).map((j) => ({ ...j, id: `m-${j.id}`, url: `${j.url}m` }))];
    const visits = [seen(list.slice(0, 60), () => OPEN), seen(list.slice(60), () => ({ state: "gone", reason: "x" }), { company: "Moved Co" })];
    expect(run(list, visits).emptied).toEqual(["Moved Co"]);
  });
});

describe("new jobs", () => {
  const list = jobs(10);
  it("adds a new job once, and never one that is already listed under another address of the same job", () => {
    const known = [...list, job({ id: "w", url: "https://apply.workable.com/j/ABC123" })];
    const found = [{ kind: "job" as const, job: job({ id: "again", url: "https://apply.workable.com/example/j/ABC123" }) }, { kind: "job" as const, job: job({ id: "new", url: "https://example.com/careers/new" }) }];
    expect(run(known, [seen(known, () => OPEN, { found })]).added.map((j) => j.id)).toEqual(["new"]);
  });
  it("asks a person when two companies use the same jobs page", () => {
    const found = [{ kind: "job" as const, job: job({ id: "s", url: "https://shared.breezy.hr/p/0123456789ab-x" }) }], onBoards = new Set(["breezy:0123456789ab"]);
    // Sister Co already lists a job with that title, so only Example Co reports it as new.
    const d = run(list, [seen(list, () => OPEN, { found, onBoards }), seen([], () => OPEN, { company: "Sister Co", onBoards })]);
    expect([d.added.length, d.questions[0]?.why]).toEqual([0, "Example Co and Sister Co use the same jobs page"]);
  });
  it("does not guess a place: a job that names none goes to a person", () => {
    expect(read({ text: "We need a React developer with 3 years of experience." })).toMatchObject({ kind: "ask", why: "it does not say where the job is" });
    expect(read({ text: "Fully remote position.\nReact experience required." })).toMatchObject({ kind: "ask", why: "remote, but it does not say Pakistan" });
  });
  it("leaves out jobs abroad, also when the company has an office in Lahore", () => {
    expect(read({ location: "Dubai, UAE" })).toMatchObject({ kind: "skip", why: "outside Pakistan" });
    expect(read({ text: "Location: Riyadh, Saudi Arabia\nJoin our team" })).toMatchObject({ kind: "skip", why: "outside Pakistan" });
    expect(read({ location: "Remote", text: "Remote position. Candidates must be based in the United States.", from: "system" }, { foreignHq: "Austin, US" })).toMatchObject({ kind: "skip" });
  });
  it("reads the facts a post states", () => {
    const r = read({ location: "Lahore, Pakistan", text: "Hybrid\n3-5 years of experience with React and Node.js\nSalary: PKR 150,000 - 250,000 per month\nOffice: Johar Town, Lahore" });
    expect(r).toMatchObject({ kind: "job", job: { cities: ["Lahore"], workMode: "hybrid", yearsMin: 3, yearsMax: 5, level: "Mid-level", field: "Frontend", tags: ["React"], skills: ["Node.js"], pay: { min: 150_000, max: 250_000, currency: "PKR", period: "month" }, offices: [{ city: "Lahore", area: "Johar Town", basis: "job" }], confirmedOn: "company", trust: "strong" } });
  });
  it("believes \"Hybrid\" over a loose mention of remote work", () => {
    expect(read({ location: "Lahore", text: "Hybrid\nThis is a remote position for the first month." })).toMatchObject({ job: { workMode: "hybrid", remoteFromPakistan: "no" } });
  });
  it("uses the company's office only as a labelled fallback for the neighbourhood", () => {
    expect(read({ location: "Lahore" })).toMatchObject({ job: { offices: [{ area: "Gulberg", basis: "company" }] } });
  });
  it("does not publish a post that is over six months old", () => { expect(read({ location: "Lahore", posted: "2026-05-01" })).toMatchObject({ kind: "skip", why: "posted more than six months ago" }); });
});

describe("reading words the way they are meant", () => {
  it("tells real pay from budgets, bonuses and benefits", () => {
    expect(payOf("Salary: 80k - 120k")).toEqual({ min: 80_000, max: 120_000, currency: "PKR", period: "month" });
    expect(payOf("Compensation: $60,000 - $80,000")).toMatchObject({ currency: "USD", period: "year" });
    expect(payOf("Salary up to PKR 90,000")).toMatchObject({ min: null, max: 90_000 });
    for (const line of ["Manage a budget of PKR 500,000 per month", "Medical allowance of PKR 100,000", "We raised $20 million", "Salary: market competitive"]) expect(payOf(line)).toBeNull();
  });
  it("tells experience asked for from company history and age", () => {
    expect(yearsIn("Minimum two years of experience required")).toEqual({ min: 2, max: null });
    expect(yearsIn("Experience: Fresh to 1 year")).toEqual({ min: 0, max: 1 });
    for (const line of ["We have over 15 years of history", "Minimum age required: 18 years"]) expect(yearsIn(line)).toBeNull();
  });
  it("does not take skills from lines about the company or lines that rule them out", () => {
    expect(skillsOf("Backend Engineer", "We are a leading provider of Salesforce solutions.\nYou will write Python.\nNo experience with Java needed.").skills).toEqual(["Python"]);
  });
  it("cleans a title without losing its meaning", () => {
    expect(tidyTitle("Hiring: Senior React Developer - Example Co", "Example Co")).toBe("Senior React Developer");
    expect(tidyTitle("Lead (AI) Engineer", "Example Co")).toBe("Lead (AI) Engineer");
    expect(levelOf("Lead Generation Executive", null, "")).toBe("Not stated");
  });
  it("reads written dates and refuses impossible ones", () => {
    expect(datesIn("Posted 3 days ago\nDeadline: 5th January, 2027", TODAY)).toEqual({ posted: "2026-12-27", closes: "2027-01-05" });
    expect(datesIn("Deadline: 31 February 2027", TODAY).closes).toBe("");
  });
});

describe("one look at a page", () => {
  const at = "https://example.com/careers/react", look = (p: Partial<Page>): string => checkPage(page(p), at, "React Developer", [], TODAY).state;
  it("believes only clear signs that a job is over", () => {
    expect(look({ status: 404 })).toBe("gone");
    expect(look({ body: "<h1>React Developer</h1><p>This position has been filled.</p>" })).toBe("gone");
    expect(look({ url: "https://example.com/careers", body: "<h1>Careers</h1>" })).toBe("gone");
    expect(look({ body: "<h1>React Developer</h1><p>Apply now</p>" })).toBe("open");
    expect(look({ status: 503, problem: "unreachable" })).toBe("unsure");
    expect(look({ body: "<div id=app></div>" })).toBe("unsure");
    expect(look({ status: 0, problem: "refused" })).toBe("refused");
  });
  it("finds the title when the site spells it another way", () => { expect(checkPage(page({ body: "<h1>Sr. Full Stack Developer (Lahore)</h1>" }), at, "Senior Full-Stack Developer", [], TODAY).state).toBe("open"); });
  it("ignores a closing date the page makes up each day", () => {
    const made = (validThrough: string): string => { const r = readJob(page({ body: `<h1>React Developer</h1><script type="application/ld+json">{"@type":"JobPosting","title":"React Developer","validThrough":"${validThrough}"}</script>` }), at, "", [], TODAY); return r.kind === "job" ? r.posting.closes : r.kind; };
    expect([made("2027-01-29"), made("2027-01-17"), made("2026-12-01")]).toEqual(["", "2027-01-17", "closed"]);
  });
});

describe("a whole visit", () => {
  const web = (answers: Record<string, Partial<Page>>): Web => ({ get: (url) => Promise.resolve(page({ url, ...(answers[url] ?? (/\/api\/v1\/accounts\//.test(url) ? { body: "{}" } : { status: 404 })) })) });
  const board = (codes: string[]): Partial<Page> => ({ body: JSON.stringify({ jobs: codes.map((code) => ({ title: `Engineer ${code}`, url: `https://apply.workable.com/j/${code}`, shortcode: code, city: "Lahore", country: "Pakistan", description: "React" })) }) });
  const API = "https://apply.workable.com/api/v1/widget/accounts/example?details=true", onBoard = { ...company, careers: ["https://apply.workable.com/example"] };
  const listed = ["AAA", "BBB"].map((code) => job({ id: code.toLowerCase(), title: `Engineer ${code}`, url: `https://apply.workable.com/j/${code}` }));
  it("trusts a board it could read, and nothing when it could not", async () => {
    const up = await visit(web({ [API]: board(["AAA", "CCC"]) }), onBoard, listed, TODAY);
    expect([...up.checks.values()].map((c) => c.state)).toEqual(["open", "gone"]);
    expect(up.found.map((f) => (f.kind === "job" ? f.job.title : f.kind))).toEqual(["Engineer CCC"]);
    // Also the listed one: that is how a board shared by two companies is noticed.
    expect([...up.onBoards]).toEqual(["workable:aaa", "workable:ccc"]);
    const down = await visit({ get: (url) => Promise.resolve(page({ url, status: 0, problem: "unreachable" })) }, onBoard, listed, TODAY);
    expect([[...down.checks.values()].map((c) => c.state), down.read]).toEqual([["unsure", "unsure"], false]);
  });
  it("follows a job that got a new address instead of removing and adding it", async () => {
    const v = await visit(web({
      "https://example.com/careers": { body: '<a href="/careers/react-developer-2">React Developer</a>' },
      "https://example.com/careers/react-developer-2": { body: "<h1>React Developer</h1><p>Location: Lahore</p><p>Apply now</p>" },
    }), company, [job({ id: "r", title: "React Developer", url: "https://example.com/careers/react-old" })], TODAY);
    expect(v.checks.get("r")).toEqual({ state: "open", movedTo: "https://example.com/careers/react-developer-2" });
    expect(v.found).toEqual([]);
  });
});

describe("being a polite and safe guest", () => {
  it("follows robots.txt: own name first, longest rule wins", () => {
    const r = parseRobots("User-agent: *\nDisallow: /\n\nUser-agent: JobListChecker\nUser-agent: other\nDisallow: /private\nAllow: /private/jobs$\nCrawl-delay: 3", "joblistchecker");
    expect([r.allows("/careers"), r.allows("/private/x"), r.allows("/private/jobs"), r.delayMs]).toEqual([true, false, true, 3_000]);
    expect(parseRobots("User-agent: *\nDisallow: /*?page=", "x").allows("/jobs?page=2")).toBe(false);
    expect(parseRobots("User-agent: *\nDisallow:", "x").allows("/")).toBe(true);
  });
  it("never opens an address inside a private network", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "192.168.1.1", "::1", "fd00::1", "::ffff:127.0.0.1", "nonsense"]) expect(isPrivate(ip), ip).toBe(true);
    for (const ip of ["1.1.1.1", "104.16.0.1"]) expect(isPrivate(ip), ip).toBe(false);
  });
  it("knows one job by its number, whatever the address looks like", () => {
    expect(jobKey("https://apply.workable.com/acme/j/3F2A/")).toBe(jobKey("https://apply.workable.com/j/3F2A"));
    expect(jobKey("https://www.acme.com/careers/?gh_jid=123")).toBe(jobKey("https://boards.greenhouse.io/acme/jobs/123"));
    expect(systemOf("https://acme.careers-page.com/jobs/6c1689bc-53cd-4b63-bbbe-78b3bf3b778c")).toBeNull();
  });
  it("does not let a company page write into the pull request", () => {
    expect(plain("[click](https://evil.example) @someone <img src=x>\n# Big")).not.toMatch(/(?<!\\)\]\(|https:\/\/|@someone|(?<!\\)<|\n/);
    const list = jobs(10), bad = job({ id: "bad", title: "Engineer</details>\n# Merged @owner", url: "https://example.com/careers/bad" });
    const text = report(run(list, [seen(list, () => OPEN, { found: [{ kind: "job", job: bad }] })]), 10, 1);
    expect(text.match(/<\/details>/g)).toHaveLength(1);
    expect(text).not.toContain("@owner");
  });
});
