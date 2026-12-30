import { describe, expect, it } from "vitest";
import { NO_FILTERS } from "../src/core/filters";
import { createSearch } from "../src/core/search";
import { job, TODAY } from "./make";

const search = createSearch([
  job({ id: "fs", title: "Senior Full-Stack Developer", tags: ["Node.js", "React"], posted: "2026-12-01" }),
  job({ id: "net", title: ".NET Developer", tags: [".NET", "C#"], posted: "2026-12-28" }),
  job({ id: "java", title: "Java Developer", tags: ["Java"], trust: "strong", posted: "2026-10-01", pay: { min: null, max: 300_000, currency: "PKR", period: "month" } }),
  job({ id: "js", title: "Frontend Engineer", tags: ["JavaScript"], cities: ["Karachi"], offices: [{ city: "Karachi", area: "Clifton", basis: "job" }] }),
]);
const find = (q: string, over = {}): string[] => search.run({ ...NO_FILTERS, q, ...over }, TODAY).map((j) => j.id);

describe("search", () => {
  it("treats spelling variants as the same thing", () => {
    expect(find("fullstack")).toEqual(["fs"]);
    expect(find("full stack nodejs")).toEqual(["fs"]);
    expect(find("front end")).toEqual(["js"]);
  });
  it("understands short forms people type", () => expect(find("sr dev")).toEqual(["fs"]));
  it("finds .NET and C# although they are mostly punctuation", () => {
    expect(find(".net")).toEqual(["net"]);
    expect(find("c#")).toEqual(["net"]);
  });
  it("searches places, including the neighbourhood", () => expect(find("clifton")).toEqual(["js"]));
  it("survives words that are also JavaScript object properties", () => {
    for (const word of ["constructor", "__proto__", "toString", "senior constructor"]) expect(find(word)).toEqual([]);
  });
  it("forgives a typo", () => expect(find("devloper java")).toContain("java"));
  it("needs every word to match", () => expect(find("java clifton")).toEqual([]));
  it("puts a recent post that states pay above a bare title", () => {
    const list = createSearch([job({ id: "bare", trust: "strong", posted: null }), job({ id: "full", trust: "fair", posted: TODAY, yearsMin: 2, pay: { min: 100_000, max: null, currency: "PKR", period: "month" } })]);
    expect(list.run(NO_FILTERS, TODAY).map((j) => j.id)).toEqual(["full", "bare"]);
  });
  it("opens with tech work, then the most trusted jobs, when nothing is typed", () => {
    const mixed = createSearch([job({ id: "sales", field: "Sales & Business Development", trust: "strong" }), job({ id: "dev", trust: "fair" }), job({ id: "dev-strong", trust: "strong" })]);
    expect(mixed.run(NO_FILTERS, TODAY).map((j) => j.id)).toEqual(["dev-strong", "dev", "sales"]);
  });
  it("sorts by date and by pay when asked", () => {
    expect(find("", { sort: "newest" })[0]).toBe("net");
    expect(find("", { sort: "pay" })[0]).toBe("java");
  });
});
