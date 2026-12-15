/**
 * Fold the Game9K theme presets into the ground this reader already has.
 *
 * The presets come from khanhlx6/hallmark-designai (MIT), served over MCP at
 * game9k-theme.vercel.app/mcp and exported by its `export_9k_highlights_themes`
 * tool. Their converter targets an older set of variables than app/globals.css
 * uses now: fonts land in --font-serif instead of --nf-serif, so the reader's
 * chosen face would be overwritten, and there is no pen at all. So this script
 * takes their papers and inks and builds the rest here, from both.
 *
 *   node scripts/build-themes.mjs
 *
 * It writes:
 *   lib/theme-presets.ts    what a swatch shows and what the boot script needs
 *   app/game9k-themes.css   only the values: one block per ground, imported by globals.css
 */

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const presets = JSON.parse(readFileSync(join(root, "scripts/game9k-presets.json"), "utf8"));

/**
 * This reader already has grounds under these names, and they are the reader's
 * own: a theme called `ink` would either replace the built-in one or be
 * unreachable. So the incoming one is renamed, not the shipped one.
 */
const RENAMED = { ink: { key: "inkshed", label: "Inkshed" } };

/** Where the presets came from, so a later reader can re-pull them. */
const SOURCE = {
  repo: "https://github.com/khanhlx6/hallmark-designai",
  mcp: "https://game9k-theme.vercel.app/mcp",
  file: "src/lib/theme/presets.generated.ts",
};

// ---------------------------------------------------------------- colour math

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const srgb = (c) => {
  const v = clamp01(c);
  return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
};
const linear = (c) => {
  const v = clamp01(c);
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
};

/** oklch(L% C H) to {r,g,b} in 0..1. A slash-tail alpha is dropped: a ground is opaque. */
function oklchToRgb(input, fallback = "#f6f3ec") {
  const m = /oklch\(\s*([\d.]+)%?\s+([\d.]+)\s+([\d.]+)/i.exec(input ?? "");
  if (!m) return hexToRgb(fallback);
  const L = Number(m[1]) / 100;
  const C = Number(m[2]);
  const H = (Number(m[3]) * Math.PI) / 180;
  const a = C * Math.cos(H);
  const b = C * Math.sin(H);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ * l_ * l_;
  const mm = m_ * m_ * m_;
  const s = s_ * s_ * s_;
  return {
    r: srgb(4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s),
    g: srgb(-1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s),
    b: srgb(-0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s),
  };
}

function hexToRgb(hex) {
  const h = hex.replace("#", "");
  const n = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  return { r: parseInt(n.slice(0, 2), 16) / 255, g: parseInt(n.slice(2, 4), 16) / 255, b: parseInt(n.slice(4, 6), 16) / 255 };
}

const toHex = ({ r, g, b }) =>
  "#" +
  [r, g, b]
    .map((x) =>
      Math.round(clamp01(x) * 255)
        .toString(16)
        .padStart(2, "0")
    )
    .join("");

/** t of the way from a to b, in sRGB. Fine for the small steps a ground needs. */
const mix = (a, b, t) => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t });

const luminance = ({ r, g, b }) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
const contrast = (a, b) => {
  const [hi, lo] = luminance(a) > luminance(b) ? [a, b] : [b, a];
  return (luminance(hi) + 0.05) / (luminance(lo) + 0.05);
};

/**
 * `color`, pushed away from `ground` until it reaches `target`, by bisection.
 * Returns it untouched when it already reads: a preset's own muted tone is
 * usually the better colour, and only a failing one needs help.
 */
function ensure(color, ground, target) {
  if (contrast(color, ground) >= target) return color;
  const away = luminance(ground) > 0.18 ? { r: 0.04, g: 0.04, b: 0.045 } : { r: 1, g: 1, b: 1 };
  if (contrast(away, ground) < target) throw new Error(`no colour reaches ${target}:1 on ${toHex(ground)}`);
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (contrast(mix(color, away, mid), ground) >= target) hi = mid;
    else lo = mid;
  }
  return mix(color, away, hi);
}

