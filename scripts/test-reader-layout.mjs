// Phone-first layout contract. Geometry is not a loading-speed measurement.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
const base = process.env.TEST_BASE_URL || "http://localhost:3100";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: process.env.CHROMIUM_PATH ? ["--no-sandbox"] : [] });
const results = [];
try {
  for (const [width, height, lang, theme] of [[320,568,"vi","paper"], [360,740,"vi","squeeze"], [390,844,"en","night"], [667,375,"en","paper"], [768,1024,"vi","paper"], [1440,900,"en","paper"]]) {
    const mobile = width < 768;
    const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, reducedMotion: "reduce" });
    await context.addInitScript(({ lang, theme }) => localStorage.setItem("gloss:settings", JSON.stringify({ lang, theme, pen: "vermilion" })), { lang, theme });
    const page = await context.newPage();
    const errors = [];
    let briefRequests = 0;
    page.on("pageerror", e => errors.push(e.message));
    page.on("request", r => { if (new URL(r.url()).pathname === "/api/brief") briefRequests++; });
    await page.route("**/api/key", r => r.fulfill({ json: { house: false, free: null } }));
    await page.route("**/api/shared?**", r => r.fulfill({ status: 503, json: { error: "layout test: optional service offline" } }));
    const response = await page.goto(base + "/read/gen-1");
    assert.equal(response.status(), 200);
    await page.waitForFunction(({ lang, theme }) => document.documentElement.lang === lang && document.documentElement.dataset.theme === theme, { lang, theme });
    await page.locator(".brief-trigger").waitFor();
    await page.evaluate(() => document.fonts.ready);
    const blocks = page.locator(".prose-read [data-block]");
    assert.equal(await blocks.count(), 31);
    const ids = await blocks.evaluateAll(els => els.map(el => el.dataset.block));
    const geometry = await page.evaluate(() => {
      const verse = document.querySelector(".prose-read [data-block]");
      const box = verse.getBoundingClientRect();
      const form = document.querySelector(".composer form").getBoundingClientRect();
      return { firstVerse: box.top, lineHeight: parseFloat(getComputedStyle(verse).lineHeight), composerTop: form.top, overflow: document.documentElement.scrollWidth > innerWidth + 1 };
    });
    assert.equal(geometry.overflow, false);
    if (mobile && height >= 568) {
      assert.ok(geometry.firstVerse < 500, `${width}px: first verse must start within 500px, got ${geometry.firstVerse}`);
      assert.ok(geometry.firstVerse + geometry.lineHeight <= geometry.composerTop, `${width}px: at least one verse line is above composer`);
    }
    const details = page.locator(".chapter-details");
    if (mobile) {
      assert.equal(await details.getAttribute("open"), null);
      // A live paragraph cursor must not hijack native-control Enter.
      await page.locator("main").focus();
      await page.keyboard.press("j");
      await page.locator(".prose-read .is-cursor").waitFor();
      const summary = details.locator("summary");
      assert.ok((await summary.boundingBox()).height >= 44, "Disclosure has a 44px target");
      await summary.focus(); await summary.press("Enter");
      assert.notEqual(await details.getAttribute("open"), null);
      const source = details.getByRole("link", { name: /Original|Bản gốc/ });
      assert.ok(await source.isVisible(), "Edition source remains reachable");
      assert.match(await source.getAttribute("href"), /^https:\/\//);
      await summary.press("Enter");
      assert.equal(await details.getAttribute("open"), null);
      await summary.press("Space");
      assert.notEqual(await details.getAttribute("open"), null);
      await summary.press("Space");
      assert.equal(await details.getAttribute("open"), null);
      await page.evaluate(() => scrollTo(0, 0));
    } else {
      assert.equal(await details.isVisible(), false);
      assert.ok(await page.locator(".chapter-desktop-meta").getByRole("link", { name: /Original|Bản gốc/ }).isVisible());
    }
    const group = page.getByRole("group", { name: /Translation|Bản dịch/ });
    assert.equal(await group.getByRole("button").count(), 3);
    for (const button of await group.getByRole("button").all()) {
      const clipped = await button.evaluate(el => [...el.querySelectorAll("span")].filter(s => s.getClientRects().length).some(s => s.getBoundingClientRect().left < el.getBoundingClientRect().left || s.getBoundingClientRect().right > el.getBoundingClientRect().right));
      assert.equal(clipped, false, "Visible edition label fits its button");
    }
    await group.getByRole("button", { name: "English", exact: true }).click();
    await page.waitForFunction(() => document.querySelector("h1")?.textContent.includes("Genesis"));
    assert.deepEqual(await blocks.evaluateAll(els => els.map(el => el.dataset.block)), ids);
    await group.getByRole("button", { name: "Hiện Đại 2015", exact: true }).click();
    await page.waitForFunction(() => document.querySelector(".reader-dek")?.textContent.includes("2015"));
    assert.deepEqual(await blocks.evaluateAll(els => els.map(el => el.dataset.block)), ids);
    assert.ok(await page.locator("main footer").getByText(/Copyright © 1982/).isVisible(), "Required Biblica attribution remains rendered, not hidden");
    assert.ok((await page.locator("main footer").innerText()).includes("CC BY-SA 4.0"));
    const input = page.locator(".composer input");
    await input.fill("Câu hỏi về chương này");
    if (width < 400) assert.ok((await input.boundingBox()).width >= 130, "Narrow phone has useful question input width");
    const web = page.locator(".composer").getByRole("button", { name: /Search the web|Tra web/ });
    const pressed = await web.getAttribute("aria-pressed");
    await web.click();
    assert.notEqual(await web.getAttribute("aria-pressed"), pressed);
    assert.equal(await input.inputValue(), "Câu hỏi về chương này");
    assert.equal(briefRequests, 0, "AI summary is never requested just to show the reader");
    assert.deepEqual(errors, []);
    results.push({ width, height, lang, theme, ...geometry });
    console.log(`PASS ${width}×${height} ${lang}/${theme}: first verse ${geometry.firstVerse.toFixed(1)}px; disclosure, editions/anchors/licence, composer and demand-only AI`);
    await context.close();
  }
  // Block React/app bundles, not inline Next streaming scripts: dynamic App
  // Router HTML uses those scripts to reveal completed Suspense boundaries.
  // This tests pre-hydration usability, NOT full JavaScript-disabled support.
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
  await page.route(/\.js(?:\?|$)/, r => r.abort());
  await page.goto(base + "/read/gen-1");
  // Next's inline stream-reveal script can wait for an animation frame after
  // load. Require actual visibility within a bound, without unblocking any app
  // bundle or mistaking hidden streamed DOM for usable reading content.
  await page.locator(".prose-read [data-block]").first().waitFor({ state: "visible", timeout: 5000 });
  assert.equal(await page.locator(".prose-read [data-block]").count(), 31);
  assert.ok(await page.locator(".prose-read [data-block]").first().isVisible());
  await page.locator(".chapter-details summary").click();
  assert.ok(await page.locator(".chapter-details").getByRole("link", { name: "Original" }).isVisible());
  console.log("PASS React/app bundles blocked: visible verses and native edition details/source before hydration");
} finally { await browser.close(); }
await mkdir(".arena/quality", { recursive: true });
await writeFile(".arena/quality/reader-layout.json", JSON.stringify({ kind: "layout geometry, not CWV/speed; emulation does not replace devices", results }, null, 2));
