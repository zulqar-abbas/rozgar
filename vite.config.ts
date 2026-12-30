import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { SITE_TITLE } from "./src/core/site.ts";

export default defineConfig({
  plugins: [react(), { name: "site-name", transformIndexHtml: (html) => html.replaceAll("%SITE_NAME%", SITE_TITLE) }],
  build: { target: "es2023", chunkSizeWarningLimit: 900 },
  test: { include: ["tests/**/*.test.ts"] },
});