/** Validate the *serialized* color on every surface, not just base paper.
 * 4.6 gives rounding headroom over the normal-text 4.5:1 floor. */
function ensureSurfaces(color, surfaces, target = 4.6) {
  const grounds = surfaces.map(c => hexToRgb(toHex(c)));
  const worst = c => Math.min(...grounds.map(bg => contrast(c, bg)));
  let candidate = color;
  for (let i = 0; i < 8; i++) {
    candidate = grounds.reduce((c, bg) => ensure(c, bg, target), candidate);
    const serialized = hexToRgb(toHex(candidate));
    if (worst(serialized) >= 4.5) return serialized;
  }
  throw new Error(`Serialized text fails on its surfaces: ${worst(candidate)}`);
}

// ------------------------------------------------------------------- grounds

/**
 * One preset as a set of variables.
 *
 * The ledger rules: a ground gives a paper, an ink, and a paper one step up for
 * cards. Everything else is mixed from those two, so a preset with only four
 * colours still yields a complete ground.
 */
function ground(p) {
  const paper = oklchToRgb(p.paper);
  const ink = oklchToRgb(p.ink, "#1d1b18");
  const dark = luminance(paper) < luminance(ink);

  const bg = paper;
  const fg = ink;
  const bgRaised = dark ? mix(bg, fg, 0.055) : mix(bg, { r: 1, g: 1, b: 1 }, 0.55);
  const bgSunk = dark ? mix(bg, fg, 0.085) : mix(bg, fg, 0.058);
  const bgPill = dark ? mix(bg, fg, 0.16) : mix(bg, { r: 1, g: 1, b: 1 }, 0.8);

  // Three levels of quiet. The preset's own second ink and muted tone lead,
  // since they are the design; each is only pushed if it fails to read.
  const ink2 = ensure(oklchToRgb(p.ink2 ?? p.ink), bg, 7);
  const surfaces = [bg, bgRaised, bgSunk, bgPill];
  const ink3 = ensureSurfaces(oklchToRgb(p.muted ?? p.ink), surfaces, 5);
  // ink-4 is used for attribution, timestamps and hints, not just decoration.
  const ink4 = ensureSurfaces(mix(bg, fg, 0.5), surfaces);

  const rule = dark ? mix(fg, bg, 0.87) : mix(fg, bg, 0.88);
  const ruleStrong = dark ? mix(fg, bg, 0.75) : mix(fg, bg, 0.78);

  // The lens is the ground inverted: a dark card on paper, a light one at night.
  // It is the ink, exactly as the built-in grounds do it.
  const lensBg = fg;
  const lensFg = dark ? mix(bg, fg, 0.02) : mix(bg, fg, 0.04);
  const lensHover = mix(lensBg, lensFg, 0.13);
  const lensMute = ensureSurfaces(mix(lensBg, lensFg, 0.58), [lensBg, lensHover]);

  // The pen: the preset's accent, pressed until it reads. Both tones are made,
  // because the reader can switch between light and dark faces, and the pen
  // has to read on each. It replaces the vermilion pen only: cobalt, moss and
  // graphite stay the reader's, so the swatches in Settings still do something
  // on a preset ground.
  const accent = oklchToRgb(p.accent, dark ? "#ef7a50" : "#c1401b");
  const lightPaper = { r: 0.965, g: 0.953, b: 0.925 };
  const darkPaper = { r: 0.082, g: 0.075, b: 0.071 };
  const penL = ensure(accent, lightPaper, 4.5);
  const penLText = ensure(mix(penL, { r: 0.1, g: 0.05, b: 0.03 }, 0.1), lightPaper, 4.5);
  const penD = ensure(accent, darkPaper, 4.5);
  const penDText = ensure(mix(penD, { r: 1, g: 1, b: 1 }, 0.1), darkPaper, 4.5);

  // A ground with unreadable text is not a theme, it is a bug. Fail the build.
  const must = [
    ["ink on paper", contrast(fg, bg), 7],
    ["ink-2 on paper", contrast(ink2, bg), 7],
    ["ink-3 on paper", contrast(ink3, bg), 4.5],
    ["pen on light paper", contrast(penL, lightPaper), 4.5],
    ["pen on dark paper", contrast(penD, darkPaper), 4.5],
    ["lens text", contrast(lensFg, lensBg), 7],
    ...[fg, ink2, ink3, ink4].flatMap((color, i) => surfaces.map(bg =>
      [`serialized ink level ${i + 1} on surface`, contrast(hexToRgb(toHex(color)), hexToRgb(toHex(bg))), 4.5]
    )),
  ];
  for (const [what, got, least] of must) {
    if (got < least) throw new Error(`${p.slug}: ${what} is ${got.toFixed(2)}:1, needs ${least}:1`);
  }

  const shadowInk = dark ? { r: 0, g: 0, b: 0 } : mix(fg, bg, 0.3);
  const s = [shadowInk.r, shadowInk.g, shadowInk.b].map((x) => Math.round(x * 255)).join(" ");
  const grain = p.genre === "editorial" ? (dark ? 0.038 : 0.048) : p.genre === "modern-minimal" ? 0.02 : 0.035;

  return {
    dark,
    vars: {
      "--bg": toHex(bg),
      "--bg-raised": toHex(bgRaised),
      "--bg-sunk": toHex(bgSunk),
      "--bg-pill": toHex(bgPill),
      "--ink": toHex(fg),
      "--ink-2": toHex(ink2),
      "--ink-3": toHex(ink3),
      "--ink-4": toHex(ink4),
      "--rule": toHex(rule),
      "--rule-strong": toHex(ruleStrong),
      "--hl": dark ? "rgb(240 196 70 / 0.2)" : "rgb(242 196 56 / 0.46)",
      "--hl-strong": dark ? "rgb(240 196 70 / 0.34)" : "rgb(242 196 56 / 0.7)",
      ...(dark ? { "--hl-a": "24%", "--hl-a-strong": "38%", "--key-a": "19%" } : {}),
      "--lens-bg": toHex(lensBg),
      "--lens-fg": toHex(lensFg),
      "--lens-mute": toHex(lensMute),
      "--lens-hover": toHex(lensHover),
      "--shadow-pop": dark
        ? "0 1px 1px rgb(0 0 0 / 0.3), 0 18px 44px -14px rgb(0 0 0 / 0.65), 0 3px 8px -3px rgb(0 0 0 / 0.4)"
        : `0 1px 1px rgb(${s} / 0.04), 0 14px 36px -14px rgb(${s} / 0.3), 0 3px 8px -3px rgb(${s} / 0.1)`,
      "--shadow-card": dark
        ? "0 1px 1px rgb(0 0 0 / 0.25), 0 12px 30px -16px rgb(0 0 0 / 0.6)"
        : `0 1px 1px rgb(${s} / 0.03), 0 10px 26px -16px rgb(${s} / 0.24)`,
      "--grain-opacity": String(grain),
      "--good": dark ? "#79b98a" : "#3f7d4e",
      "--rubric": dark ? "var(--pen-d)" : "var(--pen-l)",
      "--rubric-text": dark ? "var(--pen-d-text)" : "var(--pen-l-text)",
      "color-scheme": dark ? "dark" : "light",
    },
    textPens: Object.fromEntries(Object.entries({
      vermilion: dark ? penDText : penLText,
      cobalt: hexToRgb(dark ? "#9bb7ff" : "#234cb4"),
      moss: hexToRgb(dark ? "#a2d29f" : "#316934"),
      graphite: hexToRgb(dark ? "#ddd7cb" : "#3a3936"),
    }).flatMap(([name, color]) => {
      const readable = toHex(ensureSurfaces(color, surfaces));
      // Keep the stylesheet small: emit only genuinely corrected pen tones.
      return readable === toHex(color) ? [] : [[name, readable]];
    })),
    pens: {
      "--pen-l": toHex(penL),
      "--pen-l-text": toHex(penLText),
      "--pen-d": toHex(penD),
      "--pen-d-text": toHex(penDText),
    },
    swatch: { bg: toHex(bg), fg: toHex(fg), pen: toHex(dark ? penD : penL), dark },
  };
}

