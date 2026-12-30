import { defineConfig } from "@playwright/test";

/** Optional path to an already installed Chromium, when `npx playwright install` has not been run. */
const executablePath = process.env["CHROMIUM_PATH"];

/** Runs against the built site served by wrangler, the same way the real host runs it. Run `npm run build` first. */
export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  workers: 3,
  use: { baseURL: "http://127.0.0.1:8788", trace: "retain-on-failure", ...(executablePath ? { launchOptions: { executablePath } } : {}) },
  webServer: { command: "npx wrangler pages dev dist --port 8788 --ip 127.0.0.1", url: "http://127.0.0.1:8788/llms.txt", reuseExistingServer: true, timeout: 60_000 },
});
