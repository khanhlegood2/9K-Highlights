import { DEFAULT_MODEL, type ModelKey } from "./models";
import type { LangPref } from "./lang";
import { PRESETS } from "./theme-presets";

/** Highlighter colours. */
export type Marker = "yellow" | "green" | "blue" | "pink";
export const MARKERS: { key: Marker; label: string; color: string }[] = [
  { key: "yellow", label: "Yellow", color: "#f2c438" },
  { key: "green", label: "Green", color: "#7cc66f" },
  { key: "blue", label: "Blue", color: "#6aa8f0" },
  { key: "pink", label: "Pink", color: "#f084ac" },
];

/**
 * Reading faces. Book and Legible load only when picked, and all four carry a
 * Vietnamese subset: a face that falls back per word is worse than none.
 */
export const FACES: { key: Settings["face"]; label: string; css: string }[] = [
  { key: "serif", label: "Serif", css: "var(--font-serif)" },
  { key: "book", label: "Book", css: "var(--font-book)" },
  { key: "sans", label: "Sans", css: "var(--font-sans)" },
  { key: "legible", label: "Legible", css: "var(--font-legible)" },
];

/** This reader's own five grounds, then the fifty Game9K presets by their slug. */
export type BuiltinTheme = "auto" | "paper" | "sepia" | "snow" | "night" | "ink";
export type ThemeKey = BuiltinTheme | (typeof PRESETS)[number]["key"];

/** Everything a reader can tune. Applied to <html> as data attributes and CSS variables. */
export type Settings = {
  theme: ThemeKey;
  pen: "vermilion" | "cobalt" | "moss" | "graphite";
  face: "serif" | "book" | "sans" | "legible";
  size: number;
  leading: "tight" | "normal" | "loose";
  width: "narrow" | "normal" | "wide";
  align: "left" | "justify";
  paras: "spaced" | "indented";
  marker: Marker;
  length: "short" | "normal" | "long";
  model: ModelKey;
  /**
   * What language the reader answers in, and what language this reader speaks.
   * "auto" follows the question: Vietnamese in, Vietnamese out.
   */
  lang: LangPref;
  /**
   * Let answers look things up on the web: the model gets a search tool and decides when to use it.
   * On by default. (It replaced "web", an opt-in toggle, so older saved settings start on.)
   */
  search: boolean;
  numbers: boolean;
  rail: boolean;
  /** Read aloud. Off by default: when on, a listen button joins the reader's top bar. */
  listen: boolean;
  /**
   * Other readers' highlights, in a column of their own beside the margin and
   * underlined faintly on the page. On by default: a public note is meant to be
   * found. Never on for a reader who turns it off.
   */
  shareMarks: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  theme: "auto",
  pen: "vermilion",
  face: "serif",
  size: 20,
  leading: "normal",
  width: "normal",
  align: "left",
  paras: "spaced",
  marker: "yellow",
  length: "normal",
  model: DEFAULT_MODEL,
  lang: "auto",
  search: true,
  numbers: false,
  rail: true,
  listen: false,
  shareMarks: true,
};

/**
 * Swatch colours for the settings panel. The real palettes live in globals.css
 * and game9k-themes.css; these are only what a swatch draws.
 */
export type ThemeSwatch = {
  key: ThemeKey;
  label: string;
  bg: string;
  fg: string;
  dark: boolean;
  /** The pen this ground draws with, for a swatch's rule. */
  pen?: string;
  /** Which shelf it is on: this reader's five, or a Game9K preset. */
  group: "own" | "game9k";
  /** For a preset, the way it reads, so the grid can be filtered by it. */
  genre?: string;
};

export const THEMES: ThemeSwatch[] = [
  { key: "auto", label: "Auto", bg: "#f6f3ec", fg: "#1d1b18", dark: false, group: "own" },
  { key: "paper", label: "Paper", bg: "#f6f3ec", fg: "#1d1b18", dark: false, group: "own" },
  { key: "sepia", label: "Sepia", bg: "#f1e6cf", fg: "#33281b", dark: false, group: "own" },
  { key: "snow", label: "Snow", bg: "#ffffff", fg: "#141518", dark: false, group: "own" },
  { key: "night", label: "Night", bg: "#151412", fg: "#e9e3d6", dark: true, group: "own" },
  { key: "ink", label: "Ink", bg: "#0f1319", fg: "#e3e8f0", dark: true, group: "own" },
  ...PRESETS.map((p): ThemeSwatch => ({ key: p.key, label: p.label, bg: p.bg, fg: p.fg, pen: p.pen, dark: p.dark, group: "game9k", genre: p.genre })),
];

