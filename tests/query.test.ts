import { describe, expect, it } from "vitest";
import { NO_FILTERS } from "../src/core/filters";
import { createSearch } from "../src/core/search";
import { job, TODAY } from "./make";

const at = (city: string, area?: string) => ({ cities: [city], offices: area ? [{ city, area, basis: "job" as const }] : [] });
const pay = (max: number) => ({ min: null, max, currency: "PKR" as const, period: "month" as const });
const JOBS = [
  job({ id: "react-johar", title: "React Developer", company: "Alpha Labs", field: "Frontend", tags: ["React"], level: "Mid-level", yearsMin: 2, yearsMax: 4, pay: pay(150_000), ...at("Lahore", "Johar Town") }),
  job({ id: "react-khi", title: "Senior React Engineer", company: "Beta Soft", field: "Frontend", tags: ["React"], level: "Senior", yearsMin: 5, ...at("Karachi", "DHA") }),
  job({ id: "native", title: "React Native Developer", company: "Gamma Apps", field: "Mobile", tags: ["React Native"], skills: ["React"], ...at("Lahore", "Gulberg") }),
  job({ id: "mern", title: "MERN Stack Developer", company: "Delta Works", field: "Full-stack", skills: ["React", "Node.js", "MongoDB"], yearsMin: 3, workMode: "remote", remoteFromPakistan: "yes", ...at("Lahore") }),
  job({ id: "react-intern", title: "React Intern", company: "Alpha Labs", field: "Frontend", tags: ["React"], level: "Intern / Trainee", ...at("Lahore", "Johar Town") }),
  job({ id: "python", title: "Python Developer", company: "Epsilon", field: "Backend", tags: ["Python"], skills: ["Django"], pay: pay(90_000), ...at("Lahore", "Gulberg") }),
  job({ id: "django", title: "Django Backend Engineer", company: "Epsilon", field: "Backend", tags: ["Django"], pay: pay(200_000), ...at("Islamabad", "I-9") }),
  job({ id: "sales", title: "Sales Executive", company: "Zeta Digital", field: "Sales & Business Development", shift: "Night / US hours", ...at("Lahore", "DHA Phase 8") }),
  job({ id: "sales-day", title: "Sales Executive", company: "Zeta Digital", field: "Sales & Business Development", ...at("Lahore", "DHA Phase 8") }),
  job({ id: "graphic", title: "Graphic Designer", company: "Software Finder", field: "Design & Creative", ...at("Lahore", "Model Town") }),
  job({ id: "sqa", title: "SQA Engineer", company: "Tkxel", field: "QA / Testing", level: "Junior / Associate", yearsMin: 0, yearsMax: 1, ...at("Lahore", "DHA Phase 6") }),
  job({ id: "bd", title: "Business Development Manager", company: "Tkxel", field: "Sales & Business Development", ...at("Lahore") }),
  job({ id: "net", title: ".NET Developer", company: "Eta", field: "Backend", tags: [".NET", "C#"], yearsMin: 4, yearsMax: 6, ...at("Lahore") }),
];
const search = createSearch(JOBS);
const find = (q: string, over = {}) => search.find({ ...NO_FILTERS, q, ...over }, TODAY);
const ids = (q: string): string[] => find(q).jobs.map((j) => j.id);
const best = (q: string): string[] => { const f = find(q); return f.jobs.slice(0, f.best).map((j) => j.id); };
const read = (q: string): string[] => find(q).read.map((r) => r.label);