/**
 * A Game9K theme names its own heads. This reader cannot take every one of them:
 * the Bible is read in Vietnamese and 33 of the catalog's 72 faces ship no
 * Vietnamese subset, so those words would fall back to Times. A preset therefore
 * keeps its *kind* of letter, and the kind is mapped onto a face that carries
 * Vietnamese. Nine of the twelve classes are served whole; rounded-sans and
 * pixel have no such face anywhere, and fall back to the page's own display face.
 * The full reasoning, and the specimen the faces were chosen on, is in
 * design/type-specimen.html and lib/theme-display.ts.
 */
const DISPLAY_FACE = {
  "roman-serif":         { face: "vollkorn", weight: 600, tracking: "-0.015em" },
  "high-contrast-serif": { face: "prata",    weight: 400, tracking: "-0.012em" },
  "slab-serif":          { face: "bitter",   weight: 600, tracking: "-0.02em" },
  "grotesk-sans":        { face: "hanken",   weight: 600, tracking: "-0.025em" },
  "grotesk-heavy":       { face: "archivo",  weight: 700, tracking: "-0.03em" },
  "geometric-sans":      { face: "manrope",  weight: 700, tracking: "-0.025em" },
  "display-condensed":   { face: "oswald",   weight: 600, tracking: "-0.01em" },
  "display-heavy":       { face: "archivo",  weight: 800, tracking: "-0.03em" },
  "mono":                { face: "plexmono", weight: 500, tracking: "-0.02em" },
  "blackletter":         { face: "grenze",   weight: 600, tracking: "0em" },
  "rounded-sans":        { face: null,       weight: 600, tracking: "-0.025em" },
  "pixel":               { face: null,       weight: 600, tracking: "-0.025em" },
};

