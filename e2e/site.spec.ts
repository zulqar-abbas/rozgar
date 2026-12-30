import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { cvDocx, cvPdf, CV_LINES, MARKER } from "./cv-files";

const rows = (page: Page) => page.locator(".list .job");
const total = async (page: Page): Promise<number> => Number((await page.locator('.top [role="status"]').innerText()).replace(/,/g, "").split(" ")[0]);
const ready = async (page: Page, path = "/"): Promise<void> => { await page.goto(path); await expect(rows(page).first()).toBeVisible(); };
const pasteCv = async (page: Page, text: string): Promise<void> => {
  await page.getByRole("button", { name: "Match my CV" }).click();
  await page.getByLabel("Or paste the text").fill(text);
  await page.getByRole("button", { name: "Find my matches" }).click();
};

// Catches: a filter that shows one count but lists another, or a search lost on reload.
test("filters narrow the list to the count they promise and survive a reload", async ({ page }) => {
  await ready(page);
  const all = await total(page);
  await page.getByLabel("Search jobs").fill("developer");
  await expect.poll(async () => total(page)).toBeLessThan(all);
  await page.getByRole("button", { name: "Kind of work" }).click();
  const option = page.locator(".drop label", { hasText: "Full-stack" });
  const promised = Number((await option.locator("data").innerText()).replace(/,/g, ""));
  await option.click();
  await expect.poll(async () => total(page)).toBe(promised);
  await page.reload();
  await expect(rows(page).first()).toBeVisible();
  expect(await total(page)).toBe(promised);
  await expect(page.getByLabel("Search jobs")).toHaveValue("developer");
});

// Catches: the address bar trimming the space someone just typed, so "node developer" becomes "nodedeveloper".
test("a search of several words can be typed key by key", async ({ page }) => {
  await ready(page);
  await page.getByLabel("Search jobs").pressSequentially("senior node developer");
  await expect(page.getByLabel("Search jobs")).toHaveValue("senior node developer");
  await expect(rows(page).first()).toBeVisible();
});

// Catches: details of the wrong job, or the main button pointing at another post.
test("a job opens in place and its button goes to that job's original post", async ({ page, request }) => {
  await ready(page, "/?city=Lahore");
  const row = rows(page).nth(2);
  const id = await row.getAttribute("data-id");
  await row.locator(".row").click();
  await expect(page.locator(".job.open")).toHaveAttribute("data-id", id ?? "");
  expect(page.url()).toContain(`/jobs/${id}`);
  const { jobs } = (await (await request.get("/data/jobs.json")).json()) as { jobs: { id: string; url: string }[] };
  await expect(page.getByRole("link", { name: /^Apply on/ })).toHaveAttribute("href", jobs.find((j) => j.id === id)?.url ?? "missing");
  await page.goBack();
  await expect(page.locator(".job.open")).toHaveCount(0);
  expect(page.url()).toContain("city=Lahore");
});

// Catches: Back reopening a job that was just closed, and the clicked row jumping away when the job above it closes.
test("closing a job is final, and moving between jobs keeps the row in place", async ({ page }) => {
  await ready(page, "/?city=Karachi");
  await ready(page, "/?city=Lahore");
  await rows(page).nth(1).locator(".row").click();
  await expect(page.locator(".job.open")).toHaveCount(1);
  const next = rows(page).nth(4).locator(".row");
  await next.scrollIntoViewIfNeeded();
  const before = (await next.boundingBox())?.y ?? 0;
  await next.click();
  await expect(rows(page).nth(4)).toHaveClass(/open/);
  expect(Math.abs(((await next.boundingBox())?.y ?? 0) - before)).toBeLessThan(25);
  await next.click();
  await expect(page.locator(".job.open")).toHaveCount(0);
  await page.goBack();
  await expect(rows(page).first()).toBeVisible();
  expect(page.url()).toContain("city=Karachi");
  await expect(page.locator(".job.open")).toHaveCount(0);
});

// Catches: a shared job link that opens an empty or closed list.
test("a shared job link opens that job, and a dead one says so", async ({ page, request }) => {
  const { jobs } = (await (await request.get("/data/jobs.json")).json()) as { jobs: { id: string; title: string }[] };
  const last = jobs.at(-1);
  await ready(page, `/jobs/${last?.id}`);
  await expect(page.locator(".job.open .title")).toHaveText(last?.title ?? "missing");
  await ready(page, "/jobs/not-a-real-job");
  await expect(page.locator(".notice")).toContainText("closed or was removed");
});

