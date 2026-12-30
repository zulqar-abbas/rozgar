import { ArrowLeft } from "lucide-react";
import { SITE_ID } from "../core/site";

/** Explains how AI assistants can use the list. Addresses come from the current host, so they are right on any domain. */
export const AiPage = ({ count, onBack }: { count: number | null; onBack: () => void }) => {
  const host = window.location.origin;
  return (
    <main className="ai">
      <button type="button" className="save" onClick={onBack}><ArrowLeft size={18} />Back to the jobs</button>
      <h1>Use this list from Claude, ChatGPT or your own agent</h1>
      <p>{count === null ? "The jobs" : `All ${count.toLocaleString("en-US")} jobs`} are free to read by people and software. No key, no account.</p>
      <h2>Claude</h2>
      <ol>
        <li>In Claude, open the connector settings and add a custom connector.</li>
        <li>Paste this address: <code>{host}/mcp</code></li>
        <li>Ask, for example, “Find remote Node.js jobs I can do from Pakistan with 4 years of experience”.</li>
      </ol>
      <h2>ChatGPT</h2>
      <ul>
        <li>If your plan allows custom connectors, add <code>{host}/mcp</code>.</li>
        <li>For a custom GPT, import <code>{host}/openapi.json</code> as an action.</li>
        <li>Or paste this in any chat that can browse: <q>Read {host}/llms.txt and find me jobs in Lahore that use React</q></li>
      </ul>
      <h2>Claude Code</h2>
      <pre><code>{`claude mcp add --transport http ${SITE_ID} ${host}/mcp`}</code></pre>
      <h2>Your own code</h2>
      <pre><code>{`${host}/api/search?q=backend&city=Lahore&mode=remote-pk&years=3`}</code></pre>
      <dl>
        <div><dt><a href="/llms.txt">/llms.txt</a></dt><dd>Guide for AI agents</dd></div>
        <div><dt><a href="/api/index.json">/api/index.json</a></dt><dd>Every city, area, skill and kind of work, with counts and files</dd></div>
        <div><dt><a href="/api/jobs.json">/api/jobs.json</a></dt><dd>The whole list</dd></div>
        <div><dt><a href="/openapi.json">/openapi.json</a></dt><dd>Description of the search address</dd></div>
      </dl>
    </main>
  );
};
