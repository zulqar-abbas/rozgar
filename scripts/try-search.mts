/** Prints the top results for the queries people really type. Run after a change to the search: `npx tsx scripts/try-search.mts [query]`. */
import { NO_FILTERS } from "../src/core/filters";
import { createSearch } from "../src/core/search";
import { dataset } from "../src/generated/dataset.mjs";
const QUERIES = process.argv.length > 2 ? [process.argv.slice(2).join(" ")] : ["react", "react developer", "react engineer", "react developer lahore", "react developer in johar town", "senior node js developer remote", "full stack developer 3 years", "python 100k", "frontend intern", "internship lahore", "fresher software engineer", "ai engineer", "machine learning karachi", "graphic designer gulberg", "ui ux designer", "java developer", "devops islamabad", "sqa", "qa automation engineer", "flutter", "wordpress karachi remote", "laravel php", "10pearls", "systems limited", "hr", "react -intern", "python or django", "reat developr", "jobs above 150k", "node.js typescript aws", "project manager", "sales executive night shift", "c# .net 5 years lahore", "data analyst", "junior web developer islamabad", "work from home", "dha lahore backend", "php developer without wordpress", "sr python dev khi 5+ yrs remote", "seo specialist 60k", "it jobs lahore", "content writer urgent", "c++", "go developer", "social media", "tech lead node 200k", "arbisoft", "female hr", "jobs", "video editor gulberg 80k", "unity game developer", "sap consultant karachi", "accountant fresh lahore", "react/node hybrid", "$1000 remote"];
const search = createSearch(dataset.jobs);
for (const q of QUERIES) {
  const { jobs: found, best, read, notes } = search.find({ ...NO_FILTERS, q }, dataset.checkedOn);
  console.log(`\n"${q}" ${best} best of ${found.length} [${read.map((r) => r.label).join(" | ")}] ${notes.join(" ")}`);
  for (const j of found.slice(0, 4)) console.log(`   ${j.title} | ${j.company} | ${j.offices[0]?.area ?? ""} ${j.cities.join("/")} | ${j.workMode} | ${j.yearsMin ?? "-"}-${j.yearsMax ?? ""} | ${j.pay ? `${j.pay.min}-${j.pay.max} ${j.pay.currency}` : ""}`.slice(0, 170));
}
