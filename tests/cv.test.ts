import { describe, expect, it } from "vitest";
import { readCv } from "../src/core/cv";
import { rankJobs, scoreJob } from "../src/core/match";
import { job, TODAY } from "./make";

const CV = `Sample Person
Senior Full Stack Engineer
House 1, Johar Town, Lahore | sample@example.com

Experience
Tech Lead, Example Labs, Karachi
Mar 2021 - Present
Built services with Node.js, TypeScript, Next.js and PostgreSQL on AWS.
Software Engineer, Example Soft
Jan 2018 – Dec 2021
React, Redis, Docker

Education
BS Computer Science, Example University
2013 - 2017`;

describe("readCv", () => {
  const p = readCv(CV, TODAY);
  it("finds skills, including ones written with punctuation", () => {
    expect(p.skills).toEqual(expect.arrayContaining(["Node.js", "TypeScript", "Next.js", "PostgreSQL", "AWS", "React", "Redis", "Docker"]));
    expect(p.skills).not.toContain("Java");
  });
  it("takes the city and area from the contact lines, not from an employer", () => expect(p).toMatchObject({ city: "Lahore", area: "Johar Town" }));
  it("adds up job dates once when they overlap and leaves study years out", () => expect(p.years).toBe(9));
  it("prefers the years the person states", () => expect(readCv("Developer with 6+ years of professional experience\n2010 - Present Example", TODAY).years).toBe(6));
  it("counts a job that sits right above the Education heading", () => expect(readCv("Experience\nDeveloper, Example Labs\nJan 2018 - Present\nEducation\nBS Computer Science\nExample University\n2013 - 2017", "2026-12-30").years).toBe(9));
  it("does not take MS SQL or a Scrum Master title for a degree", () => {
    expect(readCv("Developer\nJan 2018 - Present\nBuilt reports in MS SQL Server", "2026-12-30").years).toBe(9);
    expect(readCv("Scrum Master, Example Labs\nJan 2018 - Present", "2026-12-30").years).toBe(9);
  });
  it("reads 'to date' as still working there", () => expect(readCv("Developer\nJan 2018 to date", "2026-12-30").years).toBe(9));
  it("does not count degree years several lines below the Education heading", () => expect(readCv("Experience\nDeveloper\n2024 - Present\n\nEducation\nBS Computer Science\nFAST-NUCES\nIslamabad\n2014 - 2018", "2026-12-30").years).toBe(3));
  it("counts teaching at a university listed under Experience", () => expect(readCv("Work Experience\nLecturer, Example University\nJan 2020 - Dec 2022", "2026-12-30").years).toBe(3));
  it("reads a file full of blank space quickly", () => {
    const start = performance.now();
    readCv(`Developer 5${" ".repeat(59_000)}end`, "2026-12-30");
    expect(performance.now() - start).toBeLessThan(500);
  });
  it("recognises the kind of work", () => expect(p.fields[0]).toBe("Full-stack"));
  it("returns nothing for text that is not a CV", () => expect(readCv("hello", TODAY)).toEqual({ skills: [], fields: [], years: null, city: null, area: null }));
});

describe("matching", () => {
  const me = { skills: ["Node.js", "React", "PostgreSQL"], fields: ["Full-stack"], years: 8, city: "Lahore", area: "Johar Town" };
  const near = job({ id: "near", field: "Full-stack", tags: ["Node.js"], skills: ["React", "PostgreSQL"], yearsMin: 5, offices: [{ city: "Lahore", area: "Johar Town", basis: "company" }] });

  it("explains itself: what matches, what is missing, and why the place fits", () => {
    const m = scoreJob({ ...near, skills: ["React", "Go"] }, me);
    expect(m.have).toEqual(["Node.js", "React"]);
    expect(m.missing).toEqual(["Go"]);
    expect(m.reasons).toContain("Office in Johar Town, your area");
  });
  it("ranks the visitor's own area above the same job elsewhere in the city, and that above another city", () => {
    const far = { ...near, id: "far", offices: [{ city: "Lahore", area: "DHA Phase 8", basis: "company" as const }] };
    const khi = { ...near, id: "khi", cities: ["Karachi"], offices: [] };
    expect(rankJobs([khi, far, near], me).map((m) => m.job.id)).toEqual(["near", "far", "khi"]);
  });
  it("does not rank remote work below local work", () => {
    const remote = { ...near, id: "remote", cities: [], offices: [], workMode: "remote" as const, remoteFromPakistan: "yes" as const };
    expect(scoreJob(remote, me).score).toBe(scoreJob(near, me).score);
  });
  it("leaves out jobs that share only the city", () => {
    expect(rankJobs([job({ id: "sales", field: "Sales & Business Development", skills: ["Cold Calling"], yearsMin: 8 })], me)).toEqual([]);
  });
  it("does not give a full score for one matching skill in a very short list", () => {
    const thin = { ...near, id: "thin", tags: [], skills: ["React"] };
    expect(scoreJob(thin, me).score).toBeLessThan(scoreJob(near, me).score);
  });
  it("still finds jobs in the same kind of work when a CV names no skill we know", () => {
    const odd = { skills: [], fields: ["Full-stack"], years: 5, city: "Multan", area: null };
    expect(rankJobs([job({ id: "same", field: "Full-stack", yearsMin: 12 }), job({ id: "other", field: "Backend" })], odd).map((m) => m.job.id)).toEqual(["same"]);
  });
});
