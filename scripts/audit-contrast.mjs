/** Computed-color token audit, not a full WCAG/visual audit. Typography, alpha
 * overlays, disabled controls, images and actual composited components still
 * require inspection. Every listed pair is used for normal-size text and gates. */
import { chromium } from "playwright";
import { mkdir, readFile, writeFile } from "node:fs/promises";
const args = Object.fromEntries(process.argv.slice(2).map(s => s.replace(/^--/, "").split("=")));
const base = args.url || process.env.TEST_BASE_URL || "http://localhost:3100";
const css = await readFile("app/game9k-themes.css", "utf8");
const themes = [...new Set(["paper", "sepia", "snow", "night", "ink", ...[...css.matchAll(/\[data-theme="([^"]+)"\]/g)].map(m => m[1])])];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: process.env.CHROMIUM_PATH ? ["--no-sandbox"] : [] });
let results;
try {
  // No React effect may overwrite the theme being measured. evaluate() still
  // reads real browser-resolved CSS, including color-mix and CSS variables.
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  await page.goto(base + "/read/gen-1");
  results = await page.evaluate(themes => {
    const root = document.documentElement;
    const probe = document.createElement("span"); root.append(probe);
    const canvas = document.createElement("canvas"); canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const color = token => { if (!getComputedStyle(root).getPropertyValue(token).trim()) throw new Error(`Missing token ${token} in ${root.dataset.theme}`); probe.style.color = `var(${token})`; const value = getComputedStyle(probe).color; ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = value; ctx.fillRect(0, 0, 1, 1); return { value, rgba: [...ctx.getImageData(0, 0, 1, 1).data] }; };
    const luminance = rgb => rgb.slice(0, 3).map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
    const contrast = (fg, bg) => { const rgb = fg.slice(0, 3).map((v, i) => v * fg[3] / 255 + bg[i] * (1 - fg[3] / 255)); const a = luminance(rgb), b = luminance(bg); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); };
    const out = [];
    for (const theme of themes) {
      root.dataset.theme = theme;
      for (const pen of ["vermilion", "cobalt", "moss", "graphite"]) {
        root.dataset.pen = pen;
        const pairs = [];
        for (const bg of ["--bg", "--bg-raised", "--bg-sunk", "--bg-pill"]) for (const fg of ["--ink", "--ink-2", "--ink-3", "--ink-4", "--rubric-text"]) pairs.push([fg, bg]);
        for (const bg of ["--lens-bg", "--lens-hover"]) for (const fg of ["--lens-fg", "--lens-mute"]) pairs.push([fg, bg]);
        for (const [fg, bg] of pairs) { const front = color(fg), back = color(bg); if (back.rgba[3] !== 255) throw new Error(`Non-opaque surface ${bg}`); out.push({ theme, pen, fg, bg, ratio: contrast(front.rgba, back.rgba), foreground: front.value, background: back.value }); }
      }
    }
    probe.remove(); return out;
  }, themes);
} finally { await browser.close(); }
const failures = results.filter(r => r.ratio < 4.5);
const summary = { themes: themes.length, pens: 4, pairs: results.length, failures: failures.length, minimum: Math.min(...results.map(r => r.ratio)) };
console.log(summary);
for (const row of failures.slice(0, 20)) console.log(`FAIL ${row.theme}/${row.pen} ${row.fg} on ${row.bg}: ${row.ratio.toFixed(2)}:1`);
const out = args.out || ".arena/quality/contrast-audit.json";
await mkdir(".arena/quality", { recursive: true });
await writeFile(out, JSON.stringify({ kind: "computed token pairs only; not a WCAG certification", summary, failures }, null, 2));
if (failures.length) process.exitCode = 1;
