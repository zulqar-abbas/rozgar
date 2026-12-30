import { dateText, payText, placeText, yearsText } from "../src/core/format";
import { allSkills, type Job } from "../src/core/schema";

import { REPO, SITE_TITLE } from "../src/core/site";

/** Public address of the site, used in sitemap, llms.txt and OpenAPI. Set SITE_URL when building for real. */
export const siteUrl = (process.env["SITE_URL"] ?? "http://localhost:8788").replace(/\/$/, "");

/** File-name form of a filter value. "C#", "C++" and ".NET" get their own names so they cannot collide. */
export const slug = (name: string): string =>
  name.toLowerCase().replace(/c\+\+/g, "cpp").replace(/c#/g, "csharp").replace(/^\.net$/, "dotnet").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const MODE = { onsite: "On-site", hybrid: "Hybrid", remote: "Remote", unknown: "Not stated" } as const;
const REMOTE = { yes: "Yes", possible: "Possibly: remote is one option", unclear: "Not stated: ask the company", no: "" } as const;
/** Titles and names come from other people's websites, so characters that mean something in Markdown are escaped. */
const plain = (text: string): string => text.replace(/[\r\n]+/g, " ").replace(/([\\`*_[\]<>#|])/g, "\\$1");

/** The facts of one job as label/value pairs, leaving out what the post does not state. Shared by the .md files and the static pages. */
export const jobFacts = (job: Job): [string, string][] => {
  const facts: [string, string | null][] = [
    ["Company", job.company], ["Place", placeText(job)], ["Work mode", MODE[job.workMode]],
    ["Remote from Pakistan", REMOTE[job.remoteFromPakistan] || null], ["Experience", yearsText(job)], ["Level", job.level === "Not stated" ? null : job.level],
    ["Kind of work", job.field], ["Pay", job.pay ? payText(job.pay) : null], ["Skills mentioned", allSkills(job).join(", ") || null],
    ["Education", job.education], ["Hours", job.shift], ["Posted", job.posted ? dateText(job.posted) : null], ["Closes", job.closes ? dateText(job.closes) : null],
    ["Confirmed on", job.confirmedOn === "company" ? "The company's own site" : `${job.source}, a job board`],
  ];
  return facts.filter((f): f is [string, string] => f[1] !== null);
};

/** One job as Markdown, the cheapest form for an AI agent to read. */
export const jobMarkdown = (job: Job, checkedOn: string): string =>
  `# ${plain(job.title)}\n\n${jobFacts(job).map(([k, v]) => `- ${k}: ${plain(v)}`).join("\n")}\n- Apply: <${job.url}>\n\nLast checked ${dateText(checkedOn)}. Open the original post before applying; it may have closed since.\n`;

/** llms.txt: tells an AI agent what is here and the cheapest way to get it. */
export const agentGuide = (count: number, checkedOn: string, cities: [string, number][], fields: [string, number][]): string => `# ${SITE_TITLE}

> ${count} job openings at technology companies in Pakistan, each checked on ${dateText(checkedOn)} on the company's own site. Free to read. No key or account needed.

## Best way to search
- MCP server: ${siteUrl}/mcp (Streamable HTTP, no sign-in). Tools: search_jobs, get_job, match_jobs, list_filters
- HTTP: ${siteUrl}/api/search?q=node&city=Lahore&mode=remote-pk&years=3&limit=20
- OpenAPI description: ${siteUrl}/openapi.json

## Files
- [Index of every filter value, with counts](${siteUrl}/api/index.json)
- [All jobs](${siteUrl}/api/jobs.json): large, prefer a smaller file below
- By city: ${siteUrl}/api/city/lahore.json
- By neighbourhood: ${siteUrl}/api/area/lahore-johar-town.json
- By skill: ${siteUrl}/api/skill/node-js.json
- By kind of work: ${siteUrl}/api/field/backend.json
- Remote jobs open to Pakistan: ${siteUrl}/api/remote/from-pakistan.json
- One job as Markdown: ${siteUrl}/jobs/{id}.md

## Reading the data
- "trust": strong and good were seen on the company's own site; fair was seen only on a job board
- "skills" are mentioned in the post, not always required. "tags" are in the title
- "offices[].basis": "job" is written on the post; "company" comes from the registered address and may be out of date
- "remoteFromPakistan": "yes" means the post itself names Pakistan or a Pakistani city
- null or "Not stated" means the post does not say. Do not guess it
- These files are written when the list is refreshed. Skip any job whose "closes" date has passed; /mcp and /api/search already do
- To report a wrong job or ask for a removal: ${REPO}/issues
- Always give people the "url" and tell them to confirm the job is still open

## Cities
${cities.map(([n, c]) => `- ${n}: ${c}`).join("\n")}

## Kinds of work
${fields.map(([n, c]) => `- ${n}: ${c}`).join("\n")}
`;

const query = (name: string, description: string, schema: Record<string, unknown>): Record<string, unknown> => ({ name, in: "query", required: false, description, schema });
const many = { type: "array", items: { type: "string" } };

/** OpenAPI file, for custom GPT actions and other tools that import one. Must stay in step with `functions/api/search.ts`. */
export const openApi = (): Record<string, unknown> => ({
  openapi: "3.1.0",
  info: { title: SITE_TITLE, version: "1.0.0", description: "Search checked job openings at technology companies in Pakistan. Read only, no key needed." },
  servers: [{ url: siteUrl }],
  paths: {
    "/api/search": { get: {
      operationId: "searchJobs", summary: "Search jobs by text and filters",
      parameters: [
        query("q", "Plain words, best matches first. Understands skills, places, experience, pay, 'or' and 'not', for example 'react developer lahore 3 years 100k'", { type: "string" }),
        query("city", "Lahore, Karachi, Islamabad, Rawalpindi. Repeat for several", many),
        query("area", "Office neighbourhood as 'City/Area', for example 'Lahore/Johar Town'", many),
        query("mode", "How the work is done", { type: "array", items: { type: "string", enum: ["remote-pk", "remote", "hybrid", "onsite"] } }),
        query("field", "Kind of work, for example 'Backend'. Values are in /api/index.json", many),
        query("skill", "Skill, for example 'Node.js'. Values are in /api/index.json", many),
        query("skills", "Use 'all' to require every skill", { type: "string", enum: ["all"] }),
        query("years", "The person's years of experience", { type: "integer", minimum: 0 }),
        query("pay", "Lowest pay in PKR a month. Leaves out jobs that state no pay", { type: "integer", minimum: 0 }),
        query("days", "Posted within this many days", { type: "integer", minimum: 1 }),
        query("confirmed", "Use 'company' for jobs seen on the company's own site", { type: "string", enum: ["company"] }),
        query("sort", "Order of results", { type: "string", enum: ["best", "newest", "pay"] }),
        query("limit", "Results to return, at most 50", { type: "integer", minimum: 1, maximum: 50, default: 20 }),
        query("offset", "Results to skip", { type: "integer", minimum: 0, default: 0 }),
      ],
      responses: { "200": { description: "Matching jobs", content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, data: { type: "object", properties: { total: { type: "integer" }, checkedOn: { type: "string" }, jobs: { type: "array", items: { type: "object" } } } }, error: { type: ["string", "null"] } } } } } } },
    } },
  },
});
