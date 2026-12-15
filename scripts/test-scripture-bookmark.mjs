// Browser bookmarks are local-only; mocks/emulation are not account/device proof.
import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { scriptureBookmark } from "../lib/scripture.ts";
const toc = JSON.parse(await readFile("public/scripture/toc.json", "utf8"));
let targets = 0;
for (const book of toc.books) for (let chapter = 1; chapter <= book.chapters.length; chapter++) {
  assert.deepEqual(scriptureBookmark(toc, { usfm: book.usfm.toLowerCase(), chapter, ignored: true }), { usfm: book.usfm, chapter });
  targets++;
}
const invalid = [null, [], {}, { usfm: 42, chapter: 3 }, { usfm: "GEN", chapter: "2" }, { usfm: "GEN", chapter: 0 }, { usfm: "GEN", chapter: -1 }, { usfm: "GEN", chapter: 1.5 }, { usfm: "GEN", chapter: 999 }, { usfm: "ZZZ", chapter: 3 }, { usfm: "JHN", chapter: {} }];
for (const value of [...invalid, { usfm: "GEN", chapter: NaN }, { usfm: "GEN", chapter: Infinity }]) assert.equal(scriptureBookmark(toc, value), null);
assert.equal(scriptureBookmark(null, { usfm: "GEN", chapter: 1 }), null);
console.log(`PASS ${targets} canonical bookmark targets; invalid types/books/chapter bounds rejected`);

