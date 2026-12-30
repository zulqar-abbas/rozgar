import { describe, expect, it } from "vitest";
import { decide } from "../scripts/refresh/decide";
import { companiesToHelp, helpNote, helpSchema, toHelp, withHelp, type Help } from "../scripts/refresh/help";
import { report } from "../scripts/refresh/report";
import { lookForHelp, refresh, type Inputs } from "../scripts/refresh/run";
import type { Company } from "../scripts/refresh/types";
import type { Web } from "../scripts/refresh/web";
import type { Check } from "../scripts/refresh/pages";
import type { Visit } from "../scripts/refresh/visit";
import { job } from "./make";

const TODAY = "2027-01-14", MAC = "2027-01-13", OLD = "2026-12-31";
const jobs = ["open", "gone", "both", "never"].map((id) => job({ id, title: `Engineer ${id}`, url: `https://example.com/careers/${id}` }));
const before = { checkedOn: "2027-01-11", jobs: [...jobs, ...Array.from({ length: 20 }, (_, i) => job({ id: `x-${i}`, company: "Other Co", url: `https://other.example/${i}` }))] };
const others: Visit = { company: "Other Co", read: true, checks: new Map(before.jobs.slice(4).map((j) => [j.id, { state: "open" }])), found: [], onBoards: new Set() };
const down = { state: "unsure" as const, reason: "the site answered 403" };
const github: Visit = { company: "Example Co", read: false, checks: new Map<string, Check>([["open", down], ["gone", down], ["both", { state: "gone", reason: "the page no longer exists" }], ["never", down]]), found: [], onBoards: new Set() };
const mac: Visit = { company: "Example Co", read: true, checks: new Map<string, Check>([["open", { state: "open" }], ["gone", { state: "gone", reason: "the page says: Position filled" }], ["both", { state: "open" }], ["never", down]]), found: [{ kind: "job", job: job({ id: "new", url: "https://example.com/careers/new" }) }, { kind: "skip", why: "outside Pakistan" }], onBoards: new Set() };
/** The file as it arrives on the other side: written, sent as text, read again. */
const sent = (on = MAC): Help => helpSchema.parse(JSON.parse(JSON.stringify(toHelp([mac], on))));
const seen = Object.fromEntries(before.jobs.map((j) => [j.id, OLD]));
const run = (help: Help | null): ReturnType<typeof decide> => decide(before, seen, withHelp([github, others], help, TODAY), TODAY);

