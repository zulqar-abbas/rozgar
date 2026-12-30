import { describe, expect, it } from "vitest";
import { decide } from "../scripts/refresh/decide";
import { companiesToHelp, helpNote, helpSchema, toHelp, withHelp, type Help } from "../scripts/refresh/help";
import { report } from "../scripts/refresh/report";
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
  it("looks only at companies with a job the last run could not confirm", () => {
    const list = { checkedOn: "2027-01-11", jobs: [job({ id: "a", company: "Blocked Co" }), job({ id: "b", company: "Fine Co" })] };
    expect([...companiesToHelp(list, { a: "2027-01-07", b: "2027-01-11" })]).toEqual(["Blocked Co"]);
    expect([...companiesToHelp(list, {})]).toEqual(["Blocked Co", "Fine Co"]);
    // The update of 14 January is not merged yet, so the list still says the 11th.
    expect([...companiesToHelp(list, { a: "2027-01-11", b: "2027-01-14" })]).toEqual(["Blocked Co"]);
  });
});