/** The custom properties one preset's heads take. */
const displayVars = (p) => {
  const rule = DISPLAY_FACE[p.display?.class];
  if (!rule) return {};
  const vars = {
    "--disp-weight": String(rule.weight),
    "--disp-tracking": rule.tracking,
  };
  // No face named: the preset keeps the page's own display face, which is the
  // honest outcome. lib/theme-display.ts says why on the page.
  if (rule.face) vars["--font-display"] = `var(--nf-${rule.face})`;
  return vars;
};

const slugOf = (p) => RENAMED[p.slug]?.key ?? p.slug;
const built = presets.map((p) => ({ p, key: slugOf(p), g: ground(p) }));

const css = (vars, indent = "  ") =>
  Object.entries(vars)
    .map(([k, v]) => `${indent}${k}: ${v};`)
    .join("\n");

// --------------------------------------------------------------------- files

const groundCss = built
  .map(
    ({ p, key, g }) =>
      `/* ${RENAMED[p.slug]?.label ?? p.name}: ${p.genre}, ${p.band} paper.\n   Heads: ${p.display?.class ?? "—"} (${p.display?.face ?? "—"} in the catalog) -> ${DISPLAY_FACE[p.display?.class]?.face ?? "the page's own display face"}. */\n[data-theme="${key}"] {\n${css({ ...g.vars, ...displayVars(p) }, "  ")}\n}\n\n/* Its accent as the default pen. Text tones below adapt to every surface. */\n[data-theme="${key}"][data-pen="vermilion"] {\n${css(g.pens, "  ")}\n}\n\n${Object.entries(g.textPens).map(([pen, color]) => `[data-theme="${key}"][data-pen="${pen}"] { --rubric-text: ${color}; }`).join("\n")}`
  )
  .join("\n\n");

writeFileSync(
  join(root, "app/game9k-themes.css"),
  `/* Generated by scripts/build-themes.mjs from ${SOURCE.repo} (${SOURCE.file}). Do not edit.
   Imported after the five built-in grounds. The one preset that shares a name
   with a built-in (ink) is written as inkshed instead, so the reader's own ink
   keeps its name. */

${groundCss}
`
);