// Catches: CV text leaking in any request or in storage, and PDF reading breaking.
test("a PDF CV ranks jobs and nothing from it is sent anywhere", async ({ page }) => {
  const sent: string[] = [];
  page.on("request", (r) => sent.push(`${r.method()} ${r.url()} ${r.postData() ?? ""}`));
  await ready(page);
  await page.getByRole("button", { name: "Match my CV" }).click();
  await page.locator('input[type="file"]').setInputFiles({ name: "cv.pdf", mimeType: "application/pdf", buffer: await cvPdf() });
  await expect(page.getByRole("heading", { name: "What we read from your CV" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove Node.js" })).toBeVisible();
  await expect(page.getByLabel("Your city")).toHaveValue("Lahore");
  await expect(page.getByLabel("Your area")).toHaveValue("Johar Town");
  await expect(page.getByLabel("Years of experience")).toHaveValue("8");
  await page.getByRole("button", { name: /^See [\d,]+ matches$/ }).click();
  const scores = (await page.locator(".score b").allInnerTexts()).map(Number);
  expect(scores[0]).toBeGreaterThan(60);
  expect(scores).toEqual(scores.toSorted((a, b) => b - a));
  await rows(page).first().locator(".row").click();
  await page.getByRole("button", { name: "Save" }).click();
  expect(sent.filter((s) => s.toLowerCase().includes(MARKER) || !s.startsWith("GET http://127.0.0.1:8788/"))).toEqual([]);
  expect(await page.evaluate((m) => JSON.stringify({ ...localStorage, ...sessionStorage }).toLowerCase().includes(m) || location.href.includes(m), MARKER)).toBe(false);
});

// Catches: Word files or pasted text giving a different answer from each other, and a silent failure on a bad file.
test("Word and pasted CVs work, and an unreadable file says what to do", async ({ page }) => {
  await ready(page);
  await page.getByRole("button", { name: "Match my CV" }).click();
  const file = page.locator('input[type="file"]');
  await file.setInputFiles({ name: "broken.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a pdf") });
  await expect(page.getByRole("alert")).toContainText("Try pasting the text");
  await file.setInputFiles({ name: "cv.docx", mimeType: "application/octet-stream", buffer: cvDocx() });
  const see = page.getByRole("button", { name: /^See [\d,]+ matches$/ });
  const fromWord = await see.innerText();
  await page.getByRole("button", { name: "Remove my CV" }).click();
  await page.getByLabel("Or paste the text").fill(CV_LINES.join("\n"));
  await page.getByRole("button", { name: "Find my matches" }).click();
  await expect(see).toHaveText(fromWord);
});

// Catches: a CV with nothing we recognise emptying the list, with no way back.
test("a CV with no known skills leaves the list alone and can be fixed by hand", async ({ page }) => {
  await ready(page);
  const all = await total(page);
  await pasteCv(page, "I am a very hard working person looking for any job in Lahore");
  await expect(page.getByRole("alert")).toContainText("no skills we know");
  expect(await total(page)).toBe(all);
  await page.getByLabel("Add a skill").fill("React");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: /^See [\d,]+ matches$/ }).click();
  await expect(page.locator(".score").first()).toBeVisible();
});

// Catches: filter counts that still count every job while the list shows only CV matches.
test("with a CV, a filter gives the number of matches it promises, and clearing restores the list", async ({ page }) => {
  await ready(page);
  const all = await total(page);
  await pasteCv(page, CV_LINES.join("\n"));
  await page.getByRole("button", { name: /^See/ }).click();
  await page.getByRole("button", { name: "City" }).click();
  const option = page.locator(".drop label", { hasText: "Lahore" });
  const promised = Number((await option.locator("data").innerText()).replace(/,/g, ""));
  await option.click();
  await expect.poll(async () => total(page)).toBe(promised);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Remove CV" }).click();
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect.poll(async () => total(page)).toBe(all);
});

// Catches: a search in plain words not being understood, or its parts not being removable.
test("a search in plain words is read, shown and can be taken apart", async ({ page }) => {
  await ready(page);
  await page.getByLabel("Search jobs").pressSequentially("react developr in lahore 3 years");
  const chips = page.locator(".reading .chip");
  await expect(chips).toHaveText(["React", "Lahore", "3 years"]);
  await expect(page.locator(".reading .why")).toContainText("react developer");
  await expect(page.locator(".places.in-box").getByRole("button", { name: "Lahore" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".age").first()).toContainText("best match");
  const narrow = await total(page);
  await page.getByRole("button", { name: "Remove 3 years from the search" }).click();
  await expect(page.getByLabel("Search jobs")).toHaveValue("react developr in lahore");
  await expect.poll(async () => total(page)).toBeGreaterThan(narrow);
  await page.locator(".places.in-box").getByRole("button", { name: "Karachi" }).click();
  await expect(page.getByLabel("Search jobs")).toHaveValue("react developr");
  await expect(page.locator(".where")).toHaveText("in Karachi");
  await page.getByLabel("Search jobs").fill("react islamabad");
  await expect(page.locator(".where")).toHaveText("in Islamabad");
});

// Catches: "Java" being added while someone types "JavaScript".
test("typing a skill adds that skill and not one that starts the same way", async ({ page }) => {
  await ready(page);
  await pasteCv(page, "Figma designer with 3 years");
  await page.getByLabel("Add a skill").pressSequentially("JavaScript");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Remove JavaScript" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove Java", exact: true })).toHaveCount(0);
});