describe("help from a second computer", () => {
  it("keeps live jobs of a site that blocks GitHub, which would leave after 14 days", () => {
    expect(run(null).removed.map((r) => r.job.id)).toContain("open");
    expect(run(sent()).dataset.jobs.map((j) => j.id)).toContain("open");
  });
  it("removes what it saw closed, adds what it found, and counts the company as read", () => {
    const d = run(sent());
    expect(d.removed.find((r) => r.job.id === "gone")?.reason).toBe("the page says: Position filled");
    expect([d.added.map((j) => j.id), d.unread]).toEqual([["new"], []]);
  });
  it("remembers the day a job was really seen, so a computer that stays off cannot keep it alive", () => {
    const d = run(sent());
    expect([d.lastSeen["open"], d.lastSeen["new"], d.lastSeen["x-0"]]).toEqual([MAC, MAC, TODAY]);
    expect(decide(before, { ...seen, open: "2027-01-14" }, withHelp([github, others], sent(), TODAY), TODAY).lastSeen["open"]).toBe("2027-01-14");
  });
  it("never overrules what GitHub saw itself, nor adds jobs to a company GitHub could read", () => {
    expect(run(sent()).removed.find((r) => r.job.id === "both")?.reason).toBe("the page no longer exists");
    expect(withHelp([{ ...github, read: true }], sent(), TODAY)[0]?.found).toEqual([]);
  });
  it("leaves alone what neither could see", () => expect(run(sent()).removed.find((r) => r.job.id === "never")?.reason).toContain("not confirmed for 14 days"));
  it("covers a company that crashed in the main run", () => {
    expect(withHelp([{ ...github, checks: new Map() }], sent(), TODAY)[0]?.checks.get("open")).toMatchObject({ state: "open", on: MAC });
  });
  it("does not use answers that are too old or from the future", () => {
    for (const on of ["2027-01-03", "2027-01-15"]) expect(run(sent(on)).removed.map((r) => r.job.id), on).toContain("open");
    expect(run(sent("2027-01-04")).dataset.jobs.map((j) => j.id)).toContain("open");
  });
  it("tells the owner in time when the second computer has been off", () => {
    expect([helpNote(null, TODAY), helpNote(sent("2027-01-09"), TODAY)]).toEqual(["", ""]);
    expect(helpNote(sent("2027-01-08"), TODAY)).toContain("6 days ago");
    expect(helpNote(sent("2027-01-02"), TODAY)).toContain("not used");
    expect(report(run(null), 24, 2, helpNote("unusable", TODAY))).toContain("**Please look:** The answers of the second computer could not be read");
  });
  it("refuses a file with something else in it", () => {
    expect(helpSchema.safeParse({ on: MAC, visits: [{ ...toHelp([mac], MAC).visits[0], checks: { open: { state: "open", movedTo: "javascript:alert(1)" } } }] }).success).toBe(false);
  });
  it("does not remove a job that was seen open after the second computer called it closed", () => {
    const d = decide(before, { ...seen, gone: "2027-01-14" }, withHelp([github, others], sent(), TODAY), TODAY);
    expect(d.unconfirmed.map((u) => u.job.id)).toContain("gone");
  });
  it("does not add a job that closed since the second computer saw it", () => {
    const late = helpSchema.parse(JSON.parse(JSON.stringify(toHelp([{ ...mac, found: [{ kind: "job", job: job({ id: "late", url: "https://example.com/careers/late", closes: "2027-01-13" }) }] }], MAC))));
    expect(run(late).added).toEqual([]);
  });
  it("keeps GitHub's own reason when the second computer was not sure either", () => {
    const h = helpSchema.parse(JSON.parse(JSON.stringify(toHelp([{ ...mac, checks: new Map<string, Check>([["open", { state: "unsure", reason: "from the Mac" }]]) }], MAC))));
    expect(withHelp([github], h, TODAY)[0]?.checks.get("open")).toEqual(down);
  });
  it("notices a shared board when only the second computer could read it", () => {
    const twin: Visit = { ...github, company: "Sister Co", checks: new Map() }, onBoards = new Set(["breezy:0123456789ab"]), found = [{ kind: "job" as const, job: job({ id: "s", url: "https://shared.breezy.hr/p/0123456789ab-x" }) }];
    const h = helpSchema.parse(JSON.parse(JSON.stringify(toHelp([{ ...mac, found, onBoards }, { ...mac, company: "Sister Co", found, onBoards }], MAC))));
    const d = decide(before, seen, withHelp([github, twin, others], h, TODAY), TODAY);
    expect([d.added, d.questions.length]).toEqual([[], 1]);
  });
});

