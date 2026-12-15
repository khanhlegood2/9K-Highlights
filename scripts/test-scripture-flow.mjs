// Continuous-reading regressions; Node 22+ strips the pure naming helper's types.
import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { chapterNeighbors, chapterId } from "../lib/scripture.ts";
const base = process.env.TEST_BASE_URL || "http://localhost:3100";
const toc = JSON.parse(await readFile("public/scripture/toc.json", "utf8"));
const canon = toc.books.flatMap(book => book.chapters.map((_, i) => ({ book, chapter: i + 1 })));
const address = target => target ? chapterId(target.book.usfm, target.chapter) : null;
for (const [i, current] of canon.entries()) {
  const { prev, next } = chapterNeighbors(toc, current.book, current.chapter);
  assert.equal(address(prev), address(canon[i - 1]), `Previous neighbor of ${address(current)}`);
  assert.equal(address(next), address(canon[i + 1]), `Next neighbor of ${address(current)}`);
}
for (const invalid of [0, -1, 51, 1.5, NaN]) assert.deepEqual(chapterNeighbors(toc, toc.books[0], invalid), { prev: null, next: null });
assert.deepEqual(chapterNeighbors({ ...toc, books: [] }, toc.books[0], 1), { prev: null, next: null });
console.log(`PASS ${canon.length} canonical chapter neighbor pairs, including book boundaries and invalid input`);

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: process.env.CHROMIUM_PATH ? ["--no-sandbox"] : [] });
const results = [];
const KEY = "gloss:scripture:edition";
try {
  for (const [width, height, lang, theme] of [[320,568,"vi","paper"], [390,844,"en","night"], [667,375,"vi","squeeze"], [768,1024,"en","paper"], [1440,900,"vi","paper"]]) {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: width < 768, hasTouch: width < 768, reducedMotion: "reduce" });
    // Do not overwrite the edition on every navigation/reload: seed once per tab.
    await context.addInitScript(({ lang, theme, KEY, origin }) => {
      if (location.origin !== origin) return;
      if (!sessionStorage.getItem("scripture-flow-seeded")) {
        localStorage.setItem("gloss:settings", JSON.stringify({ lang, theme, pen: "vermilion" }));
        if (!localStorage.getItem(KEY)) localStorage.setItem(KEY, "invalid-edition");
        sessionStorage.setItem("scripture-flow-seeded", "1");
      }
    }, { lang, theme, KEY, origin: new URL(base).origin });
    let downloads = 0;
    const errors = [];
    await context.route("**/api/key", r => r.fulfill({ json: { house: false, free: null } }));
    await context.route("**/api/shared?**", r => r.fulfill({ status: 503, json: { error: "flow test: optional service offline" } }));
    context.on("page", page => {
      page.on("pageerror", e => errors.push(e.message));
      page.on("request", r => { if (/\/scripture\/.+\.json/.test(r.url())) downloads++; });
    });
    const page = await context.newPage();
    const edition = name => page.getByRole("group", { name: /Translation|Bản dịch/ }).getByRole("button", { name, exact: true });
    const footer = () => page.locator(".chapter-footer-nav");
    await page.goto(base + "/read/gen-1");
    await page.waitForFunction(({ lang, theme }) => document.documentElement.lang === lang && document.documentElement.dataset.theme === theme && Boolean(document.querySelector(".brief-trigger")), { lang, theme });
    assert.equal(await edition("Truyền Thống 1926").getAttribute("aria-pressed"), "true", "Invalid saved choice falls back safely");
    assert.equal(await footer().locator('a[rel="prev"]').count(), 0, "No previous chapter before Genesis 1");
    await edition("English").click();
    await page.waitForFunction(() => document.querySelector("h1")?.textContent.includes("Genesis 1"));
    assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), "en");
    const next = footer().locator('a[rel="next"]');
    assert.equal(await next.getAttribute("href"), "/read/gen-2");
    await next.scrollIntoViewIfNeeded();
    const box = await next.boundingBox();
    assert.ok(box.width >= 44 && box.height >= 44 && box.x >= 0 && box.x + box.width <= width + 1, "Footer target fits the viewport");
    assert.ok(await next.isVisible());
    await next.click();
    await page.waitForURL(/\/read\/gen-2$/);
    await page.waitForFunction(() => document.querySelector("h1")?.textContent.includes("Genesis 2"));
    assert.equal(await page.locator(".prose-read [data-block]").count(), 25);
    assert.equal(await edition("English").getAttribute("aria-pressed"), "true", "Next chapter preserves edition");
    await page.locator("main").focus();
    await page.keyboard.press("j");
    await page.locator(".prose-read .is-cursor").waitFor();
    const previous = footer().locator('a[rel="prev"]');
    await previous.focus(); await previous.press("Enter");
    await page.waitForURL(/\/read\/gen-1$/);
    await page.reload();
    await page.waitForFunction(() => document.querySelector("h1")?.textContent.includes("Genesis 1"));
    assert.equal(await edition("English").getAttribute("aria-pressed"), "true", "Reload preserves edition");

    const other = await context.newPage();
    await other.goto(base + "/read/jhn-3");
    await other.waitForFunction(() => document.querySelector("h1")?.textContent.includes("John 3"));
    await edition("Hiện Đại 2015").click();
    await other.waitForFunction(() => document.querySelector(".reader-dek")?.textContent.includes("Hiện Đại 2015"));
    assert.ok((await other.locator("main footer").innerText()).includes("CC BY-SA 4.0"), "Cross-tab edition includes correct attribution");
    // Client navigation removes the reading subscription. Changes made in a
    // second tab during that gap must be reconciled when returning, not just
    // when a fresh document happens to reload the module.
    await page.evaluate(() => { window.scriptureNavigationMarker = "same-document"; });
    await page.locator('.chapter-bar a[href="/bible"]').click();
    await page.waitForURL(/\/bible$/);
    await other.getByRole("group", { name: /Translation|Bản dịch/ }).getByRole("button", { name: "English", exact: true }).click();
    await page.goBack();
    await page.getByRole("group", { name: /Translation|Bản dịch/ }).waitFor();
    assert.equal(await page.evaluate(() => window.scriptureNavigationMarker), "same-document", "Exercise client navigation rather than reinitializing the store");
    await page.waitForFunction(() => document.querySelector("h1")?.textContent.includes("Genesis 1"), null, { timeout: 2500 });
    assert.equal(await edition("English").getAttribute("aria-pressed"), "true", "Returning reader adopts the edition changed while unsubscribed");
    await edition("Hiện Đại 2015").click();
    await other.waitForFunction(() => document.querySelector(".reader-dek")?.textContent.includes("Hiện Đại 2015"));
    // A queued old notification cannot replace the actual latest disk value.
    await other.evaluate(key => window.dispatchEvent(new StorageEvent("storage", { key, newValue: "en", storageArea: localStorage })), KEY);
    await other.evaluate(() => new Promise(requestAnimationFrame));
    assert.ok((await other.locator(".reader-dek").innerText()).includes("Hiện Đại 2015"), "Obsolete notification does not override current storage");
    // Synthetic resume events cover the handlers, not real BFCache/device
    // suspension. Same-document setItem deliberately sends no storage event.
    await other.evaluate(key => {
      localStorage.setItem(key, "en");
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    }, KEY);
    await other.waitForFunction(() => document.querySelector("h1")?.textContent.includes("John 3"));
    await page.waitForFunction(() => document.querySelector("h1")?.textContent.includes("Genesis 1"));
    await other.bringToFront();
    await other.evaluate(key => {
      localStorage.setItem(key, "invalid-resume-edition");
      document.dispatchEvent(new Event("visibilitychange"));
    }, KEY);
    await other.waitForFunction(() => document.querySelector(".reader-dek")?.textContent.includes("Truyền Thống 1926"));
    await page.waitForFunction(() => document.querySelector(".reader-dek")?.textContent.includes("Truyền Thống 1926"));
    await edition("English").click();
    await page.locator('.chapter-bar a[href="/bible"]').click();
    await page.waitForURL(/\/bible$/);
    await other.evaluate(key => localStorage.removeItem(key), KEY);
    await page.goBack();
    await page.waitForFunction(() => document.querySelector(".reader-dek")?.textContent.includes("Truyền Thống 1926"));
    await edition("Hiện Đại 2015").click();
    await other.waitForFunction(() => document.querySelector(".reader-dek")?.textContent.includes("Hiện Đại 2015"));
    // An unrelated storage event must not reset the active edition.
    await page.evaluate(() => localStorage.setItem("scripture-flow-unrelated", "changed"));
    await other.waitForTimeout(80);
    assert.ok((await other.locator(".reader-dek").innerText()).includes("Hiện Đại 2015"));
    await page.evaluate(key => localStorage.removeItem(key), KEY);
    await other.waitForFunction(() => document.querySelector(".reader-dek")?.textContent.includes("Truyền Thống 1926"));
    await other.close();

    // A real cross-book transition, including a long Vietnamese book title.
    await edition("Hiện Đại 2015").click();
    await page.goto(base + "/read/deu-34");
    await page.locator(".brief-trigger").waitFor();
    assert.equal(await footer().locator('a[rel="prev"]').getAttribute("href"), "/read/deu-33");
    assert.equal(await footer().locator('a[rel="next"]').getAttribute("href"), "/read/jos-1");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, "Long book names do not overflow");
    await footer().locator('a[rel="next"]').click();
    await page.waitForURL(/\/read\/jos-1$/);
    await page.waitForFunction(() => document.querySelector(".reader-dek")?.textContent.includes("Hiện Đại 2015"));
    assert.equal(await page.locator(".prose-read [data-block]").count(), 18);

    // One-chapter books use canonical USFM URLs, not source-file codes.
    await page.goto(base + "/read/3jn-1");
    await page.locator(".brief-trigger").waitFor();
    assert.equal(await footer().locator('a[rel="prev"]').getAttribute("href"), "/read/2jn-1");
    assert.equal(await footer().locator('a[rel="next"]').getAttribute("href"), "/read/jud-1");
    await page.goto(base + "/read/rev-22");
    await page.locator(".brief-trigger").waitFor();
    assert.equal(await footer().locator('a[rel="next"]').count(), 0, "No next chapter beyond Revelation 22");
    assert.equal(await footer().locator('a[rel="prev"]').getAttribute("href"), "/read/rev-21");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
    assert.equal(downloads, 0, "Remembering an edition must not refetch server-seeded chapter JSON");
    assert.deepEqual(errors, []);
    results.push({ width, height, lang, theme, seededChapterDownloads: downloads, resumedPreference: true, staleNotification: true, syntheticResume: true, passed: true });
    console.log(`PASS ${width}×${height} ${lang}/${theme}: end navigation, remembered/reloaded/resumed/cross-tab edition, stale notification, licences, canon edges, zero duplicate corpus downloads`);
    await context.close();
  }

  for (const mode of ["read-and-write", "write-only", "initially-unreadable"]) {
    const context = await browser.newContext({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
    await context.addInitScript(({ key, origin, mode }) => {
      if (location.origin !== origin) return;
      const originalGet = Storage.prototype.getItem, originalSet = Storage.prototype.setItem;
      let readsBlocked = mode !== "write-only";
      window.editionFixtureAllowReads = () => { readsBlocked = false; };
      originalSet.call(localStorage, key, "vi1926");
      // Fixture-only escape hatch to simulate a genuine external storage change
      // even though this tab's writes are blocked. Never shipped in app code.
      window.editionFixtureWrite = value => originalSet.call(localStorage, key, value);
      Storage.prototype.getItem = function (k) { if (k === key && readsBlocked) throw new DOMException("Test: storage blocked", "SecurityError"); return originalGet.call(this, k); };
      Storage.prototype.setItem = function (k, v) { if (k === key) throw new DOMException("Test: storage blocked", "QuotaExceededError"); return originalSet.call(this, k, v); };
    }, { key: KEY, origin: new URL(base).origin, mode });
    const page = await context.newPage();
    const blockedErrors = [];
    page.on("pageerror", e => blockedErrors.push(e.message));
    await page.goto(base + "/read/gen-1");
    await page.getByRole("group", { name: /Translation|Bản dịch/ }).getByRole("button", { name: "English", exact: true }).click();
    await page.locator('.chapter-bar a[href="/bible"]').click();
    await page.waitForURL(/\/bible$/);
    await page.goBack();
    await page.waitForFunction(() => document.querySelector("h1")?.textContent.includes("Genesis 1"));
    await page.locator('.chapter-footer-nav a[rel="next"]').click();
    await page.waitForFunction(() => document.querySelector("h1")?.textContent.includes("Genesis 2"));
    if (mode === "initially-unreadable") await page.evaluate(() => window.editionFixtureAllowReads());
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
    await page.evaluate(() => new Promise(requestAnimationFrame));
    assert.ok((await page.locator("h1").innerText()).includes("Genesis 2"), "Unchanged storage must not undo the in-memory choice on resume");
    if (mode !== "read-and-write") {
      await page.evaluate(() => {
        window.editionFixtureWrite("viovcb");
        window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
      });
      await page.waitForFunction(() => document.querySelector(".reader-dek")?.textContent.includes("Hiện Đại 2015"));
    }
    assert.deepEqual(blockedErrors, []);
    results.push({ storageBlocked: mode, remountAndResume: true, externalUpdate: mode !== "read-and-write", passed: true });
    console.log(`PASS ${mode} blocked edition storage: in-memory choice survives remount/navigation/resume${mode !== "read-and-write" ? "; genuinely changed storage is adopted" : ""}`);
    await context.close();
  }
} finally { await browser.close(); }
await mkdir(".arena/quality", { recursive: true });
await writeFile(".arena/quality/scripture-flow.json", JSON.stringify({ canonicalChapters: canon.length, results, scope: "guest Chromium emulation, not real account/device certification" }, null, 2));
