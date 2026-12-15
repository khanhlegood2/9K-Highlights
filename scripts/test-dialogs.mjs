import assert from "node:assert/strict";
import { chromium } from "playwright";
const base = process.env.TEST_BASE_URL || "http://localhost:3100";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: process.env.CHROMIUM_PATH ? ["--no-sandbox"] : [] });
try {
  for (const width of [320, 390, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: width < 768, isMobile: width < 768, reducedMotion: "reduce" });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/api/key", r => r.fulfill({ json: { house: false, free: null } }));
    const check = async (trigger, label) => {
      // Explicit focus tests the keyboard contract on coarse-pointer contexts too.
      await trigger.focus();
      await trigger.press("Enter");
      const modal = page.locator("dialog:modal");
      await modal.waitFor();
      assert.equal(await modal.count(), 1, label + " opens exactly one native modal");
      await page.waitForFunction(() => document.querySelector("dialog:modal")?.contains(document.activeElement));
      // Browsers may place Tab on the document between cycles; focus must never
      // enter a background interactive control. Check multiple complete cycles.
      const count = Math.min(45, await modal.locator('button, input, a[href], textarea, select').count() + 3);
      for (let i = 0; i < count; i++) {
        await page.keyboard.press("Tab");
        assert.ok(await page.evaluate(() => document.activeElement === document.body || document.querySelector("dialog:modal")?.contains(document.activeElement)), label + " Tab stays out of background controls");
      }
      const blocked = await page.evaluate(() => {
        const outside = [...document.querySelectorAll('a[href], button')].find(e => !e.closest('dialog') && e.getClientRects().length > 0);
        outside?.focus();
        return !outside || document.activeElement !== outside;
      });
      assert.ok(blocked, label + " background is actually inert, not merely aria-modal");
      await page.keyboard.press("Escape");
      await modal.waitFor({ state: "hidden" });
      await page.waitForFunction(el => document.activeElement === el, await trigger.elementHandle(), { timeout: 3000 });
      assert.equal(await page.evaluate(() => document.body.style.overflow), "", label + " restores body scrolling");
      console.log(`PASS ${width}px: ${label} — native inertness, Tab containment, Escape, focus return, scroll cleanup`);
    };
    await page.goto(base + "/");
    await check(page.getByRole("button", { name: "Paste text", exact: true }), "paste");
    // The shelf shortcut is global, even when its optional panel is closed.
    await page.keyboard.press("s");
    await page.locator("dialog:modal").waitFor();
    await page.keyboard.press("Escape");
    await page.locator("dialog:modal").waitFor({ state: "hidden" });
    assert.equal(await page.evaluate(() => document.body.style.overflow), "");
    console.log(`PASS ${width}px: shelf keyboard shortcut and Escape`);
    await page.goto(base + "/library");
    await check(page.getByRole("button", { name: /Add articles|Thêm bài/ }), "library Add");
    await check(page.locator('button[data-book="gen-1"]'), "book preview");
    // Non-modal popovers move focus inside, but permit Tab back into the page.
    const settings = page.getByRole("button", { name: /^(Theme and type|Giao diện và kiểu chữ)$/ }).first();
    await settings.focus(); await settings.press("Enter");
    await page.locator(".popover-panel").waitFor();
    assert.ok(await page.evaluate(() => document.querySelector(".popover-panel")?.contains(document.activeElement)));
    await page.keyboard.press("Escape");
    assert.ok(await settings.evaluate(el => document.activeElement === el));
    assert.deepEqual(errors, []);
    await context.close();
  }
} finally { await browser.close(); }