const presetsTs = `/**
 * The Game9K theme presets, as this reader uses them.
 *
 * Generated by scripts/build-themes.mjs from ${SOURCE.repo}
 * (MIT), via the theme server at ${SOURCE.mcp}. Do not edit: change the
 * presets and re-run the script.
 *
 * Their paper and ink are kept, because that is what a theme is. The pen, the
 * lens and every neutral are derived for this reader by the script, so the
 * stylesheet keeps its own variable names.
 *
 * Their faces are not kept as strings. A Game9K theme names its own heads, but
 * 33 of the catalog's 72 faces ship no Vietnamese subset, and the Bible is read
 * in Vietnamese here. A preset keeps its *kind* of letter instead: the catalog's
 * display class is mapped onto a face that carries Vietnamese, and that class
 * is in the stylesheet along with the colours.
 */

export type Preset = {
  /** The slug and the value of <html data-theme>. */
  key: string;
  label: string;
  genre: "editorial" | "modern-minimal" | "atmospheric" | "playful";
  dark: boolean;
  /** For a swatch: the paper, the ink, and the pen rule drawn under it. */
  bg: string;
  fg: string;
  pen: string;
  /** The preset's own font URLs, as the catalog publishes them. This reader sets
   *  none of them directly: a face must carry Vietnamese. displayClass is what
   *  it uses instead, and lib/theme-display.ts maps the class onto a face. */
  fonts: string[];
  /** The catalog's own header block: a display class and the face it names. */
  displayClass: string;
  displayFace: string;
};

/**
 * The catalog's display classes, and the face each is set in here.
 *
 * A preset names its own heads, but 33 of the catalog's 72 faces ship no
 * Vietnamese subset and the Bible is read in Vietnamese here. So a class maps
 * onto a face that does — and nine of the twelve are served whole. The two with
 * no face at all (rounded-sans, pixel) keep the page's own display face, which
 * components/ui/ThemeGrid.tsx says in the settings rather than hides.
 *
 * Generated from the same table that writes the stylesheet, so the two cannot
 * disagree. The reasoning and the specimen are in design/type-specimen.html.
 */
export type DisplayClass = ${Object.keys(DISPLAY_FACE).map((k) => JSON.stringify(k)).join("\n  | ")};

export const CLASS_FACE: Record<DisplayClass, { face: string | null; weight: number; tracking: string }> = ${JSON.stringify(
  DISPLAY_FACE,
  null,
  2
).replace(/"(\w[\w-]*)":/g, '"$1":')};

/** The classes no free face can serve in Vietnamese. */
export const DEAD_CLASSES = new Set<DisplayClass>(
  (Object.keys(CLASS_FACE) as DisplayClass[]).filter((c) => !CLASS_FACE[c].face)
);

export const PRESETS: Preset[] = ${JSON.stringify(
  built.map(({ p, key, g }) => ({
    key,
    label: RENAMED[p.slug]?.label ?? p.name,
    genre: p.genre,
    dark: g.dark,
    bg: g.swatch.bg,
    fg: g.swatch.fg,
    pen: g.swatch.pen,
    fonts: p.fontUrls,
    displayClass: p.display?.class ?? "",
    displayFace: p.display?.face ?? "",
  })),
  null,
  2
)};
`;

writeFileSync(join(root, "lib/theme-presets.ts"), presetsTs);

// The photograph rule in app/globals.css names the dark grounds by hand. Print
// the current list so a preset added upstream is not left undimmed.
const darks = built.filter(({ g }) => g.dark).map(({ key }) => key);
console.log(`\ndark grounds for app/globals.css if it ever needs a list again:\n${darks.join(", ")}`);

const darkCount = built.filter(({ g }) => g.dark).length;
console.log(`${built.length} presets: ${built.length - darkCount} light, ${darkCount} dark`);
console.log("wrote app/game9k-themes.css and lib/theme-presets.ts");
