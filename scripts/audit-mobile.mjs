/** Repeatable project guard, not a Hallmark/Lighthouse certification.
 * npm run audit:mobile -- --url=http://localhost:3100
 * npx playwright install chromium (once), or set CHROMIUM_PATH and LD_LIBRARY_PATH.
 * Optional output stays ignored: .arena/quality/ . */
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";

const args = Object.fromEntries(process.argv.slice(2).map((s) => s.replace(/^--/, "").split("=")));
const base = args.url ?? "http://localhost:3100";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: process.env.CHROMIUM_PATH ? ["--no-sandbox", "--disable-dev-shm-usage"] : [],
});
const routes = ["/", "/library", "/bible", "/read/gen-1", "/read/ada-lovelace", "/extension"];
const widths = [320, 360, 390, 768, 1440]; // phones are measured first, never an afterthought
const results = [];
try {
  for (const width of widths) {
    for (const route of routes) {
      const context = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 1024 }, isMobile: width < 768, hasTouch: width < 768, reducedMotion: "reduce" });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      // A slow optional service must not keep the primary reading surface blank.
      await page.route(/\/api\/(key|shared|publications)(\/|\?|$)/, async (r) => {
        await new Promise((resolve) => setTimeout(resolve, 800));
        await r.fulfill({ status: 503, contentType: "application/json", body: '{"error":"audit: optional service offline"}' }).catch(() => {});
      });
      const started = Date.now();
      const response = await page.goto(base + route, { waitUntil: "domcontentloaded" });
      await page.locator("main h1").first().waitFor({ state: "visible", timeout: 10_000 });
      const primaryMs = Date.now() - started;
      await page.waitForTimeout(1100);
      const evidence = await page.evaluate(() => {
        const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && s.visibility !== "hidden" && s.display !== "none"; };
        // Inline article/metadata links are not standalone touch controls (WCAG exception).
        const controls = [...document.querySelectorAll('button:not(:disabled), nav a, .chapter-details summary, input:not([type=hidden]), select, [role=tab], [role=radio]')].filter(visible).filter(e => !e.closest('[aria-hidden=true], .prose-read'));
        const targets = controls.filter((e) => { const r = e.getBoundingClientRect(); return r.width >= 43.5 && r.height >= 43.5; });
        const named = controls.filter((e) => e.getAttribute("aria-label") || e.getAttribute("aria-labelledby") || e.getAttribute("title") || e.textContent.trim() || e.labels?.length || e.getAttribute("placeholder"));
        const small = controls.filter(e => !targets.includes(e)).map(e => ({ label: (e.getAttribute('aria-label') || e.textContent.trim()).slice(0, 55), width: Math.round(e.getBoundingClientRect().width), height: Math.round(e.getBoundingClientRect().height) }));
        const moving = document.getAnimations().filter(a => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity).length;
        return { overflow: document.documentElement.scrollWidth > innerWidth + 1, controls: controls.length, targets: targets.length, named: named.length, small, moving, main: Boolean(document.querySelector('main')), title: document.querySelector('main h1')?.textContent?.trim(), skipLink: Boolean(document.querySelector('a[href="#main-content"]')) };
      });
      const mobile = width < 768;
      const categories = {
        layout: evidence.overflow ? 0 : 25,
        targets: !mobile || !evidence.controls ? 25 : Math.round(25 * evidence.targets / evidence.controls),
        names: !evidence.controls ? 15 : Math.round(15 * evidence.named / evidence.controls),
        content: response?.status() === 200 && evidence.main && evidence.title ? 15 : 0,
        resilience: errors.length ? 0 : 10,
        motionAndKeyboard: evidence.moving === 0 && evidence.skipLink ? 10 : 0,
      };
      const score = Object.values(categories).reduce((a, b) => a + b, 0);
      const blockers = [evidence.overflow && "horizontal overflow", errors.length && "browser exception", response?.status() !== 200 && `HTTP ${response?.status()}`].filter(Boolean);
      const result = { route, width, score, categories, primaryMs, ...evidence, errors, blockers };
      results.push(result);
      console.log(`${blockers.length || score < 85 ? "FAIL" : score < 95 ? "WARN" : "PASS"} ${String(score).padStart(3)}/100 ${width}px ${route}${blockers.length ? ' — ' + blockers.join(', ') : ''}`);
      await context.close();
    }
  }
} finally { await browser.close(); }
await mkdir(".arena/quality", { recursive: true });
await writeFile(".arena/quality/mobile-audit.json", JSON.stringify({ kind: "project heuristic; manual visual review still required", base, measuredAt: new Date().toISOString(), results }, null, 2));
const weakest = Math.min(...results.map(r => r.score));
console.log(`\nWeakest tested surface: ${weakest}/100. Visual hierarchy, contrast and real-device keyboard still require human review.`);
if (results.some(r => r.blockers.length || r.score < 85)) process.exitCode = 1;
