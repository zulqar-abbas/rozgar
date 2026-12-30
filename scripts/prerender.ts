/**
 * Writes one small static page per job into `dist/jobs/{id}/`, plus `/ai`.
 * Search engines, link previews and agents that do not run scripts get the facts; the app then takes over the page.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { placeText } from "../src/core/format";
import { datasetSchema } from "../src/core/schema";
import { SITE_NAME, SITE_TITLE } from "../src/core/site";
import { jobFacts, siteUrl } from "./agent-files";

const dist = join(dirname(fileURLToPath(import.meta.url)), "../dist");
/** Job text comes from other websites, so it is escaped before it joins HTML. */
const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const shell = await readFile(join(dist, "index.html"), "utf8");
const page = (title: string, description: string, path: string, body: string, extra = ""): string =>
  shell
    .replace(/<title>.*?<\/title>/, () => `<title>${esc(title)}</title>`)
    .replace(/<meta name="description"[^>]*>/, () => `<meta name="description" content="${esc(description)}" />`)
    .replace("<!--head-->", () => `<link rel="canonical" href="${siteUrl}${path}" /><meta property="og:type" content="website" /><meta property="og:site_name" content="${esc(SITE_NAME)}" /><meta property="og:url" content="${siteUrl}${path}" /><meta property="og:title" content="${esc(title)}" /><meta property="og:description" content="${esc(description)}" /><meta property="og:image" content="${siteUrl}/share.png" /><meta property="og:image:width" content="1200" /><meta property="og:image:height" content="630" /><meta name="twitter:card" content="summary_large_image" />${extra}`)
    .replace("<!--app-->", () => body);
const save = async (path: string, html: string): Promise<void> => {
  await mkdir(join(dist, path), { recursive: true });
  await writeFile(join(dist, path, "index.html"), html);
};

const { jobs } = datasetSchema.parse(JSON.parse(await readFile(join(dist, "data/jobs.json"), "utf8")));
for (const job of jobs) {
  const title = `${job.title} at ${job.company}`;
  const facts = jobFacts(job).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("");
  const body = `<main class="ai"><h1>${esc(title)}</h1><dl>${facts}</dl><p><a href="${esc(job.url)}" rel="noopener noreferrer">Open the original post</a></p><p><a href="/">All jobs</a></p></main>`;
  await save(`jobs/${job.id}`, page(title, `${title}. ${placeText(job)}.`, `/jobs/${job.id}`, body, `<link rel="alternate" type="text/markdown" href="/jobs/${job.id}.md" />`));
}
await save("about", page(`Why this exists: ${SITE_NAME}`, "Software house jobs are spread over many websites, and none let me search by my own area. So this is one list, from the companies' own career pages.", "/about", ""));
await save("ai", page(`Use ${SITE_NAME} from Claude or ChatGPT`, "MCP server, OpenAPI and plain files for AI agents.", "/ai", ""));
// Wrong and closed addresses get the same app, which explains itself, but with a real "not found" answer so search engines drop them.
await writeFile(join(dist, "404.html"), page(`Not found: ${SITE_NAME}`, "This page is gone.", "/", `<main class="ai"><h1>This page is gone</h1><p>The job may have closed. <a href="/">See the jobs that are open</a></p></main>`, `<meta name="robots" content="noindex" />`));
await writeFile(join(dist, "index.html"), page(SITE_TITLE, `Search ${jobs.length.toLocaleString("en-US")} checked job openings at technology companies in Lahore, Karachi, Islamabad and remote. Filter by skill, area, experience and pay, or match jobs to your CV privately.`, "/", `<main class="ai"><h1>${jobs.length} checked tech jobs in Pakistan</h1><p>This page needs JavaScript to search. The whole list is also at <a href="/api/jobs.json">/api/jobs.json</a> and AI agents can start at <a href="/llms.txt">/llms.txt</a>.</p></main>`));
process.stdout.write(`${jobs.length} job pages written\n`);
