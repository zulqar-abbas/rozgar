import { describe, expect, it } from "vitest";
import { applyFilters, countOptions, fitsYears, fromQuery, NO_FILTERS, toQuery, type Filters } from "../src/core/filters";
import { isOpen, todayInPakistan } from "../src/core/schema";
import { job, TODAY } from "./make";

const ids = (over: Partial<Filters>, jobs = JOBS): string[] => applyFilters(jobs, { ...NO_FILTERS, ...over }, TODAY).map((j) => j.id);
const JOBS = [
  job({ id: "lhr-johar", offices: [{ city: "Lahore", area: "Johar Town", basis: "job" }], tags: ["React"], skills: ["Node.js"], yearsMin: 3, pay: { min: 100_000, max: 150_000, currency: "PKR", period: "month" } }),
  job({ id: "khi", cities: ["Karachi"], skills: ["Node.js"], yearsMin: 0, yearsMax: 1, posted: "2026-09-01", confirmedOn: "board" }),
  job({ id: "remote-pk", cities: [], workMode: "remote", remoteFromPakistan: "yes", pay: { min: 3000, max: 3000, currency: "USD", period: "month" } }),
  job({ id: "remote-any", cities: [], workMode: "remote", remoteFromPakistan: "unclear", posted: null }),
];

describe("applyFilters", () => {
  it("combines choices inside one filter with OR and different filters with AND", () => {
    expect(ids({ cities: ["Lahore", "Karachi"] })).toEqual(["lhr-johar", "khi"]);
    expect(ids({ cities: ["Lahore", "Karachi"], skills: ["React"] })).toEqual(["lhr-johar"]);
  });
  it("needs every skill when 'all' is on", () => {
    expect(ids({ skills: ["React", "Node.js"] })).toEqual(["lhr-johar", "khi"]);
    expect(ids({ skills: ["React", "Node.js"], allSkills: true })).toEqual(["lhr-johar"]);
  });
  it("separates remote work that names Pakistan from remote work that does not", () => {
    expect(ids({ modes: ["remote-pk"] })).toEqual(["remote-pk"]);
    expect(ids({ modes: ["remote"] })).toEqual(["remote-pk", "remote-any"]);
  });
  it("finds an office area", () => expect(ids({ areas: ["Lahore/Johar Town"] })).toEqual(["lhr-johar"]));
  it("drops jobs whose top rupee pay is too low, up to the exact amount", () => {
    expect(ids({ minPay: 150_000 })).toEqual(["lhr-johar"]);
    expect(ids({ minPay: 150_001 })).toEqual([]);
  });
  it("hides undated jobs when a posting window is chosen", () => expect(ids({ days: 30 })).toEqual(["lhr-johar", "remote-pk"]));
  it("never shows a job after its closing date, whatever the filters", () => {
    expect(ids({}, [job({ id: "closed", closes: "2026-12-29" }), job({ id: "last-day", closes: TODAY })])).toEqual(["last-day"]);
  });
  it("can require confirmation on the company's own site", () => expect(ids({ companySiteOnly: true })).not.toContain("khi"));
});

describe("fitsYears", () => {
  it("rejects too little experience, allows a small overshoot, and keeps jobs that state nothing", () => {
    expect(fitsYears({ yearsMin: 3, yearsMax: 5 }, 2)).toBe(false);
    expect(fitsYears({ yearsMin: 3, yearsMax: 5 }, 7)).toBe(true);
    expect(fitsYears({ yearsMin: 0, yearsMax: 1 }, 8)).toBe(false);
    expect(fitsYears({ yearsMin: null, yearsMax: null }, 8)).toBe(true);
  });
});

describe("countOptions", () => {
  it("counts a filter's own options as if that filter were off, so a second choice shows what it would add", () => {
    const counts = countOptions(JOBS, { ...NO_FILTERS, cities: ["Lahore"], skills: ["Node.js"] }, "cities", TODAY);
    expect(Object.fromEntries(counts)).toEqual({ Lahore: 1, Karachi: 1 });
  });
});

describe("shareable links", () => {
  it("survive a round trip", () => {
    const f: Filters = { ...NO_FILTERS, q: "node dev", cities: ["Lahore"], areas: ["Lahore/DHA Phase 8"], skills: ["C#", "CI/CD"], allSkills: true, years: 0, minPay: 90_000, days: 30, sort: "pay" };
    expect(fromQuery(new URLSearchParams(toQuery(f).toString()))).toEqual(f);
  });
  it("ignore broken values instead of failing", () => {
    expect(fromQuery(new URLSearchParams("years=abc&pay=-5&sort=evil&city="))).toEqual(NO_FILTERS);
  });
});

describe("closing dates", () => {
  it("keep a job open on its last day and use the date in Pakistan, not UTC", () => {
    expect(isOpen({ closes: "2026-12-30" }, "2026-12-30")).toBe(true);
    expect(isOpen({ closes: "2026-12-30" }, "2026-12-31")).toBe(false);
    expect(todayInPakistan(new Date("2026-12-30T20:00:00Z"))).toBe("2026-12-31");
  });
  it("keeps the space someone just typed, or the next word would join the last one", () => {
    expect(fromQuery(toQuery({ ...NO_FILTERS, q: "senior " })).q).toBe("senior ");
    expect(toQuery({ ...NO_FILTERS, q: "   " }).has("q")).toBe(false);
  });
  it("does not let pay in dollars pass a rupee limit", () => {
    const usd = job({ id: "usd", pay: { min: 290, max: 290, currency: "USD", period: "month" } });
    expect(ids({ minPay: 100_000 }, [usd])).toEqual([]);
    expect(ids({ statesPay: true }, [usd])).toEqual(["usd"]);
  });
});
