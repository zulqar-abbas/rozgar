import type { Job } from "../src/core/schema";

/** A valid synthetic job; pass only what the test is about. */
export const job = (over: Partial<Job> & { id: string }): Job => ({
  title: "Software Engineer", company: "Example Co", cities: ["Lahore"], offices: [], cityBasis: "Stated on the job", workMode: "onsite",
  remoteFromPakistan: "no", level: "Not stated", yearsMin: null, yearsMax: null, field: "Software Engineering", tags: [], skills: [], pay: null,
  education: null, shift: null, viaRecruiter: false, unpaid: false, posted: "2026-12-20", closes: null, trust: "good", confirmedOn: "company",
  source: "Company site", url: "https://example.com/jobs/1", boardUrl: null, website: null, foreignHq: null, ...over,
});
export const TODAY = "2026-12-30";
