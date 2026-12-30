/**
 * Draws the picture LinkedIn, WhatsApp and others show beside a link (`public/share.png`) and the phone home-screen icon.
 * Run `npm run share-image` after changing the name in `src/core/site.ts`. Needs a Chromium: set CHROMIUM_PATH or install Playwright's.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "@playwright/test";
import { SITE_NAME } from "../src/core/site";

const font = readFileSync(createRequire(import.meta.url).resolve("@fontsource-variable/host-grotesk/files/host-grotesk-latin-wght-normal.woff2")).toString("base64");
const icon = readFileSync(new URL("../public/icon.svg", import.meta.url), "utf8");
const chip = (t: string, on = false): string => `<i${on ? ' class="on"' : ""}>${t}</i>`;
const html = `<style>@font-face{font-family:H;src:url(data:font/woff2;base64,${font});font-weight:300 800}*{box-sizing:border-box}body{margin:0;font-family:H;letter-spacing:-.03em;color:#0d0f0e}
#card{width:1200px;height:630px;padding:64px 72px;background:#fff;display:flex;flex-direction:column;justify-content:space-between}header{display:flex;align-items:center;gap:20px;font-size:38px;font-weight:660}header svg{width:62px;height:62px}
h1{font-size:104px;line-height:.98;letter-spacing:-.06em;font-weight:650;margin:0}h1 span{color:#5d6360}.s{display:flex;align-items:center;gap:12px;background:#f3f5f3;border-radius:34px;padding:22px 28px;font-size:34px;font-weight:560}i{font-style:normal;background:#fff;border-radius:99px;padding:13px 24px;font-size:29px;box-shadow:0 0 0 1.5px #e0e4e0}.on{background:#a4f069;box-shadow:none}
#icon{width:180px;height:180px;background:#a4f069}#icon svg{width:180px;height:180px;display:block}</style>
<div id="card"><header>${icon}<span></span></header><h1>Tech jobs in Pakistan,<br><span>matched to your CV</span></h1><div class="s">${chip("React", true)}${chip("Johar Town", true)}${chip("3 years", true)}${chip("PKR 100,000+", true)}<span style="color:#5d6360;margin-left:10px">Just type it</span></div></div><div id="icon">${icon}</div>`;
const browser = await chromium.launch(process.env["CHROMIUM_PATH"] ? { executablePath: process.env["CHROMIUM_PATH"] } : {});
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
await page.setContent(html);
await page.locator("header span").evaluate((el, name) => { el.textContent = name; }, SITE_NAME);
await page.evaluate(() => document.fonts.ready);
for (const [id, file] of [["#card", "share.png"], ["#icon", "apple-touch-icon.png"]] as const) writeFileSync(new URL(`../public/${file}`, import.meta.url), await page.locator(id).screenshot());
await browser.close();
