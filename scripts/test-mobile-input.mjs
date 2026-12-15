// Browser regression for phone input geometry and composition key handling.
// Synthetic IME events are not a substitute for a real Vietnamese/CJK keyboard.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const base = process.env.TEST_BASE_URL || "http://localhost:3100";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: process.env.CHROMIUM_PATH ? ["--no-sandbox"] : [] });
try {
  for (const [width, height, touch = width < 768] of [[320, 568], [360, 740], [390, 844], [667, 375], [320, 568, false], [768, 1024], [1440, 900]]) {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: "reduce" });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/api/key", r => r.fulfill({ json: { house: false, free: null } }));
    const geometry = async () => {
      const result = await page.evaluate(() => {
        const fields = [...document.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]), textarea, select')].filter(e => e.getClientRects().length && !e.closest('[inert]'));
        return { overflow: document.documentElement.scrollWidth > innerWidth + 1, fields: fields.map(e => ({ name: e.getAttribute("aria-label") || e.getAttribute("placeholder"), size: parseFloat(getComputedStyle(e).fontSize) })) };
      });
      assert.equal(result.overflow, false, `${width}px: no viewport overflow`);
      assert.ok(result.fields.length, "At least one real field was tested");
      if (width < 768) for (const field of result.fields) assert.ok(field.size >= 16, `${width}px: ${field.name} is at least 16px (got ${field.size})`);
    };
    await page.goto(base + "/read/gen-1");
    assert.ok(!/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(?:[,;\s]|$)/i.test(await page.locator('meta[name="viewport"]').getAttribute("content")), "Reader zoom is not disabled");
    const input = page.locator(".composer input");
    await input.fill("Tình yêu thương và sự sáng tạo");
    await geometry();
    const boxes = await page.locator(".composer form").evaluate(form => {
      const input = form.querySelector("input").getBoundingClientRect();
      const button = form.querySelector('button[type="submit"]').getBoundingClientRect();
      return { input: { left: input.left, right: input.right, width: input.width }, button: { left: button.left, right: button.right, width: button.width, height: button.height } };
    });
    assert.ok(boxes.input.width > 60 && boxes.input.right <= boxes.button.left, "Composer input does not overlap submit");
    assert.ok(boxes.button.right <= width, "Submit stays in viewport");
    if (touch) assert.ok(boxes.button.width >= 44 && boxes.button.height >= 44, "Phone submit target is 44px square or larger");
    for (const init of [{ isComposing: true }, { keyCode: 229 }]) {
      const cancelled = await input.evaluate((el, init) => !el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...init })), init);
      assert.ok(cancelled, "Composition confirmation must not submit");
      assert.equal(await input.inputValue(), "Tình yêu thương và sự sáng tạo");
    }
    // Intercept at the native form so this check never makes a real AI request.
    await input.evaluate(el => { const form = el.form; form.dataset.testSubmits = "0"; form.addEventListener("submit", e => { e.preventDefault(); e.stopPropagation(); form.dataset.testSubmits = String(Number(form.dataset.testSubmits) + 1); }, { capture: true }); });
    await input.press("Enter");
    assert.equal(await page.locator(".composer form").getAttribute("data-test-submits"), "1", "Ordinary Enter still submits");
    await input.press("Escape");
    assert.ok(await input.evaluate(el => document.activeElement !== el), "Escape blurs composer");
    await page.goto(base + "/");
    await page.getByRole("button", { name: "Paste text", exact: true }).click();
    const modal = page.locator("dialog:modal");
    await modal.waitFor();
    await modal.getByRole("textbox").fill("Dòng tiếng Việt có dấu để kiểm tra kích thước ô nhập.");
    await geometry();
    const panel = await modal.locator(".pop").boundingBox();
    assert.ok(panel && panel.y >= 0 && panel.y + panel.height <= height + 1, "Paste panel fits short viewport (inner content may scroll)");
    await page.keyboard.press("Escape");
    await modal.waitFor({ state: "hidden" });
    assert.deepEqual(errors, []);
    console.log(`PASS ${width}×${height} ${touch ? "touch" : "fine"}: input size, composer targets, synthetic IME/Enter/Escape, paste panel fit`);
    await context.close();
  }
} finally { await browser.close(); }
