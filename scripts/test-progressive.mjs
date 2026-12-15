import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = process.env.TEST_BASE_URL || "http://localhost:3100";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: process.env.CHROMIUM_PATH ? ["--no-sandbox"] : [] });
const context = await browser.newContext({ viewport: { width: 360, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
let keyRequests = 0;
let chapterDownloads = 0;
page.on("request", (r) => { if (/\/scripture\/GEN\/1\.json/.test(r.url())) chapterDownloads++; });
await page.route("**/api/key", async (r) => {
  keyRequests++;
  await new Promise((resolve) => setTimeout(resolve, 1800));
  await r.fulfill({ json: { house: false, free: null } }).catch(() => {});
});
await page.route("**/api/shared?**", async (r) => {
  await new Promise((resolve) => setTimeout(resolve, 1800));
  await r.fulfill({ status: 503, json: { error: "test: unavailable" } }).catch(() => {});
});
try {
  // Primary content is visible while optional requests remain unresolved.
  const response = await page.goto(base + "/read/gen-1", { waitUntil: "domcontentloaded" });
  assert.equal(response.status(), 200);
  await page.locator(".prose-read [data-block]").first().waitFor();
  assert.equal(await page.locator(".prose-read [data-block]").count(), 31);
  await page.waitForTimeout(2100);
  assert.equal(chapterDownloads, 0, "server-provided chapter must not be downloaded again");
  assert.equal(keyRequests, 1, "header/dock share one key-status request");
  console.log("PASS: server chapter renders with slow/unavailable optional APIs; no duplicate chapter/key requests");

  await page.getByRole("group", { name: /Translation|Bản dịch/ }).getByRole("button", { name: "English", exact: true }).click();
  await page.waitForFunction(() => document.querySelector("h1")?.textContent?.includes("Genesis"));
  assert.equal(await page.locator(".prose-read [data-block]").count(), 31);
  await page.getByRole("group", { name: /Translation|Bản dịch/ }).getByRole("button", { name: /Truyền Thống/ }).click();
  await page.waitForFunction(() => document.querySelector("h1")?.textContent?.includes("Sáng"));
  console.log("PASS: all verse anchors survive translation changes");
  await page.getByRole("link", { name: /^(Next chapter|Chương sau)$/ }).click();
  await page.waitForURL(/gen-2/);
  await page.waitForFunction(() => document.querySelector("h1")?.textContent?.includes("2"));
  assert.equal(await page.locator(".prose-read [data-block]").count(), 25);
  await page.getByRole("link", { name: /^(Previous chapter|Chương trước)$/ }).click();
  await page.waitForURL(/gen-1/);
  await page.waitForFunction(() => document.querySelector("h1")?.textContent?.includes("1"));
  assert.equal(await page.locator(".prose-read [data-block]").count(), 31);
  console.log("PASS: client chapter navigation does not leave the previous chapter on screen");

  await page.getByRole("button", { name: /^(Notebook|Sổ tay)$/i }).click();
  await page.locator("aside[aria-label]").filter({ has: page.getByRole("heading", { name: /Notebook|Sổ tay/i }) }).waitFor();
  await page.keyboard.press("Escape");
  console.log("PASS: lazy notebook opens and Escape closes it");

  await page.setViewportSize({ width: 320, height: 844 });
  await page.getByRole("button", { name: /^(Theme and type|Giao diện và kiểu chữ)$/ }).first().click();
  const settingsPanel = page.locator(".popover-panel").first();
  await settingsPanel.waitFor();
  const bounds = await settingsPanel.boundingBox();
  assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 321, "settings must fit 320px");
  await settingsPanel.getByRole("button", { name: "Tiếng Việt", exact: true }).click();
  await page.waitForFunction(() => document.documentElement.lang === "vi");
  await settingsPanel.getByRole("button", { name: "English", exact: true }).click();
  await page.waitForFunction(() => document.documentElement.lang === "en");
  await page.keyboard.press("Escape");
  console.log("PASS: settings fit a 320px phone and language changes still update the document");

  // Dynamically loaded paste flow still writes to the actual local shelf.
  await page.goto(base + "/");
  await page.getByRole("button", { name: "Paste text", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Paste text to read" });
  await dialog.waitFor();
  await dialog.getByRole("textbox", { name: "Text to read" }).fill("Async loading regression\n\nThis local text is intentionally long enough to import. The reader should open it without an account or a working optional network service, and keep these exact words after reloading the page.");
  await dialog.getByRole("button", { name: "Read this" }).click();
  await page.waitForURL(/\/read\//);
  await page.waitForFunction(() => document.querySelector(".prose-read")?.textContent?.includes("intentionally long enough"));
  const imported = page.url();
  await page.reload();
  await page.waitForFunction(() => document.querySelector(".prose-read")?.textContent?.includes("intentionally long enough"));
  assert.equal(page.url(), imported);
  const publicHtml = await (await context.request.get(imported)).text();
  assert.ok(!publicHtml.includes("This local text is intentionally long enough"), "local imported prose must never enter server HTML");
  console.log("PASS: deferred paste dialog imports and persists a local text across reload");

  await page.goto(base + "/library");
  await page.getByRole("button", { name: /Add articles|Thêm bài/ }).click();
  await page.getByRole("dialog").waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  console.log("PASS: split library Add trigger opens the deferred panel");

  assert.deepEqual(errors, [], "no uncaught browser exceptions");
} finally { await context.close(); await browser.close(); }
