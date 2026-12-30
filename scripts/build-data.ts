/**
 * Turns `data/jobs.source.json` into everything the site and AI agents read.
 * Fails loudly on a bad record: a broken job must stop the build, not reach a visitor.
 * Run by `npm run data`; `vite build` then copies `public/` into `dist/`.
 */
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { areaKey } from "../src/core/filters";
import { allSkills, datasetSchema, isOpen, todayInPakistan, type Job } from "../src/core/schema";
import { logosSchema } from "../src/core/logos";
import { agentGuide, jobMarkdown, openApi, siteUrl, slug } from "./agent-files";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pub = (path: string): string => join(root, "public", path);

const save = async (path: string, body: unknown): Promise<void> => {
  await mkdir(dirname(pub(path)), { recursive: true });
  await writeFile(pub(path), typeof body === "string" ? body : JSON.stringify(body));
};

const groupBy = (jobs: readonly Job[], keys: (job: Job) => string[]): [string, Job[]][] => {
  const groups = new Map<string, Job[]>();
  for (const job of jobs) for (const key of new Set(keys(job))) groups.set(key, [...(groups.get(key) ?? []), job]);
  return [...groups].toSorted((a, b) => b[1].length - a[1].length);
};

const main = async (): Promise<void> => {
  const parsed = datasetSchema.safeParse(JSON.parse(await readFile(join(root, "data/jobs.source.json"), "utf8")));
  if (!parsed.success) throw new Error(`data/jobs.source.json is invalid:\n${parsed.error.issues.slice(0, 10).map((i) => `${i.path.join(".")}: ${i.message}`).join("\n")}`);
  const { checkedOn } = parsed.data;
  // The one promise of this list. A job seen only on a job board may not exist, and most boards do not allow republishing.
  const unseen = parsed.data.jobs.filter((job) => job.confirmedOn !== "company").map((job) => job.id);
  if (unseen.length > 0) throw new Error(`These jobs were not seen on the company's own site: ${unseen.slice(0, 10).join(", ")}`);
  const jobs = parsed.data.jobs.filter((job) => isOpen(job, todayInPakistan(new Date())));
  if (new Set(jobs.map((j) => j.id)).size !== jobs.length) throw new Error("Two jobs share an id");

  await Promise.all(["data", "api", "jobs", "logos"].map((dir) => rm(pub(dir), { recursive: true, force: true })));
  // Logos are named in the site's own copy only: the public files for agents carry job facts, not other companies' artwork.
  const known = logosSchema.parse(JSON.parse(await readFile(join(root, "data/logos.json"), "utf8")));
  const hiring = new Set(jobs.map((j) => j.company));
  const logos = Object.fromEntries(Object.entries(known).filter(([company]) => hiring.has(company)));
  await mkdir(pub("logos"), { recursive: true });
  await Promise.all(Object.values(logos).map(({ file }) => cp(join(root, "data/logos", file), pub(`logos/${file}`))));
  await save("data/jobs.json", { checkedOn, jobs, logos });
  // The server functions import this, so the list is parsed when a worker starts and not during someone's request. See functions/_shared.ts.
  await mkdir(join(root, "src/generated"), { recursive: true });
  await writeFile(join(root, "src/generated/dataset.mjs"), `export const dataset = JSON.parse(${JSON.stringify(JSON.stringify({ checkedOn, jobs }))});\n`);
  await writeFile(join(root, "src/generated/dataset.d.mts"), 'import type { Dataset } from "../core/schema";\nexport declare const dataset: Dataset;\n');
  await save("api/jobs.json", { checkedOn, count: jobs.length, jobs });

  const groups = {
    city: groupBy(jobs, (j) => j.cities),
    area: groupBy(jobs, (j) => j.offices.map((o) => areaKey(o.city, o.area))),
    field: groupBy(jobs, (j) => [j.field]),
    skill: groupBy(jobs, allSkills),
    remote: groupBy(jobs, (j) => (j.workMode === "remote" && j.remoteFromPakistan === "yes" ? ["from-pakistan"] : [])),
  };
  const index = Object.fromEntries(Object.entries(groups).map(([kind, list]) => [kind, list.map(([name, found]) => ({ name, count: found.length, file: `/api/${kind}/${slug(name)}.json` }))]));
  await Promise.all(Object.entries(groups).flatMap(([kind, list]) => list.map(([name, found]) => save(`api/${kind}/${slug(name)}.json`, { checkedOn, [kind]: name, count: found.length, jobs: found }))));
  await save("api/index.json", { checkedOn, count: jobs.length, all: "/api/jobs.json", ...index });
  await Promise.all(jobs.map((job) => save(`jobs/${job.id}.md`, jobMarkdown(job, checkedOn))));

  await save("llms.txt", agentGuide(jobs.length, checkedOn, groups.city.map(([name, l]) => [name, l.length]), groups.field.map(([name, l]) => [name, l.length])));
  await save("openapi.json", openApi());
  await save("robots.txt", `# Search engines and AI agents are welcome.\nUser-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`);
  await save("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${["/", "/about", "/ai", ...jobs.map((j) => `/jobs/${j.id}`)].map((p) => `<url><loc>${siteUrl}${p}</loc><lastmod>${checkedOn}</lastmod></url>`).join("\n")}\n</urlset>\n`);
  process.stdout.write(`${jobs.length} open jobs, ${parsed.data.jobs.length - jobs.length} past their closing date\n`);
};

await main();