describe("which companies the second computer looks at", () => {
  const company = (name: string, careers: string[] = []): Company => ({ name, website: null, careers, cities: [], offices: [], foreignHq: null });
  const list = { checkedOn: "2027-01-11", jobs: [job({ id: "a", company: "Blocked Co" }), job({ id: "b", company: "Fine Co" })] };
  it("those with a job the last run could not confirm, also while an update waits to be merged", () => {
    expect([...companiesToHelp(list, { a: "2027-01-07", b: "2027-01-11" }, [], [])]).toEqual(["Blocked Co"]);
    expect([...companiesToHelp(list, { a: "2027-01-11", b: "2027-01-14" }, [], [])]).toEqual(["Blocked Co"]);
  });
  it("all with a job before the first run", () => expect([...companiesToHelp(list, {}, [], [])]).toEqual(["Blocked Co", "Fine Co"]));
  it("those the last run could not read, also when they have no job on the list any more", () => {
    expect([...companiesToHelp(list, { a: "2027-01-11", b: "2027-01-11" }, ["Empty Co"], [])]).toEqual(["Empty Co"]);
  });
  it("both companies of a shared board", () => {
    const all = [company("Empty Co", ["https://shared.breezy.hr"]), company("Sister Co", ["https://shared.breezy.hr/"]), company("Fine Co", ["https://fine.breezy.hr"])];
    expect([...companiesToHelp(list, { a: "2027-01-11", b: "2027-01-11" }, ["Empty Co"], all)]).toEqual(["Empty Co", "Sister Co"]);
  });
});

describe("both computers together", () => {
  const site = (name: string): Company => ({ name, website: `https://${name}.example`, careers: [`https://${name}.example/careers`], cities: ["Lahore"], offices: [], foreignHq: null });
  const one = job({ id: "one", company: "blocked", title: "React Developer", url: "https://blocked.example/careers/one" }), two = job({ id: "two", company: "fine", title: "QA Engineer", url: "https://fine.example/careers/two" });
  /** GitHub is blocked by one site, the Mac by none. */
  const net = (blocked: boolean, asked: string[] = []): Web => ({ get: (url) => {
    asked.push(new URL(url).host);
    if (blocked && url.includes("blocked")) return Promise.resolve({ status: 403, url, body: "", problem: "unreachable" });
    return Promise.resolve({ status: 200, url, problem: null, body: url.endsWith("/one") ? "<h1>React Developer</h1>" : url.endsWith("/two") ? "<h1>QA Engineer</h1>" : url.endsWith("/new") ? "<h1>Node.js Developer</h1><p>Location: Lahore</p>" : url.includes("blocked") ? '<h1>Careers</h1><a href="/careers/new">Node.js Developer</a>' : "<h1>Careers</h1>" });
  } });
  const input = (over: Partial<Inputs> = {}): Inputs => ({ list: { checkedOn: "2027-01-11", jobs: [one, two] }, lastSeen: { one: OLD, two: "2027-01-11" }, companies: [site("blocked"), site("fine"), site("left")], left: new Set(["left"]), blocked: [], help: null, ...over });
  it("GitHub alone loses the job after 14 days, and with the Mac's file keeps it and gains the new one", async () => {
    const alone = await refresh(net(true), input(), ["--write"], TODAY);
    expect(alone.decision.removed.map((r) => r.job.id)).toEqual(["one"]);
    const asked: string[] = [], { text } = await lookForHelp(net(false, asked), input(), MAC);
    expect(new Set(asked)).toEqual(new Set(["blocked.example"]));
    const both = await refresh(net(true), input({ help: text }), ["--write"], TODAY);
    expect(both.decision.dataset.jobs.map((j) => j.title).toSorted()).toEqual(["Node.js Developer", "QA Engineer", "React Developer"]);
    expect(JSON.parse(both.files["data/last-seen.json"] ?? "{}")).toMatchObject({ one: MAC, two: TODAY });
    expect(JSON.parse(both.files["data/blocked.json"] ?? "[]")).toEqual(["blocked"]);
  });
  it("goes on without a broken file, and says so in the report", async () => {
    const r = await refresh(net(true), input({ help: "{ not json" }), [], TODAY);
    expect(r.files[".refresh/report.md"]).toContain("The answers of the second computer could not be read");
    expect(Object.keys(r.files)).not.toContain("data/jobs.source.json");
  });
  it("neither computer visits a company that asked to be left out", async () => {
    const asked: string[] = [];
    await refresh(net(false, asked), input(), [], TODAY); await lookForHelp(net(false, asked), input({ blocked: ["left"] }), TODAY);
    expect(asked).not.toContain("left.example");
  });
});
