/** Refuses to call a build ready while something would look broken in public. `npm run release` runs it before and after the build. */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { datasetSchema } from "../src/core/schema";

const problems: string[] = [];
const url = process.env["SITE_URL"] ?? "";
if (!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/.test(url)) problems.push("SITE_URL must be your public address, for example SITE_URL=https://example.com");
if (process.argv[2] === "after" && problems.length === 0) {
  const read = (f: string): string => (existsSync(`dist/${f}`) ? readFileSync(`dist/${f}`, "utf8") : (problems.push(`dist/${f} is missing`), ""));
  for (const f of ["index.html", "404.html", "llms.txt", "openapi.json", "sitemap.xml", "robots.txt"]) if (/localhost|127\.0\.0\.1/.test(read(f))) problems.push(`dist/${f} still points at this computer`);
  if (!read("index.html").includes(`content="${url}/share.png"`) || !existsSync("dist/share.png")) problems.push("The link preview picture is missing. Run npm run share-image");
  const { jobs, checkedOn } = datasetSchema.parse(JSON.parse(read("data/jobs.json")));
  const files = readdirSync("dist", { recursive: true }).length;
  if (files > 20_000) problems.push(`${files} files, and the free plan allows 20,000`);
  const age = Math.round((Date.now() - Date.parse(checkedOn)) / 86_400_000);
  if (age > 14) problems.push(`The list was checked ${age} days ago. Refresh it first`);
  console.log(`${jobs.length} jobs. ${files} files. Checked ${checkedOn}.`);
}
if (problems.length > 0) { console.error(`Not ready:\n- ${problems.join("\n- ")}`); process.exit(1); }
if (process.argv[2] === "after") console.log(`Ready to publish to ${url}`);