/** "Auto" means whatever the system is set to; everything else stands for itself. */
export function isDarkTheme(theme: ThemeKey): boolean {
  if (theme === "auto") return false;
  return THEMES.find((t) => t.key === theme)?.dark ?? false;
}

export const PENS: { key: Settings["pen"]; label: string; light: string; dark: string }[] = [
  { key: "vermilion", label: "Vermilion", light: "#c1401b", dark: "#ef7a50" },
  { key: "cobalt", label: "Cobalt", light: "#2c58c9", dark: "#86a8ff" },
  { key: "moss", label: "Moss", light: "#3b7a3d", dark: "#8fc68c" },
  { key: "graphite", label: "Graphite", light: "#4b4a47", dark: "#cfc9bd" },
];

export const LEADING: Record<Settings["leading"], number> = { tight: 1.5, normal: 1.64, loose: 1.82 };
export const MEASURE: Record<Settings["width"], number> = { narrow: 28, normal: 32, wide: 37 };
export const LENGTH_WORDS: Record<Settings["length"], number> = { short: 50, normal: 90, long: 180 };

export const SETTINGS_KEY = "gloss:settings";

export function resolveTheme(theme: ThemeKey): Exclude<ThemeKey, "auto"> {
  if (theme !== "auto") return theme;
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches ? "night" : "paper";
}

export function applySettings(s: Settings) {
  const el = document.documentElement;
  const theme = resolveTheme(s.theme);
  el.dataset.theme = theme;
  // A preset carries its own color-scheme in the stylesheet; this keeps the
  // scrollbar and the native controls in step for the built-in grounds too.
  // Left unset for "auto", so the browser follows the system on its own.
  if (s.theme === "auto") el.style.removeProperty("color-scheme");
  else el.style.colorScheme = THEMES.find((t) => t.key === theme)?.dark ? "dark" : "light";
  el.dataset.pen = s.pen;
  el.dataset.face = s.face;
  el.dataset.align = s.align;
  el.dataset.paras = s.paras;
  el.style.setProperty("--read-size", `${s.size}px`);
  el.style.setProperty("--leading", String(LEADING[s.leading]));
  el.style.setProperty("--measure-k", String(MEASURE[s.width]));

  // The browser's own chrome follows the paper, including on the fifty presets,
  // which the static themeColor in app/layout.tsx cannot know about.
  const paper = THEMES.find((t) => t.key === theme);
  if (paper) {
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "theme-color");
      document.head.appendChild(meta);
    }
    meta.setAttribute("content", paper.bg);
  }
}

/** The dark grounds, as an array literal for the boot script. */
const DARK_KEYS = JSON.stringify(THEMES.filter((t) => t.dark).map((t) => t.key));

/**
 * The same thing as applySettings, as an inline script for <head>, so the first
 * paint already has the reader's theme, pen and type. Kept in sync by hand.
 *
 * It knows which grounds are dark, because a preset is not called "night": the
 * browser chrome and the scrollbar must not flash light before React arrives.
 */
export const BOOT_SCRIPT =
  `try{var s=JSON.parse(localStorage.getItem("${SETTINGS_KEY}")||"{}"),e=document.documentElement,D=${DARK_KEYS};` +
  `var t=s.theme||"auto";if(t==="auto")t=matchMedia("(prefers-color-scheme: dark)").matches?"night":"paper";` +
  `e.dataset.theme=t;if(D.indexOf(t)>=0)e.style.colorScheme="dark";` +
  `e.dataset.pen=s.pen||"vermilion";e.dataset.face=s.face||"serif";e.dataset.align=s.align||"left";e.dataset.paras=s.paras||"spaced";` +
  `if(s.size)e.style.setProperty("--read-size",s.size+"px");` +
  // The document's language, set before React so screen readers and the browser's
  // own word-breaking get it right from the first paint.
  `e.lang=s.lang==="vi"?"vi":s.lang==="en"?"en":(navigator.language||"en").toLowerCase().indexOf("vi")===0?"vi":"en";` +
  `var L={tight:1.5,normal:1.64,loose:1.82},M={narrow:28,normal:32,wide:37};` +
  `if(s.leading)e.style.setProperty("--leading",L[s.leading]);if(s.width)e.style.setProperty("--measure-k",M[s.width]);var d=localStorage.getItem("gloss:v1")||"",p=localStorage.getItem("gloss:library")||"";if(/"(highlights|progress)":\\{"|"library":\\[\\{/.test(d)||/"hiddenSamples":\\["/.test(p))e.dataset.returning="1"}catch(x){}`;
