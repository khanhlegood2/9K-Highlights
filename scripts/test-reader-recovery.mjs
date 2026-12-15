// Mocked account responses exercise recovery, not live authentication/sync.
import assert from "node:assert/strict";
import { readFile, readdir, mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { isArticleFor, readArticleResponse } from "../lib/article-response.ts";

const doc = id => ({ id, title: "Recovered reading", origin: "paste", blocks: [{ id: "b1", type: "p", runs: [{ text: "These exact words are available after retry without reloading the page." }] }] });
for (const file of await readdir("content")) {
  if (!file.endsWith(".json")) continue;
  const value = JSON.parse(await readFile(`content/${file}`, "utf8"));
  if (value.blocks) assert.ok(isArticleFor(value, value.id), `Existing article ${file} remains compatible`);
}
const mixed = { ...doc("mixed"), upgrade: [1, 2], blocks: ["p", "h2", "h3", "quote", "li", "pre", "note", "figure", "table"].map((type, i) => ({ id: `b${i}`, type, runs: [{ text: "Text", em: true, strong: false, code: true, href: "/library" }], page: 1, ...(type === "table" ? { rows: [["a", "b"]], head: true } : {}) })) };
assert.ok(isArticleFor(mixed, "mixed"));
for (const value of [null, {}, { ...doc("x"), id: "other" }, { ...doc("x"), title: null }, { ...doc("x"), blocks: [{ id: "b1", type: "p", runs: null }] }, { ...doc("x"), blocks: [...doc("x").blocks, ...doc("x").blocks] }, { ...mixed, id: "x", blocks: [{ id: "b1", type: "table", runs: [], rows: [[null]] }] }]) assert.equal(isArticleFor(value, "x"), false);
for (const [code, status] of [[401,"auth"], [403,"auth"], [404,"missing"], [429,"error"], [500,"error"], [503,"error"]]) assert.deepEqual(await readArticleResponse(new Response("private/raw response", { status: code }), "x"), { status });
assert.equal((await readArticleResponse(Response.json({ doc: doc("x") }), "x")).status, "ready");
for (const response of [new Response("<html>bad gateway</html>"), Response.json({ doc: doc("other") }), Response.json({ doc: null }), new Response(null, { status: 204 })]) assert.equal((await readArticleResponse(response, "x")).status, "error");
console.log("PASS response classification and renderer-shape validation, including existing bundled articles");

const base = process.env.TEST_BASE_URL || "http://localhost:3100";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: process.env.CHROMIUM_PATH ? ["--no-sandbox"] : [] });
const results = [];
const errors = [];
const expected = { missing: /This text was not found|Không tìm thấy bài đọc/, auth: /Account access is needed|Cần quyền truy cập tài khoản/, error: /We couldn't load this text|Chưa tải được bài đọc/ };
try {
  for (const [width, height, lang, theme] of [[320,568,"vi","paper"], [390,844,"en","night"], [1440,900,"en","paper"]]) {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: width < 768, hasTouch: width < 768, reducedMotion: "reduce" });
    await context.addInitScript(({ origin, lang, theme }) => {
      if (location.origin !== origin) return;
      localStorage.setItem("gloss:settings", JSON.stringify({ lang, theme, pen: "vermilion" }));
    }, { origin: new URL(base).origin, lang, theme });
    await context.route("**/api/key", r => r.fulfill({ json: { house: false, free: null } }));
    await context.route("**/api/shared?**", r => r.fulfill({ status: 503, json: { error: "optional service offline" } }));
    const page = await context.newPage();
    page.on("pageerror", e => errors.push(e.message));
    const cases = [["404", "missing"], ["401", "auth"], ["403", "auth"], ["500", "error"], ["offline", "error"], ["html", "error"], ["wrong-id", "error"], ["invalid-block", "error"]];
    for (const [kind, state] of cases) {
      const id = `recovery-${width}-${kind}`;
      let requests = 0;
      await page.route(`**/api/articles/${id}`, async r => {
        requests++;
        if (requests > 1) return r.fulfill({ json: { doc: doc(id) } });
        if (/^\d+$/.test(kind)) return r.fulfill({ status: Number(kind), json: { error: "PRIVATE_RESPONSE_MUST_NOT_APPEAR" } });
        if (kind === "offline") return r.abort("internetdisconnected");
        if (kind === "html") return r.fulfill({ status: 200, contentType: "text/html", body: "<h1>PRIVATE_RESPONSE_MUST_NOT_APPEAR</h1>" });
        return r.fulfill({ json: { doc: kind === "wrong-id" ? doc("other") : { ...doc(id), blocks: [{ id: "bad", type: "p", runs: null }] } } });
      });
      await page.goto(`${base}/read/${id}`);
      await page.getByRole("heading", { name: expected[state] }).waitFor();
      await page.waitForFunction(lang => document.documentElement.lang === lang, lang);
      assert.equal(await page.locator("main").getAttribute("aria-busy"), "false");
      assert.ok(!(await page.locator("body").innerText()).includes("PRIVATE_RESPONSE_MUST_NOT_APPEAR"));
      assert.equal(await page.locator(".prose-read").count(), 0);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Recovery must fit the viewport");
      const retry = page.getByRole("button", { name: /^(Try again|Thử lại)$/ });
      const box = await retry.boundingBox();
      assert.ok(box.height >= 44 && box.width >= 44);
      if (kind === "500") {
        await mkdir(".arena/quality", { recursive: true });
        await page.screenshot({ path: `.arena/quality/reader-recovery-${width}.png`, fullPage: true });
      }
      await retry.focus();
      await page.keyboard.press("Enter");
      await page.locator(".prose-read").getByText(/These exact words/).waitFor();
      await page.waitForFunction(() => document.activeElement?.id === "main-content");
      assert.equal(requests, 2, "Retry re-fetches only once");
      await page.reload();
      await page.locator(".prose-read").getByText(/These exact words/).waitFor();
      assert.equal(requests, 2, "Successful copy is read locally after reload");
      results.push({ width, lang, kind, status: state, retry: "pass", localReload: "pass" });
    }

    // Leave while the body is pending: returning later must perform a fresh
    // lookup, rather than using the abandoned response as a saved local copy.
    const id = `recovery-late-${width}`;
    let release;
    let requests = 0;
    const held = new Promise(resolve => { release = resolve; });
    await page.route(`**/api/articles/${id}`, async r => {
      requests++;
      if (requests === 1) { await held; await r.fulfill({ json: { doc: { ...doc(id), title: "Abandoned old response" } } }).catch(() => {}); }
      else await r.fulfill({ status: 404, json: {} });
    });
    const requested = page.waitForRequest(`**/api/articles/${id}`);
    await page.goto(`${base}/read/${id}`);
    await requested;
    await page.getByRole("heading", { name: /Opening your text|Đang mở bài đọc/ }).waitFor();
    assert.equal(await page.locator("main").getAttribute("aria-busy"), "true");
    await page.locator("main").getByRole("link", { name: /Back to the library|Về thư viện/ }).click();
    await page.waitForURL(/\/library$/);
    release();
    await page.goto(`${base}/read/${id}`);
    await page.getByRole("heading", { name: expected.missing }).waitFor();
    assert.equal(requests, 2, "Abandoned request was not saved as a local copy");
    assert.ok(!(await page.locator("body").innerText()).includes("Abandoned old response"));
    results.push({ width, lang, kind: "navigate-during-load", result: "pass" });
    await context.close();
    console.log(`PASS ${width}px ${lang}/${theme}: distinct errors, keyboard retry, local reload, pending navigation/cancellation`);
  }

  // Failed retry stays at its result; a deliberate move during a slow retry
  // must not be undone when that request completes.
  {
    const context = await browser.newContext();
    const page = await context.newPage();
    page.on("pageerror", e => errors.push(e.message));
    let release;
    let requests = 0;
    const held = new Promise(resolve => { release = resolve; });
    await page.route("**/api/articles/recovery-focus", async r => {
      if (++requests === 3) await held;
      await r.fulfill({ status: 500, json: {} });
    });
    await page.goto(`${base}/read/recovery-focus`);
    const retry = page.getByRole("button", { name: /^(Try again|Thử lại)$/ });
    await retry.focus();
    await retry.press("Enter");
    await retry.waitFor();
    await page.waitForFunction(() => document.activeElement?.id === "main-content");
    assert.equal(requests, 2);
    await page.keyboard.press("Tab");
    assert.ok(await retry.evaluate(el => el === document.activeElement), "Tab from the result reaches retry again");
    await page.keyboard.press("Enter");
    await page.getByRole("heading", { name: /Opening your text|Đang mở bài đọc/ }).waitFor();
    const link = page.locator("main").getByRole("link", { name: /Back to the library|Về thư viện/ });
    await link.focus();
    release();
    await retry.waitFor();
    assert.ok(await link.evaluate(el => el === document.activeElement), "Slow retry must not steal focus from navigation");
    assert.equal(requests, 3);
    await context.close();
    results.push({ kind: "retry-focus", failedRetry: "pass", preserveDeliberateMove: "pass" });
  }

  // A local background rereading supersedes a still-pending account request.
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on("pageerror", e => errors.push(e.message));
  let release;
  const held = new Promise(resolve => { release = resolve; });
  await page.route("**/api/articles/recovery-replaced", async r => { await held; await r.fulfill({ json: { doc: { ...doc("recovery-replaced"), title: "Stale account reading" } } }).catch(() => {}); });
  const requested = page.waitForRequest("**/api/articles/recovery-replaced");
  await page.goto(`${base}/read/recovery-replaced`);
  await requested;
  await page.evaluate(value => window.dispatchEvent(new CustomEvent("gloss:text-replaced", { detail: value })), { ...doc("recovery-replaced"), title: "New local reading" });
  await page.getByRole("heading", { name: "New local reading", exact: true }).waitFor();
  release();
  await page.waitForTimeout(300);
  assert.equal(await page.getByRole("heading", { name: "Stale account reading", exact: true }).count(), 0);
  await context.close();
  // The ten-second bound is an error, never a false not-found. Browser clock
  // advances only this test; production has no artificial delay.
  {
    const context = await browser.newContext();
    const page = await context.newPage();
    page.on("pageerror", e => errors.push(e.message));
    await page.clock.install();
    let release;
    let requests = 0;
    const held = new Promise(resolve => { release = resolve; });
    await page.route("**/api/articles/recovery-timeout", async r => {
      if (++requests === 1) await held;
      await r.fulfill({ json: { doc: doc("recovery-timeout") } }).catch(() => {});
    });
    const requested = page.waitForRequest("**/api/articles/recovery-timeout");
    await page.goto(`${base}/read/recovery-timeout`);
    await requested;
    await page.clock.fastForward(10_001);
    await page.getByRole("heading", { name: expected.error }).waitFor();
    release();
    await page.getByRole("button", { name: /^(Try again|Thử lại)$/ }).click();
    await page.locator(".prose-read").getByText(/These exact words/).waitFor();
    assert.equal(requests, 2);
    await context.close();
    results.push({ kind: "ten-second-timeout", retry: "pass" });
  }

  // Persistence is best effort: inability to save must not hide a valid copy.
  {
    const context = await browser.newContext();
    await context.addInitScript(() => {
      IDBFactory.prototype.open = () => { throw new Error("test: IndexedDB unavailable"); };
      Storage.prototype.setItem = () => { throw new Error("test: storage unavailable"); };
    });
    const page = await context.newPage();
    page.on("pageerror", e => errors.push(e.message));
    let requests = 0;
    await page.route("**/api/articles/recovery-no-storage", r => { requests++; return r.fulfill({ json: { doc: doc("recovery-no-storage") } }); });
    await page.goto(`${base}/read/recovery-no-storage`);
    await page.locator(".prose-read").getByText(/These exact words/).waitFor();
    await page.reload();
    await page.locator(".prose-read").getByText(/These exact words/).waitFor();
    assert.equal(requests, 2, "A valid copy renders even when it cannot be saved locally");
    await context.close();
    results.push({ kind: "blocked-storage", rendering: "pass" });
  }
  assert.deepEqual(errors, []);
  await mkdir(".arena/quality", { recursive: true });
  await writeFile(".arena/quality/reader-recovery.json", JSON.stringify({ mocked: true, results, replacement: "pass", errors }, null, 2));
  console.log("PASS local replacement, ten-second timeout/retry and unavailable storage; no browser exceptions");
} finally { await browser.close(); }