// Catches: after a direct link, closing a second job bringing back the first.
test("closing a job reached from a shared link leads to the list", async ({ page, request }) => {
  const { jobs } = (await (await request.get("/data/jobs.json")).json()) as { jobs: { id: string }[] };
  await ready(page, `/jobs/${jobs.at(-1)?.id}`);
  const [first, second] = [await rows(page).nth(3).getAttribute("data-id"), await rows(page).nth(6).getAttribute("data-id")];
  await page.locator(`.job[data-id="${first}"] .row`).click();
  await page.locator(`.job[data-id="${second}"] .row`).click();
  await expect(page.locator(".job.open")).toHaveAttribute("data-id", second ?? "");
  await page.locator(".job.open .row").click();
  await expect(page.locator(".job.open")).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe("/");
});

// Catches: arrow keys choosing the first option and closing the box before the others can be reached.
test("a filter can be used with the keyboard alone", async ({ page }) => {
  await ready(page);
  await page.getByRole("button", { name: "Experience" }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.locator(".drop")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Experience: 3 years" })).toBeFocused();
});

// Catches: a wrong job with no way to report it, and the story or the source being unreachable.
test("a job can be reported, and the story and the source are one click away", async ({ page }) => {
  await ready(page);
  const row = rows(page).nth(1);
  const id = await row.getAttribute("data-id");
  await row.locator(".row").click();
  const report = new URL(await page.getByRole("link", { name: "Wrong or closed? Report it" }).getAttribute("href") ?? "");
  expect([report.host, report.searchParams.get("template"), report.searchParams.get("job")]).toEqual(["github.com", "wrong-job.yml", id]);
  await expect(page.locator("footer").getByRole("link", { name: "Open source on GitHub" })).toHaveAttribute("href", /^https:\/\/github\.com\/[\w-]+\/rozgar$/);
  await page.locator("footer").getByRole("link", { name: "Why this exists" }).click();
  await expect(page.locator(".story")).toContainText("open source");
  await page.getByRole("button", { name: "Back to the jobs" }).click();
  await expect(rows(page).first()).toBeVisible();
});

// Catches: saved jobs lost on reload.
test("saved jobs are still there after a reload", async ({ page }) => {
  await ready(page);
  await rows(page).nth(1).locator(".row").click();
  const title = await page.locator(".job.open .title").innerText();
  await page.getByRole("button", { name: "Save" }).click();
  await ready(page);
  await page.getByRole("button", { name: "Saved (1)" }).click();
  await expect(rows(page)).toHaveCount(1);
  await expect(page.locator(".title")).toHaveText(title);
});

// Catches: sideways scrolling, and a filter sheet that opens off the screen of a phone.
test("on a phone the filters open on screen, apply and close, and nothing scrolls sideways", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await ready(page);
  await page.getByRole("button", { name: "Work type" }).click();
  const box = page.locator(".drop");
  await expect.poll(async () => { const b = await box.boundingBox(); return b !== null && b.y > 100 && Math.round(b.y + b.height) === 740; }).toBe(true);
  await page.locator(".drop label", { hasText: "Remote from Pakistan" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(box).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Work type: Remote from Pakistan" })).toBeVisible();
  await rows(page).first().locator(".row").click();
  await expect(page.getByRole("link", { name: /^Apply on/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

// Catches: unreadable contrast, unlabelled controls and broken roles, in both themes.
for (const colorScheme of ["light", "dark"] as const) {
  test(`has no serious accessibility faults in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    const faults = async (where: string): Promise<string[]> => (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${where} ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(", ")}`);
    await ready(page, "/?q=react%20developr%20lahore&skill=JavaScript");
    await page.getByRole("button", { name: "Pay", exact: true }).click();
    const found = await faults("filters");
    await page.keyboard.press("Escape");
    await pasteCv(page, CV_LINES.join("\n"));
    found.push(...await faults("cv"));
    await page.getByRole("button", { name: /^See/ }).click();
    await rows(page).first().locator(".row").click();
    found.push(...await faults("job"));
    await page.goto("/ai");
    found.push(...await faults("ai"));
    await page.goto("/about");
    found.push(...await faults("about"));
    expect(found).toEqual([]);
  });
}
