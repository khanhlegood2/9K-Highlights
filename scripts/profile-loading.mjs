/** Cold synthetic diagnostic, not field Web Vitals or a Lighthouse score.
 * CHROMIUM_PATH=... npm run profile:loading -- --runs=3 --out=.arena/quality/loading.json
 * Run sequentially with no other browser/build workload. */
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
const args = Object.fromEntries(process.argv.slice(2).map(s => s.replace(/^--/, "").split("=")));
const base = args.url || "http://localhost:3100";
const runs = Math.max(1, Math.min(10, Number(args.runs) || 3));
const routes = (args.routes || "/,/library,/read/gen-1").split(",");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: process.env.CHROMIUM_PATH ? ["--no-sandbox"] : [] });
const results = [];
try {
  for (let run = 1; run <= runs; run++) for (const route of routes) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    const session = await context.newCDPSession(page);
    const network = new Map();
    session.on("Network.responseReceived", e => network.set(e.requestId, { url: e.response.url, type: e.type, status: e.response.status }));
    session.on("Network.loadingFinished", e => { const hit = network.get(e.requestId); if (hit) hit.bytes = e.encodedDataLength; });
    await session.send("Network.enable");
    await session.send("Network.setCacheDisabled", { cacheDisabled: true });
    await session.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 90000 });
    await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await page.addInitScript(() => {
      const selector = el => el ? el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).slice(0, 4).join(".") : "") : null;
      window.__loadingProfile = { lcp: [], cls: 0, longTasks: [] };
      new PerformanceObserver(list => { for (const e of list.getEntries()) window.__loadingProfile.lcp.push({ at: e.startTime, size: e.size, selector: selector(e.element), text: e.element?.textContent?.trim().slice(0, 100), url: e.url }); }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver(list => { for (const e of list.getEntries()) if (!e.hadRecentInput) window.__loadingProfile.cls += e.value; }).observe({ type: "layout-shift", buffered: true });
      new PerformanceObserver(list => { for (const e of list.getEntries()) window.__loadingProfile.longTasks.push({ at: e.startTime, duration: e.duration }); }).observe({ type: "longtask", buffered: true });
    });
    const response = await page.goto(base + route, { waitUntil: "load" });
    await page.waitForTimeout(2500);
    const data = await page.evaluate(() => ({ fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null, ...window.__loadingProfile }));
    const scripts = [...network.values()].filter(e => e.type === "Script");
    const result = { run, route, status: response.status(), ...data, scriptBytes: scripts.reduce((n, e) => n + (e.bytes || 0), 0), scripts: scripts.length, requests: network.size };
    results.push(result);
    console.log(JSON.stringify({ run, route, fcp: data.fcp, lcp: data.lcp.at(-1), cls: data.cls, scriptBytes: result.scriptBytes }));
    await context.close();
  }
} finally { await browser.close(); }
const median = values => { const sorted = values.slice().sort((a, b) => a - b); return sorted[Math.floor(sorted.length / 2)]; };
const summary = routes.map(route => { const rows = results.filter(r => r.route === route); return { route, fcp: median(rows.map(r => r.fcp)), lcp: median(rows.map(r => r.lcp.at(-1)?.at ?? 0)), cls: median(rows.map(r => r.cls)), scriptBytes: median(rows.map(r => r.scriptBytes)) }; });
const out = args.out || ".arena/quality/loading-profile.json";
await mkdir(dirname(out), { recursive: true });
await writeFile(out, JSON.stringify({ environment: { base, viewport: "390x844", cpu: 4, latency: 150, downloadBytesPerSecond: 200000, cache: "disabled; fresh context per route", note: "Record build/font environment separately; CDP encoded bytes include response overhead and prefetched/deferred scripts." }, summary, results }, null, 2));
console.table(summary);