describe("reading a search", () => {
  it("ignores filler words around a place", () => { expect(best("react developer in johar town")).toEqual(["react-johar"]); expect(ids("jobs in karachi")).toEqual(["react-khi"]); });
  it("reads a city, and leaves other cities out", () => { expect(ids("react karachi")).toEqual(["react-khi"]); expect(ids("react khi")).toEqual(["react-khi"]); });
  it("treats DHA as all its phases, and a phase as itself", () => {
    expect(ids("dha lahore").toSorted()).toEqual(["sales", "sales-day", "sqa"]);
    expect(ids("dha phase 6")).toEqual(["sqa"]);
  });
  it("reads a sector written either way", () => { expect(ids("i-9")).toEqual(["django"]); expect(ids("i9 islamabad")).toEqual(["django"]); });
  it("reads experience, and puts jobs that do not state it after those that fit", () => {
    expect(best("react 3 years")).toEqual(["react-johar", "mern"]);
    expect(ids("react 3 years")).not.toContain("react-khi");
    expect(ids(".net 5+ yrs")).toEqual(["net"]);
  });
  it("reads pay in every way people write it", () => {
    for (const q of ["100k", "above 100k", "100,000", "1 lakh", "1 lac+", "salary 100000"]) expect(ids(`developer ${q}`).toSorted(), q).toEqual(["django", "react-johar"]);
    expect(ids("python or django 150k")).toEqual(["django"]);
  });
  it("reads remote work however it is said", () => { for (const q of ["remote react", "react work from home", "react wfh"]) expect(ids(q), q).toEqual(["mern"]); });
  it("reads fresher and intern as different things", () => { expect(ids("internship")).toEqual(["react-intern"]); expect(ids("fresher")).toContain("sqa"); expect(ids("fresher")).not.toContain("react-khi"); });
  it("reads how new a post must be", () => { expect(read("react last 7 days")).toEqual(["React", "Last 7 days"]); expect(read("react this week")).toEqual(["React", "Last 7 days"]); });
  it("reads a shift", () => expect(ids("sales executive night shift")).toEqual(["sales"]));
  it("leaves out what follows a minus or not", () => {
    expect(ids("react -intern")).not.toContain("react-intern");
    expect(ids("react not karachi")).not.toContain("react-khi");
    expect(ids("react -intern")).toContain("react-johar");
  });
  it("accepts either side of or", () => expect(ids("python or react johar town")).toEqual(expect.arrayContaining(["react-johar"])));
  it("takes a place name for the place, also when a company is called that", () => {
    const jobs = [job({ id: "in", ...at("Lahore", "Arfa Tower / Ferozepur Road") }), job({ id: "named", company: "Arfa Tower", ...at("Lahore", "Gulberg") })];
    expect(createSearch(jobs).run({ ...NO_FILTERS, q: "arfa tower" }, TODAY).map((j) => j.id)).toEqual(["in"]);
  });
  it("reads a company, even one whose name is made of ordinary words", () => { expect(ids("software finder")).toEqual(["graphic"]); expect(ids("tkxel").toSorted()).toEqual(["bd", "sqa"]); });
});

describe("best results first", () => {
  it("puts React jobs above React Native, which only mentions it", () => {
    expect(best("react")).not.toContain("native");
    expect(ids("react")).toContain("native");
  });
  it("counts a job whose daily work needs the skill as a best match, and a MERN job as a React job", () => {
    expect(best("react")).toContain("mern");
    expect(best("mongodb")).toEqual(["mern"]);
  });
  it("opens with tech work when only a place is named", () => expect(best("jobs in lahore").indexOf("sales")).toBeGreaterThan(best("jobs in lahore").indexOf("python")));
  it("prefers the exact title", () => expect(ids("react developer")[0]).toBe("react-johar"));
  it("always finds a job by its whole title", () => { for (const j of JOBS) expect(ids(j.title)[0] === j.id || JOBS.filter((x) => x.title === j.title).length > 1, j.title).toBe(true); });
  it("treats developer and engineer as the same kind of job", () => expect(best("react developer")).toContain("react-khi"));
  it("does not take business development for software development", () => expect(ids("developer")).not.toContain("bd"));
  it("finds testers by any of their names", () => { for (const q of ["qa", "testers", "sqa engineer", "software tester", "quality assurance"]) expect(ids(q)[0], q).toBe("sqa"); });
});

describe("mistakes and dead ends", () => {
  it("corrects typing mistakes and says so", () => {
    expect(ids("reat developr")[0]).toBe("react-johar");
    expect(find("reat developr").notes.join(" ")).toContain("react developer");
    expect(ids("react karchi")).toEqual(["react-khi"]);
  });
  it("finds a half-typed word, so results appear while typing", () => { expect(ids("rea")).toContain("react-johar"); expect(ids("graph")).toEqual(["graphic"]); });
  it("loosens one thing when nothing fits, and says which", () => {
    const f = find("graphic designer gulberg");
    expect(f.jobs.map((j) => j.id)).toEqual(["graphic"]);
    expect(f.notes.join(" ")).toContain("Gulberg");
    expect(f.places.area).toBeNull();
  });
  it("falls back to some of the skills when no job has them all", () => {
    const f = find("react python");
    expect(f.jobs.map((j) => j.id)).toEqual(expect.arrayContaining(["react-johar", "python"]));
    expect(f.notes.join(" ")).toContain("at least one");
  });
  it("never loosens away what the search is about, and says what is missing", () => { expect(find("cobol developer").notes.join(" ")).toContain("cobol"); expect(ids("cobol developer")).not.toContain("python"); expect(ids("asdfgh")).toEqual([]); });
});

describe("showing what was read", () => {
  it("names each part and can take it out of the text", () => {
    expect(read("senior react developer in lahore 100k")).toEqual(["Senior", "React", "Lahore", "PKR 100,000 or more"]);
    const place = find("react developer in lahore 3 years").read.find((r) => r.label === "Lahore");
    expect(place?.without).toBe("react developer 3 years");
  });
  it("tells the page which places were typed", () => expect(search.places("react in dha karachi remote")).toEqual({ cities: ["Karachi"], area: "DHA", remote: true, without: "react" }));
  it("sets a stray number aside instead of finding nothing", () => expect(ids("$1000 remote")).toEqual(["mern"]));
  it("works together with the filters on the page", () => expect(find("react", { cities: ["Karachi"] }).jobs.map((j) => j.id)).toEqual(["react-khi"]));
});
