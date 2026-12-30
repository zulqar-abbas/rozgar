/** Faults an independent check found on 30 Dec 2026, each with the input that showed it. */
import { describe, expect, it } from "vitest";
import { decide, options } from "../scripts/refresh/decide";
import { readPosting } from "../scripts/refresh/job";
import { jobPostings, linksOf, textOf } from "../scripts/refresh/html";
import { closedIn } from "../scripts/refresh/closed";
import { filesFor } from "../scripts/refresh/files";
import { checkPage, readJob, withoutRepeats } from "../scripts/refresh/pages";
import { plain, report } from "../scripts/refresh/report";
import { parseRobots } from "../scripts/refresh/robots";
import { readBoard } from "../scripts/refresh/systems";
import type { Company, Posting } from "../scripts/refresh/types";
import { companiesToVisit, visitAll } from "../scripts/refresh/run";
import { visit } from "../scripts/refresh/visit";
import { ask, liveWeb, publicLookup, type Answer, type Page, type Web } from "../scripts/refresh/web";
import { job, TODAY } from "./make";

const company: Company = { name: "Example Co", website: "https://example.com", careers: ["https://example.com/careers"], cities: ["Lahore"], offices: [], foreignHq: null };
const posting = (over: Partial<Posting>): Posting => ({ title: "React Developer", url: "https://example.com/careers/react", location: "Lahore", posted: "", closes: "", remote: null, text: "", page: "", from: "page", applicants: "", beside: "", employer: "", changed: "", ...over });
const read = (over: Partial<Posting>, by: Partial<Company> = {}): ReturnType<typeof readPosting> => readPosting(posting(over), { ...company, ...by }, TODAY);
const AT = "https://example.com/careers/react";
const page = (over: Partial<Page>): Page => ({ status: 200, url: AT, body: "", problem: null, ...over });
const look = (body: string, title = "React Developer"): string => checkPage(page({ body }), AT, title, [], TODAY).state;
/** A made-up internet: anything not listed answers "not found". */
const web = (answers: Record<string, string | Partial<Page>>): Web => ({ get: (url) => { const a = answers[url] ?? (/\/api\/v1\/accounts\//.test(url) ? "{}" : undefined); return Promise.resolve(page({ url, ...(a === undefined ? { status: 404 } : typeof a === "string" ? { body: a } : a) })); } });
const states = async (w: Web, c: Company, listed: Parameters<typeof visit>[2]): Promise<string[]> => [...(await visit(w, c, listed, TODAY)).checks.values()].map((s) => s.state);

describe("a live job is not taken for a closed one", () => {
  it("by ordinary sentences with the same words", () => {
    for (const line of ["Applications will be accepted until the position is filled.", "This role is filled with new challenges", "We are not hiring freelancers for this role", "Our old product is no longer available", "If the position is closed you will be told", "No positions found for this category", "This position is available now", "This position may be filled at any time", "Our last role was filled within a week", "Each opening is filled on merit", "See other jobs: QA Engineer (this position is closed)", "Tell us even if this role is closed", "This position is not open to candidates outside Pakistan.", "This role is not available for remote work.", "This position is not open to agencies.", "We are no longer accepting applications by email. Please use the form.", "We may keep your data for six months after the position has been filled.", "What happens after the position is filled?", "We will let you know that the position has been filled", "The role is filled on a rolling basis.", "Trouble applying? It says this job is no longer accepting applications"]) expect(look(`<h1>React Developer</h1><p>${line}</p><p>Apply now</p>`), line).toBe("open");
  });
  it("but the plain statements still count", () => {
    for (const line of ["This position has been filled.", "Applications are closed", "This job is no longer available.", "We are no longer accepting applications", "We are not currently hiring.", "There are no open positions at the moment",
      "This position has been filled by an internal candidate.", "This job is closed to new applications.", "After careful review, this position has been filled.", "The position you are looking for is no longer available", "There are no vacancies.", "No open positions",
      "This position has now been filled", "Position closed", "Position filled", "Job is not available anymore", "This job posting has been removed.", "We are not accepting applications for this role.", "Applications are no longer being accepted.", "We have filled this position.", "We\u2019ve filled this role", "This job ad is no longer active.", "This job advert has expired", "The job you are trying to apply for has been filled.", "This role isn\u2019t available anymore", "The deadline has passed", "We regret to inform you that this position has been filled"]) expect(closedIn(`React Developer\n${line}\nLahore`), line).toMatchObject({ sure: true });
  });
  it("and a sentence that may be about another job leaves it open to doubt, not removed", () => {
    for (const line of ["Our engineer role is filled. We now hire another", "QA engineer position is closed", "Closed", "Status: Expired"]) expect(look(`<h1>React Developer</h1><p>${line}</p>`), line).toBe("unsure");
  });
  it("by the deadline of another job on the same page", () => {
    expect(look("<h1>React Developer</h1><p>Apply now</p><h3>Related jobs</h3><p>QA Engineer. Last date: 12 December 2026</p>")).toBe("open");
    for (const heading of ["You may also like", "Jobs you might like", "Other open positions", "Related jobs: see QA Engineer"]) expect(look(`<h1>React Developer</h1><p>Apply now</p><p>${heading}</p><p>QA Engineer. Last date: 12 December 2026</p>`), heading).toBe("open");
    // These can head a list of other jobs or be a menu above this one, so a passed date below them is only a doubt.
    for (const line of ["Our open vacancies", "Current openings"]) expect(look(`<h1>React Developer</h1><p>${line}</p><p>Last date: 12 December 2026</p>`), line).toBe("unsure");
    for (const line of ["More about this position", "About our open role", "Other details of the position"]) expect(look(`<h1>React Developer</h1><p>${line}</p><p>Deadline: 12 December 2026</p>`), line).toBe("gone");
    expect(look(`<h1>React Developer</h1><p>${"We build software for shops. ".repeat(150)}</p><p>Last date: 12 December 2026</p>`)).toBe("unsure");
    expect(look("<h1>React Developer</h1><p>Last date: 12 December 2026</p>")).toBe("gone");
  });
  it("by a board that answers with an empty or strange page", async () => {
    const own = { ...company, careers: ["https://acme.teamtailor.com"] }, listed = [job({ id: "t", title: "React Developer", url: "https://acme.teamtailor.com/jobs/123-react-developer" })];
    expect(await states(web({ "https://acme.teamtailor.com/jobs": "<h1>Checking your browser</h1>", "https://acme.teamtailor.com/jobs/123-react-developer": "<h1>React Developer</h1>" }), own, listed)).toEqual(["open"]);
  });
  it("by a whole site that answers 'not found'", async () => {
    const v = await visit(web({}), company, [job({ id: "a", url: AT }), job({ id: "b", url: `${AT}-2` })], TODAY);
    expect([[...v.checks.values()].map((c) => c.state), v.read]).toEqual([["unsure", "unsure"], false]);
    expect(await states(web({ "https://example.com/careers": "<h1>Careers</h1>" }), company, [job({ id: "a", url: AT })])).toEqual(["gone"]);
  });
  it("by the list of another board on the same system", async () => {
    const two = { ...company, careers: ["https://acme.breezy.hr"] }, url = "https://acme-pk.breezy.hr/p/0123456789ab-react";
    const board = JSON.stringify([{ name: "Other Engineer", url: "https://acme.breezy.hr/p/ffffffffffff-x", location: { name: "Lahore" } }]);
    expect(await states(web({ "https://acme.breezy.hr/json": board, [url]: "<h1>React Developer</h1>" }), two, [job({ id: "x", title: "React Developer", url })])).toEqual(["open"]);
  });
  it("when its board moved to the company's own address", async () => {
    const own = { ...company, careers: ["https://acme.teamtailor.com"] };
    expect(await states(web({ "https://acme.teamtailor.com/jobs": '<a href="https://careers.acme.com/jobs/123-react-developer">React Developer</a>' }), own, [job({ id: "t", url: "https://acme.teamtailor.com/jobs/123-react-developer" })])).toEqual(["open"]);
  });
  it("by a list that is known to be partial", async () => {
    const url = "https://careers.smartrecruiters.com/Acme", shown = await readBoard(web({ [url]: '<a href="https://jobs.smartrecruiters.com/Acme/744000001-x">Engineer</a>' }), { system: "smartrecruiters", id: "Acme" });
    expect([shown?.jobs.length, shown?.whole]).toEqual([1, false]);
  });
});

describe("a closed job does not stay", () => {
  it("when a banner above the title says so, at least as a doubt", () => {
    expect(look("<title>React Developer</title><p>This position has been filled.</p><h1>React Developer</h1><p>Lahore</p>")).toBe("unsure");
  });
  it("when the title is missing from the visible text", () => expect(look('<meta property="og:title" content="React Developer"><p>This position has been filled.</p>')).toBe("gone"));
  it("when a 'not found' page answers as if all were fine", () => {
    expect(look("<title>Page not found</title><p>React Developer jobs elsewhere</p>")).toBe("unsure");
    expect(look("<h1>Meet our engineers</h1>", "Engineer - Backend")).toBe("unsure");
  });
});

describe("one job is not mistaken for another", () => {
  const careers = "https://example.com/careers", body = "<h1>Software Engineer - Python</h1><p>Location: Lahore</p>";
  it("so a new Python job neither replaces nor hides behind the Java job", async () => {
    const java = job({ id: "java", title: "Software Engineer - Java", url: `${careers}/java` }), site = { [careers]: '<a href="/careers/python">Software Engineer - Python</a>', [`${careers}/python`]: body };
    for (const answers of [site, { ...site, [`${careers}/java`]: "<h1>Software Engineer - Java</h1>" }]) {
      const v = await visit(web(answers), company, [java], TODAY);
      expect(v.checks.get("java")).not.toHaveProperty("movedTo");
      expect(v.found.map((f) => (f.kind === "job" ? f.job.title : f.kind))).toEqual(["Software Engineer - Python"]);
    }
  });
});

describe("only real, open jobs in Pakistan are published", () => {
  it("reads places as people mean them", () => {
    for (const location of ["Mohali, Punjab, India", "Ludhiana, Punjab", "Hyderabad, Telangana"]) expect(read({ location, from: "system" }).kind, location).toBe("skip");
    expect(read({ location: "Hyderabad", from: "system" }).kind).toBe("ask");
    expect(read({ location: "", text: "Location: Hyderabad, Telangana" }).kind).not.toBe("job");
    expect(read({ location: "Hyderabad, Sindh, Pakistan" })).toMatchObject({ job: { cities: ["Hyderabad"] } });
    expect(read({ location: "", text: "This is an on-site role in Dubai, UAE." })).toMatchObject({ why: "outside Pakistan" });
    expect(read({ location: "", text: "This is an on-site role in Dubai, UAE. We were founded in Lahore." }).kind).toBe("ask");
    expect(read({ location: "", text: "Based in Lahore, Pakistan. Remote work from Dubai possible." }).kind).not.toBe("skip");
    expect(read({ location: "", text: "You will work in US hours. Our office is in Lahore." })).toMatchObject({ job: { cities: ["Lahore"] } });
    expect(read({ location: "", text: "Our offices\nLondon\nLahore\nWe are looking for a developer." }).kind).toBe("ask");
  });
  it("knows a job title from a heading", () => {
    for (const title of ["Three Pillars", "International Growth Hub", "Head Office Lahore", "Internal Audit Policies", "Talent Pool Engineer", "Employee Support", "Marketing Support Services"]) expect(read({ title }).kind, title).not.toBe("job");
  });
  it("leaves out expired posts, also when many share the deadline", async () => {
    expect(read({ closes: "2026-12-29" })).toMatchObject({ kind: "skip" });
    const jobs = ["A", "B", "C"].map((c) => ({ title: `Engineer ${c}`, url: `https://apply.workable.com/j/${c}1`, shortcode: c, city: "Lahore", country: "Pakistan", description: "Deadline: 20 December 2026" }));
    expect((await visit(web({ "https://apply.workable.com/api/v1/widget/accounts/x?details=true": JSON.stringify({ jobs }) }), { ...company, careers: ["https://apply.workable.com/x"] }, [], TODAY)).found).toEqual([]);
  });
  it("ignores a posting date that a site stamps on everything", async () => {
    const jobs = ["A", "B", "C"].map((c) => ({ title: `Engineer ${c}`, url: `https://apply.workable.com/j/${c}1`, shortcode: c, city: "Lahore", country: "Pakistan", published_on: TODAY }));
    const v = await visit(web({ "https://apply.workable.com/api/v1/widget/accounts/x?details=true": JSON.stringify({ jobs }) }), { ...company, careers: ["https://apply.workable.com/x"] }, [], TODAY);
    expect(v.found.map((f) => (f.kind === "job" ? f.job.posted : f.kind))).toEqual([null, null, null]);
  });
  it("asks a person when every job on a site carries the same old date", async () => {
    const found = async (dates: string[]): Promise<string[]> => {
      const jobs = dates.map((published_on, i) => ({ title: `Engineer ${"ABC"[i]}`, url: `https://apply.workable.com/j/${i}1`, shortcode: `${i}`, city: "Lahore", country: "Pakistan", published_on }));
      return (await visit(web({ "https://apply.workable.com/api/v1/widget/accounts/x?details=true": JSON.stringify({ jobs }) }), { ...company, careers: ["https://apply.workable.com/x"] }, [], TODAY)).found.map((f) => f.kind);
    };
    expect(await found(["2026-07-04", "2026-07-04", "2026-07-04"])).toEqual(["ask", "ask", "ask"]);
    expect(await found(["2026-07-04", "2026-08-01", "2026-12-20"])).toEqual(["job", "job", "job"]);
    expect(await found(["2026-12-01", "2026-12-01", "2026-12-01"])).toEqual(["job", "job", "job"]);
  });
  it("handles stale pages, other employers and unusable details", () => {
    expect(read({ changed: "2026-01-05" })).toMatchObject({ kind: "skip" });
    expect(read({ employer: "Pakistan Army" })).toMatchObject({ kind: "ask" });
    for (const employer of ["Telecom Italia", "Comcast", "Welcome Group"]) expect(read({ employer }).kind, employer).toBe("ask");
    for (const employer of ["Example (Pvt) Ltd", "example.com", "Example Technologies", "Example Pakistan"]) expect(read({ employer }).kind, employer).toBe("job");
    expect(read({ url: "https://example.com/a job" })).toMatchObject({ kind: "ask" });
    expect(read({ url: "" })).toMatchObject({ kind: "skip" });
  });
  it("leaves out remote jobs that are limited to another country", () => {
    expect(read({ location: "Remote", from: "page", text: "Fully remote position.\nOpen to US citizens only.\nWe work with teams in Pakistan and India every day." })).toMatchObject({ kind: "skip", why: "remote, but not for people in Pakistan" });
  });
  it("does not take skills from a menu that every page repeats", () => {
    const body = "Services: Salesforce and Odoo experience\n" + "You will write Python code for our customers every day. ".repeat(12);
    expect(withoutRepeats([1, 2, 3].map((n) => posting({ url: `https://example.com/careers/${n}`, text: `${body}${n}` })), []).every((p) => !p.text.includes("Salesforce"))).toBe(true);
  });
});

describe("the run as a whole", () => {
  const list = Array.from({ length: 100 }, (_, i) => job({ id: `j-${i}`, title: `Engineer ${i}`, url: `https://example.com/careers/${i}` }));
  const before = { checkedOn: TODAY, jobs: list };
  it("stops on a mass removal, also when as many new jobs appear", () => {
    const checks = new Map(list.map((j, i) => [j.id, i < 60 ? { state: "gone" as const, reason: "x" } : { state: "open" as const }]));
    const found = Array.from({ length: 60 }, (_, i) => ({ kind: "job" as const, job: job({ id: `n-${i}`, url: `https://example.com/careers/n${i}` }) }));
    expect(decide(before, {}, [{ company: "Example Co", read: true, checks, found, onBoards: new Set() }], TODAY).stop[0]).toContain("60 of 100");
  });
  it("keeps the jobs of a company that was not visited, and removes those of one that asked", () => {
    expect(decide(before, {}, [], TODAY).removed).toEqual([]);
    expect(decide({ checkedOn: TODAY, jobs: list.slice(0, 1) }, {}, [], TODAY, new Set(["Example Co"])).removed[0]?.reason).toContain("asked");
  });
  it("stops when the list would not be valid", () => {
    const found = [{ kind: "job" as const, job: { ...job({ id: "bad" }), url: "not an address" } }];
    expect(decide(before, {}, [{ company: "Example Co", read: true, checks: new Map(list.map((j) => [j.id, { state: "open" as const }])), found, onBoards: new Set() }], TODAY).stop[0]).toContain("not valid");
  });
  it("saves only when asked to, for all companies, and without a stop", () => {
    const save = (args: string[], stop: string[] = []): boolean => options(args).save({ stop });
    expect([save(["--write"]), save([]), save(["--write"], ["x"]), save(["--write", "--company", "A"]), save(["--write", "--company"])]).toEqual([true, false, false, false, false]);
  });
  it("puts the reason for a stop at the top of the report, and fits GitHub's limit", () => {
    const d = decide(before, {}, [], TODAY), long = Array.from({ length: 2_000 }, (_, i) => ({ company: "Example Co", title: `T${i}`.repeat(40), url: "https://example.com/careers/x", why: "w".repeat(190) }));
    const text = report({ ...d, stop: ["too many removed"], questions: long, removed: list.map((j) => ({ job: j, reason: "r".repeat(190) })), unconfirmed: list.map((j) => ({ job: { ...j, title: "u".repeat(190) }, reason: "r".repeat(190), days: 1 })) }, 100, 1);
    expect(text.startsWith("## Stopped")).toBe(true);
    expect(text.length).toBeLessThan(65_536);
  });
  it("leaves no way to link, mention or refer from a company's text", () => expect(plain("www.evil.example &commat;owner GH-12 #4")).not.toMatch(/www\.|&commat|GH-12|(?<!\\)#/));
});

describe("reading boards and pages", () => {
  const li = (n: number): string => `<a href="https://www.careers-page.com/acme/job/A${n}">Engineer ${n}</a>`, at = "https://www.careers-page.com/acme";
  it("calls a list complete only when its last page was reached", async () => {
    const whole = async (w: Web): Promise<boolean | undefined> => (await readBoard(w, { system: "manatal", id: "acme" }))?.whole;
    expect(await whole(web({ [at]: li(1), [`${at}?page=2`]: li(1) }))).toBe(true);
    expect(await whole(web({ [at]: li(1), [`${at}?page=2`]: { status: 500, problem: "unreachable" } }))).toBe(false);
    let n = 0;
    expect(await whole({ get: (url) => Promise.resolve(page({ url, body: li((n += 1)) })) })).toBe(false);
  });
  it("does not treat Workday's search result as the full list", async () => {
    const w: Web = { get: (url) => Promise.resolve(page({ url, body: JSON.stringify({ jobPostings: [{ title: "Engineer", externalPath: "/job/Lahore/Engineer_R1", locationsText: "Lahore" }] }) })) };
    expect((await readBoard(w, { system: "workday", id: "acme.wd3.myworkdayjobs.com|Careers" }))?.whole).toBe(false);
  });
  it("does not call a job closed while one of the company's boards cannot be read", async () => {
    const api = (id: string): string => `https://apply.workable.com/api/v1/widget/accounts/${id}?details=true`, own = { ...company, careers: ["https://apply.workable.com/a", "https://apply.workable.com/b"] };
    const one = JSON.stringify({ jobs: [{ title: "Other", url: "https://apply.workable.com/j/ZZZ", shortcode: "ZZZ", city: "Lahore", country: "Pakistan" }] }), listed = [job({ id: "x", url: "https://apply.workable.com/j/AAA" })], open = { "https://apply.workable.com/j/AAA": "<h1>Software Engineer</h1>" };
    expect(await states(web({ ...open, [api("a")]: one, [api("b")]: { status: 0, problem: "unreachable" } }), own, listed)).toEqual(["open"]);
    expect(await states(web({ ...open, [api("a")]: one, [api("b")]: one }), own, listed)).toEqual(["gone"]);
  });
  it("leaves a new job for the next run when its details cannot be read", async () => {
    const api = "https://apply.workable.com/api/v1", list = JSON.stringify({ jobs: [{ title: "Engineer", url: "https://apply.workable.com/j/A1", shortcode: "A1", city: "Lahore", country: "Pakistan" }] }), own = { ...company, careers: ["https://apply.workable.com/x"] };
    const found = async (details: Partial<Page>): Promise<number> => (await visit(web({ [`${api}/widget/accounts/x?details=true`]: list, [`${api}/accounts/x/jobs/A1`]: details }), own, [], TODAY)).found.length;
    expect([await found({ status: 429, problem: "unreachable" }), await found({ body: JSON.stringify({ workplace: "hybrid" }) })]).toEqual([0, 1]);
  });
  it("finds the posting date a page marks outside its JSON data", async () => {
    const url = "https://jobs.smartrecruiters.com/Acme/743999976559248-engineer", board = await readBoard(web({ "https://careers.smartrecruiters.com/Acme": `<a href="${url}">Engineer</a>`, [url]: '<meta itemprop="datePosted" content="2024-03-27T08:50:21.653Z"><h1>Engineer</h1>' }), { system: "smartrecruiters", id: "Acme" });
    expect((await board?.jobs[0]?.details())?.posted).toBe("2024-03-27");
  });
  it("reads on past a menu line that sounds like a list of other jobs", () => {
    for (const line of ["Explore. Learn. Grow. All roles →", "All open positions", "← Back to our jobs", "See all current openings"]) {
      const r = readJob(page({ body: `<h1>React Developer</h1><p>${line}</p><p>Posted 7 months ago</p>` }), AT, "", [], TODAY);
      expect(r.kind === "job" ? r.posting.posted : r.kind, line).toBe("2026-06-03");
    }
  });
  it("reads the employer, and ignores unfinished template pages", () => {
    const at = (body: string): ReturnType<typeof readJob> => readJob(page({ body }), AT, "", [], TODAY);
    expect(at('<h1>React Developer</h1><script type="application/ld+json">{"@type":"JobPosting","title":"React Developer","hiringOrganization":{"name":"Someone Else"}}</script>')).toMatchObject({ posting: { employer: "Someone Else" } });
    expect(at("<h1>React Developer</h1><p>Lorem ipsum dolor sit amet</p>").kind).toBe("none");
  });
  it("treats the application form as the same job", async () => {
    const v = await visit(web({ "https://example.com/careers": '<a href="/careers/react">React Developer</a>', [AT]: "<h1>React Developer</h1><p>Location: Lahore</p>", [`${AT}/apply-now`]: "<h1>React Developer</h1>" }), company, [job({ id: "r", title: "React Developer", cities: ["Karachi"], url: `${AT}/apply-now` })], TODAY);
    expect(v.found).toEqual([]);
  });
  it("ignores a far deadline that all jobs of a site share, and a doubled word in a title", async () => {
    const jobs = ["A", "B", "C"].map((c) => ({ title: `HR ${c} Intern Intern`, url: `https://apply.workable.com/j/${c}1`, shortcode: c, city: "Lahore", country: "Pakistan", description: "Deadline: 14 March 2027" }));
    const v = await visit(web({ "https://apply.workable.com/api/v1/widget/accounts/x?details=true": JSON.stringify({ jobs }) }), { ...company, careers: ["https://apply.workable.com/x"] }, [], TODAY);
    expect(v.found.map((f) => (f.kind === "job" ? [f.job.title, f.job.closes] : f.kind))).toEqual([["HR A Intern", null], ["HR B Intern", null], ["HR C Intern", null]]);
  });
  it("keeps its place on a page with letters that grow when made lower case", () => {
    expect(textOf('İstanbul<p>QA Engineer</p><script>This position is closed.</script>end')).toBe("İstanbul QA Engineer\nend");
    expect(linksOf('İ<a href="/x">QA Engineer</a>', AT)[0]?.text).toBe("QA Engineer");
  });
});

describe("visiting everyone", () => {
  const before = { checkedOn: TODAY, jobs: [job({ id: "a", url: AT }), job({ id: "h", company: "By Hand Co", url: "https://hand.example/jobs/1", title: "React Developer" })] };
  it("skips companies that asked to be left out, and checks jobs added by hand", async () => {
    const all = companiesToVisit([company, { ...company, name: "Gone Co" }], before.jobs, { left: new Set(["Gone Co"]) });
    expect(all.map((c) => c.name)).toEqual(["Example Co", "By Hand Co"]);
    expect(companiesToVisit([company], before.jobs, { left: new Set(), only: "By Hand Co" }).map((c) => c.name)).toEqual(["By Hand Co"]);
    const visits = await visitAll(web({ "https://hand.example/jobs/1": "<h1>React Developer</h1>" }), all, before, { today: TODAY, left: new Set() });
    expect(visits[1]?.checks.get("h")).toEqual({ state: "open" });
  });
  it("survives a crash and a site that never answers, and lets the others finish", async () => {
    const slow = { ...company, name: "Slow Co", careers: ["https://slow.example/careers"] }, broken = { ...company, name: "Broken Co", careers: ["https://broken.example/careers"] }, trouble: string[] = [];
    let asked = 0;
    const w: Web = { get: async (url) => { if (url.includes("broken")) throw new Error("crash"); if (url.includes("slow")) { asked += 1; await new Promise((r) => setTimeout(r, 60)); return page({ url, body: '<a href="/careers/more">See open jobs</a>' }); } return page({ url, body: "<h1>Software Engineer</h1>" }); } };
    const visits = await visitAll(w, [slow, broken, company], before, { today: TODAY, left: new Set(), maxMs: 20, onTrouble: (name) => trouble.push(name) });
    expect([visits.map((v) => v.read), trouble.toSorted()]).toEqual([[false, false, true], ["Broken Co", "Slow Co"]]);
    await new Promise((r) => setTimeout(r, 100));
    expect(asked).toBe(1);
  });
  it("writes the list only when it may be saved, and never two jobs with one id", () => {
    const d = decide(before, {}, [], TODAY);
    expect([Object.keys(filesFor(d, "r", false, [])), Object.keys(filesFor(d, "r", true, [])).length]).toEqual([[".refresh/report.md", ".refresh/decision.json"], 5]);
    expect(decide({ ...before, jobs: [before.jobs[0]!, before.jobs[0]!] }, {}, [], TODAY).stop.join()).toContain("share an id");
  });
  it("tells the owner what needs a look", () => {
    const d = decide(before, {}, [], TODAY), text = report({ ...d, emptied: ["Moved Co"], questions: [{ company: "Example Co", title: "Odd Engineer", url: AT, why: "it does not say where the job is" }] }, 2, 2);
    expect(text).toContain("**Please look:**");
    expect(text).toContain("Odd Engineer, Example Co: it does not say where the job is");
  });
});

describe("on the internet", () => {
  const answer = (over: Partial<Answer>): Answer => ({ status: 200, location: undefined, body: "", ...over });
  /** `sites` maps an address to its answer; `asked` records what was requested, `pauses` how long we waited. */
  const net = (sites: Record<string, Partial<Answer>>): { web: Web; asked: string[]; pauses: number[] } => {
    const asked: string[] = [], pauses: number[] = [];
    return { asked, pauses, web: liveWeb((url) => { asked.push(url.href); return url.href in sites ? Promise.resolve(answer(sites[url.href] ?? {})) : Promise.resolve(answer({ status: 404 })); }, (ms) => { pauses.push(ms); return Promise.resolve(); }) };
  };
  it("does not open what robots.txt forbids, also after a redirect to another site", async () => {
    const n = net({ "https://a.example/robots.txt": { body: "User-agent: *\nDisallow: /private" }, "https://a.example/jobs": { status: 302, location: "https://b.example/jobs" }, "https://b.example/robots.txt": { body: "User-agent: *\nDisallow: /" } });
    expect([(await n.web.get("https://a.example/private/1")).problem, (await n.web.get("https://a.example/jobs")).problem]).toEqual(["refused", "refused"]);
    expect(n.asked).not.toContain("https://a.example/private/1");
    expect(n.asked).not.toContain("https://b.example/jobs");
  });
  it("stays out when a site's rules cannot be read", async () => {
    const n = net({ "https://a.example/robots.txt": { status: 503 }, "https://a.example/jobs": {} });
    expect((await n.web.get("https://a.example/jobs")).problem).toBe("unreachable");
    expect(n.asked).not.toContain("https://a.example/jobs");
  });
  it("takes 403, 429 and 500 as trouble, and 404 as an answer", async () => {
    const n = net(Object.fromEntries([403, 429, 500, 404, 200].map((status) => [`https://a.example/${status}`, { status }])));
    expect(await Promise.all([403, 429, 500, 404, 200].map(async (s) => (await n.web.get(`https://a.example/${s}`)).problem))).toEqual(["unreachable", "unreachable", "unreachable", null, null]);
  });
  it("rests and asks once more when a site says it had too many requests, and is slower there from then on", async () => {
    let times = 0;
    const pauses: number[] = [], w = liveWeb((url) => Promise.resolve(answer({ status: url.pathname === "/1" && (times += 1) === 1 ? 429 : 200 })), (ms) => { pauses.push(ms); return Promise.resolve(); });
    expect([(await w.get("https://a.example/1")).status, times]).toEqual([200, 2]);
    expect(pauses).toContain(30_000);
    await w.get("https://a.example/2"); await w.get("https://a.example/3");
    expect(pauses).toContain(4_000);
  });
  it("asks once more for the rules of a site that is busy, instead of leaving it out", async () => {
    let times = 0;
    const w = liveWeb((url) => Promise.resolve(answer({ status: url.pathname === "/robots.txt" && (times += 1) === 1 ? 429 : 200 })), () => Promise.resolve());
    expect([(await w.get("https://a.example/1")).status, times]).toEqual([200, 2]);
  });
  it("pauses between two requests to one site, as long as the site asks for", async () => {
    const n = net({ "https://a.example/robots.txt": { body: "User-agent: *\nCrawl-delay: 4" } });
    await n.web.get("https://a.example/1"); await n.web.get("https://a.example/2");
    expect(n.pauses.filter((ms) => ms === 4_000).length).toBeGreaterThanOrEqual(1);
  });
  it("refuses private addresses at the last moment before connecting", async () => {
    for (const url of ["http://127.0.0.1:9/x", "http://[::1]/", "http://169.254.169.254/latest/meta-data", "file:///etc/hosts"]) await expect(ask(new URL(url), undefined), url).rejects.toThrow("not on the public internet");
  });
  it("refuses a public name that points inside a private network", async () => {
    const find = (ip: string): Promise<string> => new Promise((resolve) => publicLookup(() => Promise.resolve(ip))("a.example", {}, (error, address) => resolve(error ? "refused" : String(address))));
    expect([await find("10.0.0.5"), await find("93.184.216.34")]).toEqual(["refused", "93.184.216.34"]);
  });
  it("is not slowed down by a page or a rules file made to be slow", () => {
    const many = (piece: string): string => piece.repeat(Math.ceil(400_000 / piece.length)), started = performance.now();
    for (const piece of ["<", "<!--", "<a ", "\r", " \n ", "<script application/ld+json", "<script>"]) { textOf(many(piece)); linksOf(many(piece), AT); jobPostings(many(piece)); }
    readJob(page({ body: many("<h1") }), AT, "", [], TODAY); closedIn(many("position is ")); closedIn(many("this position ")); closedIn(many("no open "));
    parseRobots(`User-agent: *\nDisallow: /${"*a".repeat(40)}b`, "x").allows(`/${"a".repeat(3_000)}`);
    expect(performance.now() - started).toBeLessThan(5_000);
  });
});