const base = process.env.TEST_BASE_URL || "http://localhost:3100";
const KEY = "gloss:scripture:last";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: process.env.CHROMIUM_PATH ? ["--no-sandbox"] : [] });
const results = [];
const errors = [];
const heading = /Read a chapter at a time|Đọc từng chương/;
const resume = page => page.locator("main a").filter({ hasText: /^(Continue|Đọc tiếp) ·/ });
const homeResume = page => page.locator(".sql-actions .sql-go");
try {
  for (const [width, height, lang, theme] of [[320,568,"vi","paper"], [390,844,"en","night"], [1440,900,"en","paper"]]) {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: width < 768, hasTouch: width < 768, reducedMotion: "reduce" });
    await context.addInitScript(({ origin, lang, theme, KEY }) => {
      if (location.origin !== origin) return;
      localStorage.setItem("gloss:settings", JSON.stringify({ lang, theme }));
      // Seed progress before application hydration on the next document. Do
      // not race the previous page's debounced persistence during navigation.
      const progressFixture = sessionStorage.getItem("bookmark-fixture-progress");
      if (progressFixture) localStorage.setItem("gloss:v1", progressFixture);
      if (!localStorage.getItem("bookmark-fixture-seeded")) {
        localStorage.setItem(KEY, JSON.stringify({ usfm: 42, chapter: 3 }));
        localStorage.setItem("bookmark-fixture-seeded", "1");
      }
    }, { origin: new URL(base).origin, lang, theme, KEY });
    await context.route("**/api/key", r => r.fulfill({ json: { house: false, free: null } }));
    await context.route("**/api/shared?**", r => r.fulfill({ status: 503, json: {} }));
    context.on("page", page => page.on("pageerror", e => errors.push(e.message)));
    const page = await context.newPage();
    await page.goto(`${base}/bible`);
    // Wait for the mount-time lookup to commit, not merely the server heading.
    await page.waitForTimeout(200);
    await page.getByRole("heading", { name: heading }).waitFor({ timeout: 3000 });
    await page.waitForFunction(lang => document.documentElement.lang === lang, lang);
    assert.equal(await resume(page).count(), 0);
    const other = await context.newPage();
    await other.goto(`${base}/bible`);
    const set = raw => other.evaluate(({ KEY, raw }) => raw === null ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, raw), { KEY, raw });
    for (const raw of ["{bad json", ...invalid.map(value => JSON.stringify(value))]) {
      // Flip through a valid target so rejection cannot pass on a stale null.
      await set(JSON.stringify({ usfm: "GEN", chapter: 2 }));
      await resume(page).waitFor();
      await set(raw);
      await resume(page).waitFor({ state: "hidden" });
      await page.getByRole("heading", { name: heading }).waitFor();
    }
    await set(JSON.stringify({ usfm: "gen", chapter: 2 }));
    await resume(page).waitFor();
    assert.equal(await resume(page).getAttribute("href"), "/read/gen-2");
    assert.equal(await resume(page).innerText(), lang === "vi" ? "Đọc tiếp · Sáng-thế Ký 2" : "Continue · Genesis 2");
    const box = await resume(page).boundingBox();
    assert.ok(box.height >= 44 && box.x >= 0 && box.x + box.width <= width + 1);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await set(JSON.stringify({ usfm: "DEU", chapter: 34 }));
    await page.waitForFunction(() => [...document.querySelectorAll("main a")].some(a => a.getAttribute("href") === "/read/deu-34"));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Long-book continue label stays within a narrow viewport");
    const html = await (await context.request.get(base + "/bible")).text();
    assert.ok(!html.includes('href="/read/deu-34"'), "A browser bookmark must not personalize public server HTML");
    await page.evaluate(KEY => {
      localStorage.setItem(KEY, JSON.stringify({ usfm: "GEN", chapter: 4 }));
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    }, KEY);
    await page.waitForFunction(() => [...document.querySelectorAll("main a")].some(a => a.getAttribute("href") === "/read/gen-4"));
    await set(JSON.stringify({ usfm: "GEN", chapter: 2 }));
    await page.waitForFunction(() => [...document.querySelectorAll("main a")].some(a => a.getAttribute("href") === "/read/gen-2"));
    // A stale payload is only a notification, not authority over current disk.
    await page.evaluate(KEY => window.dispatchEvent(new StorageEvent("storage", { key: KEY, newValue: "{bad", storageArea: localStorage })), KEY);
    await page.evaluate(() => new Promise(requestAnimationFrame));
    assert.equal(await resume(page).getAttribute("href"), "/read/gen-2");

    await page.goto(`${base}/library`);
    await page.locator('[data-book="gen-2"]').waitFor();
    await set(JSON.stringify({ usfm: "GEN", chapter: 3 }));
    await page.locator('[data-book="gen-3"]').waitFor();
    assert.equal(await page.locator('[data-book="gen-2"]').count(), 0);
    await set("{bad json");
    await page.locator('[data-book="gen-1"]').waitFor();
    assert.equal(await page.locator('[data-book^="gen-"]').count(), 1);

    // A corrupted newest progress route must not hide the next real chapter.
    await page.evaluate(KEY => {
      localStorage.setItem(KEY, JSON.stringify({ usfm: "GEN", chapter: 2 }));
      sessionStorage.setItem("bookmark-fixture-progress", JSON.stringify({ progress: { "gen-999": { pct: .5, at: 300 }, "zzz-3": { pct: .5, at: 200 }, "jhn-3": { pct: .5, at: 100 } } }));
    }, KEY);
    await page.goto(base + "/");
    await homeResume(page).waitFor();
    await page.waitForFunction(() => /^(Continue|Đọc tiếp) ·/.test(document.querySelector(".sql-actions .sql-go")?.textContent ?? ""));
    assert.equal(await homeResume(page).getAttribute("href"), "/read/jhn-3");
    await page.evaluate(() => sessionStorage.setItem("bookmark-fixture-progress", JSON.stringify({ progress: { "gen-999": { pct: .5, at: 300 }, "zzz-3": { pct: .5, at: 200 } } })));
    await page.reload();
    await page.waitForFunction(() => document.querySelector(".sql-actions .sql-go")?.getAttribute("href") === "/read/gen-2");
    await set(JSON.stringify({ usfm: "JHN", chapter: 4 }));
    await page.waitForFunction(() => document.querySelector(".sql-actions .sql-go")?.getAttribute("href") === "/read/jhn-4");
    await set(null);
    await page.waitForFunction(() => /^(Open|Mở) /.test(document.querySelector(".sql-actions .sql-go")?.textContent ?? ""));
    assert.equal(await homeResume(page).getAttribute("href"), "/read/jhn-3");

    // Real chapter writer + same-document navigation back to its picker.
    await page.goto(base + "/read/gen-2");
    await page.locator(".brief-trigger").waitFor();
    await page.locator('.chapter-bar a[href="/bible"]').click();
    await page.waitForURL(/\/bible$/);
    await resume(page).waitFor();
    assert.equal(await resume(page).getAttribute("href"), "/read/gen-2");
    await resume(page).focus();
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/read\/gen-2$/);
    await page.locator(".prose-read [data-block]").first().waitFor();
    results.push({ width, lang, theme, malformedAndCleared: "pass", surfaces: ["bible", "library", "home"], canonicalProgress: "pass", writerAndKeyboardResume: "pass" });
    await context.close();
    console.log(`PASS ${width}px ${lang}/${theme}: malformed/changed/removed bookmarks, localized target, three surfaces, valid progress precedence and keyboard resume`);
  }
  const context = await browser.newContext({ viewport: { width: 320, height: 568 }, reducedMotion: "reduce" });
  await context.addInitScript(KEY => {
    const get = Storage.prototype.getItem, set = Storage.prototype.setItem;
    Storage.prototype.getItem = function (key) { if (key === KEY) throw new DOMException("Test: blocked", "SecurityError"); return get.call(this, key); };
    Storage.prototype.setItem = function (key, value) { if (key === KEY) throw new DOMException("Test: full", "QuotaExceededError"); return set.call(this, key, value); };
  }, KEY);
  const page = await context.newPage();
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(base + "/read/gen-2");
  await page.locator('.prose-read [data-block]').first().waitFor();
  await page.locator('.chapter-bar a[href="/bible"]').click();
  await page.waitForURL(/\/bible$/);
  await page.getByRole("heading", { name: heading }).waitFor();
  assert.equal(await resume(page).count(), 0, "No false persistence claim when bookmark storage is blocked");
  await context.close();
  assert.deepEqual(errors, []);
  await mkdir(".arena/quality", { recursive: true });
  await writeFile(".arena/quality/scripture-bookmark.json", JSON.stringify({ canonicalTargets: targets, results, blockedStorage: "pass", errors, scope: "guest Chromium emulation, not live accounts or actual devices" }, null, 2));
  console.log("PASS blocked bookmark storage does not prevent chapter/picker reading; no browser exceptions");
} finally { await browser.close(); }
