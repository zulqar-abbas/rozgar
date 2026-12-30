import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { expect, test } from "@playwright/test";

interface Found { total: number; jobs: { id: string; title: string; score?: number; skills_missing?: string[] }[]; skills_not_recognised?: string[] }

const connect = async (baseURL: string): Promise<Client> => {
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL("/mcp", baseURL)));
  return client;
};
const call = async (client: Client, name: string, args: Record<string, unknown>): Promise<Found> => (await client.callTool({ name, arguments: args })).structuredContent as unknown as Found;

// Catches: an AI agent and a person getting different answers to the same question.
test("MCP, the HTTP address and the site agree", async ({ page, request, baseURL }) => {
  const client = await connect(baseURL ?? "");
  const mcp = await call(client, "search_jobs", { query: "backend", cities: ["lahore"], skills: ["node.js"], limit: 5 });
  const http = (await (await request.get("/api/search?q=backend&city=Lahore&skill=Node.js&limit=5")).json()) as { data: Found };
  await page.goto("/?q=backend&city=Lahore&skill=Node.js");
  await expect(page.locator('.top [role="status"]')).toContainText(`${mcp.total} `);
  expect(mcp.total).toBeGreaterThan(0);
  expect(http.data.total).toBe(mcp.total);
  expect(http.data.jobs.map((j) => j.id)).toEqual(mcp.jobs.map((j) => j.id));
  expect(await page.locator(".list .title").first().innerText()).toBe(mcp.jobs[0]?.title);
  await client.close();
});

// Catches: match_jobs ignoring spelling, hiding unknown skills, or returning unranked jobs.
test("an agent can match a person and read one job", async ({ baseURL }) => {
  const client = await connect(baseURL ?? "");
  const found = await call(client, "match_jobs", { skills: ["nodejs", "node.js", "reactjs", "postgres", "cobol"], fields: ["fullstack"], years: 5, city: "lahore", limit: 10 });
  expect(found.skills_not_recognised).toEqual(["cobol"]);
  expect(found.jobs.some((j) => j.skills_missing?.includes("Node.js"))).toBe(false);
  const spelled = await call(client, "search_jobs", { skills: ["nodejs"], fields: ["back end"], cities: ["lahore"] });
  const exact = await call(client, "search_jobs", { skills: ["Node.js"], fields: ["Backend"], cities: ["Lahore"] });
  expect([spelled.total, exact.total > 0]).toEqual([exact.total, true]);
  const scores = found.jobs.map((j) => j.score ?? 0);
  expect(scores).toEqual(scores.toSorted((a, b) => b - a));
  const one = await client.callTool({ name: "get_job", arguments: { id: found.jobs[0]?.id } });
  expect(JSON.stringify(one.structuredContent)).toContain(found.jobs[0]?.id);
  expect((await client.callTool({ name: "get_job", arguments: { id: "no-such-job" } })).isError).toBe(true);
  await client.close();
});

// Catches: a page that is empty for crawlers and agents that do not run scripts, or unescaped job text.
test("job pages carry the facts without scripts", async ({ request }) => {
  const { jobs } = (await (await request.get("/api/jobs.json")).json()) as { jobs: { id: string; company: string; url: string }[] };
  const job = jobs.find((j) => j.company.includes("&")) ?? jobs[0];
  const html = await (await request.get(`/jobs/${job?.id}/`)).text();
  expect(html).toContain((job?.company ?? "").replace(/&/g, "&#38;"));
  const md = await request.get(`/jobs/${job?.id}.md`);
  expect(await md.text()).toContain(job?.url ?? "missing");
});

// Catches: one request making the free service do the work of hundreds, or an oversized body being read.
test("the AI address refuses oversized and bundled requests, and keeps working", async ({ request }) => {
  const headers = { "content-type": "application/json", accept: "application/json, text/event-stream" };
  const search = (id: number) => ({ jsonrpc: "2.0", id, method: "tools/call", params: { name: "search_jobs", arguments: { query: "react lahore", limit: 1 } } });
  const send = async (data: unknown): Promise<number> => (await request.post("/mcp", { headers, data: JSON.stringify(data) })).status();
  expect(await send(Array.from({ length: 50 }, (_, i) => search(i + 1)))).toBe(400);
  expect(await send({ ...search(1), pad: "x".repeat(100_000) })).toBe(413);
  expect((await request.post("/mcp", { headers, data: "{nope" })).status()).toBe(400);
  expect(await send(search(1))).toBe(200);
});

// Catches: links shared on LinkedIn without a picture, and dead addresses that search engines keep because they answer "OK".
test("shared links have a preview and wrong addresses are not found", async ({ request }) => {
  const html = await (await request.get("/")).text();
  expect(html).toContain("<title>Rozgar: tech jobs in Pakistan</title>");
  const picture = /property="og:image" content="([^"]+)"/.exec(html)?.[1] ?? "";
  expect(picture).toMatch(/^https?:\/\/.+\/share\.png$/);
  const image = await request.get(new URL(picture).pathname);
  expect([image.status(), image.headers()["content-type"]]).toEqual([200, "image/png"]);
  for (const path of ["/no-such-page", "/jobs/no-such-job", "/api/no-such.json"]) expect((await request.get(path)).status(), path).toBe(404);
  expect((await request.get("/ai")).status()).toBe(200);
});
