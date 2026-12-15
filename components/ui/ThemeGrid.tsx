"use client";

import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { Check } from "lucide-react";
import { THEMES, type ThemeKey } from "@/lib/settings";
import { PRESETS } from "@/lib/theme-presets";
import { CLASS_FACE, DEAD_CLASSES, type DisplayClass } from "@/lib/theme-display";
import { useLang, useStore } from "@/lib/store";
import { t } from "@/lib/strings";

/** The fifty Game9K presets, by the way they read rather than by name. */
const GENRES = ["all", "editorial", "modern-minimal", "atmospheric", "playful"] as const;
type Genre = (typeof GENRES)[number];

const GENRE_LABEL: Record<Genre, { en: string; vi: string }> = {
  all: { en: "All", vi: "Tất cả" },
  editorial: { en: "Editorial", vi: "Ấn phẩm" },
  "modern-minimal": { en: "Minimal", vi: "Tối giản" },
  atmospheric: { en: "Atmospheric", vi: "Không khí" },
  playful: { en: "Playful", vi: "Vui" },
};

const OTHERS = THEMES.filter((x) => x.group === "game9k");

/** A preset's heads, as the generated stylesheet sets them — for the swatch only. */
function displayFaceOf(key: ThemeKey): string | undefined {
  const cls = PRESETS.find((p) => p.key === key)?.displayClass as DisplayClass | undefined;
  const face = cls ? CLASS_FACE[cls]?.face : null;
  return face ? `var(--nf-${face})` : undefined;
}
const OWN = THEMES.filter((x) => x.group === "own");

/**
 * A tiny page rather than a colour chip: the paper, two lines of ink, and the
 * pen rule under the first. At 33 themes a grid of swatches is unreadable, so
 * each one has to show the thing that makes it different.
 */
function Page({ bg, fg, pen, on, face }: { bg: string; fg: string; pen: string; on: boolean; face?: string }) {
  return (
    <span
      className={`relative flex h-[46px] w-full flex-col justify-center gap-[5px] overflow-hidden rounded-[9px] px-2 shadow-[inset_0_0_0_1px_rgb(128_128_128/0.26)] outline-offset-2 transition-[outline-color] ${
        on ? "outline-2 outline-[var(--ink)] [outline-style:solid]" : "outline-2 outline-transparent [outline-style:solid] group-hover:outline-[var(--rule-strong)]"
      }`}
      style={{ background: bg, color: fg }}
      aria-hidden
    >
      {/* The "Aa" is the preset's own letter: a slab theme should look slab,
          even at 11px, or the grid is fifty shades of the same page. */}
      <span className="text-[11px] leading-none" style={face ? { fontFamily: face } : undefined}>
        Aa
      </span>
      <span className="h-px w-full opacity-25" style={{ background: fg }} />
      <span className="relative block h-[2px] w-[62%]" style={{ background: pen }}>
        <span className="absolute -bottom-[4px] left-0 h-[3px] w-full opacity-25" style={{ background: fg }} />
      </span>
    </span>
  );
}

/**
 * Pick a ground. The reader's own five come first, since they are the ones
 * tuned for this page; the Game9K presets follow, each with the preset's paper
 * and ink but this reader's spacing, rules and pen.
 */
export function ThemeGrid({
  value,
  onPick,
  pickTheme,
}: {
  value: ThemeKey;
  onPick: (k: ThemeKey) => void;
  pickTheme: (k: ThemeKey, e: MouseEvent<HTMLButtonElement>) => void;
}) {
  const lang = useLang();
  const [genre, setGenre] = useState<Genre>("all");
  // Open by default: a shelf nobody finds is not a shelf. The list is the first
  // thing in the panel, so the fifty papers are what the panel is for.
  const [open, setOpen] = useState(true);

  const list = useMemo(() => (genre === "all" ? OTHERS : OTHERS.filter((x) => x.genre === genre)), [genre]);
  const chosen = useRef<HTMLButtonElement>(null);

  // When the panel opens on a preset that is already the reader's, its swatch
  // should be the one in view, not the first of fifty.
  useEffect(() => {
    if (open) chosen.current?.scrollIntoView({ block: "nearest" });
  }, [open]);

  const own = (k: ThemeKey) => () => onPick(k);
  const selected = OTHERS.find((x) => x.key === value);

  return (
    <div>
      {/* The reader's own grounds, as they always were. */}
      <div className="own-theme-grid grid grid-cols-6 gap-2">
        {OWN.map((x) => (
          <button
            key={x.key}
            type="button"
            onClick={(e) => pickTheme(x.key, e)}
            aria-pressed={value === x.key}
            data-tip={x.key === "auto" ? (lang === "vi" ? "Theo hệ thống" : "Follows your system") : undefined}
            className="group flex flex-col items-center gap-1.5 rounded-[12px] focus-visible:outline-offset-4"
          >
            <span
              className={`relative flex h-[38px] w-full overflow-hidden rounded-[10px] shadow-[inset_0_0_0_1px_rgb(128_128_128/0.28)] outline-offset-2 transition-[outline-color] ${
                value === x.key ? "outline-2 outline-[var(--ink)] [outline-style:solid]" : "outline-2 outline-transparent [outline-style:solid] group-hover:outline-[var(--rule-strong)]"
              }`}
            >
              {x.key === "auto" ? (
                <>
                  <span className="flex flex-1 items-center justify-end" style={{ background: "#f6f3ec", color: "#1d1b18" }}>
                    <span className="relative font-display text-[15px] leading-none">
                      A<span className="absolute -bottom-[5px] left-0 right-0 h-[2px] rounded-full" style={{ background: "var(--pen-l)" }} />
                    </span>
                  </span>
                  <span className="flex flex-1 items-center justify-start" style={{ background: "#151412", color: "#e9e3d6" }}>
                    <span className="relative font-display text-[15px] leading-none">
                      a<span className="absolute -bottom-[5px] left-0 right-0 h-[2px] rounded-full" style={{ background: "var(--pen-d)" }} />
                    </span>
                  </span>
                </>
              ) : (
                <span className="flex flex-1 items-center justify-center" style={{ background: x.bg, color: x.fg }}>
                  <span className="relative font-display text-[15px] leading-none">
                    Aa
                    <span className="absolute -bottom-[5px] left-0 right-0 h-[2px] rounded-full" style={{ background: x.dark ? "var(--pen-d)" : "var(--pen-l)" }} />
                  </span>
                </span>
              )}
            </span>
            <span className={`text-[11px] leading-none transition-colors ${value === x.key ? "font-medium text-ink" : "text-ink-3 group-hover:text-ink-2"}`}>{x.label}</span>
          </button>
        ))}
      </div>

      {/* The fifty presets. Open by default; the row collapses them for anyone
          who only wants their own five. */}
      <div className="mt-3 border-t border-rule pt-2.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex w-full items-center justify-between gap-2 text-left text-[12.5px] text-ink-3 transition-colors hover:text-ink"
        >
          <span className="font-medium text-ink-2">
            {t(lang, "presets")}
            <span className="ml-1.5 font-normal text-ink-4">{OTHERS.length}</span>
          </span>
          <span className="truncate text-[11.5px] text-ink-4">{open ? t(lang, "showFewer") : selected ? selected.label : ""}</span>
        </button>

        {open && (
          <div className="mt-2">
            <div className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1 pb-1" role="tablist" aria-label={t(lang, "presets")}>
              {GENRES.map((g) => (
                <button
                  key={g}
                  type="button"
                  role="tab"
                  aria-selected={genre === g}
                  onClick={() => setGenre(g)}
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11.5px] transition-colors ${
                    genre === g ? "bg-pill text-ink shadow-[0_1px_2px_rgb(0_0_0/0.1)]" : "text-ink-3 hover:text-ink"
                  }`}
                >
                  {GENRE_LABEL[g][lang]}
                </button>
              ))}
            </div>
            {/* Hallmark's rule: what a seed cannot get, it says. Three presets
                ask for a kind of letter no free face carries in Vietnamese, so
                their heads stay in this page's own — and the page says so rather
                than passing a face off as something it is not. */}
            {(() => {
              const note = t(lang, "presetFaceNote");
              return DEAD_CLASSES.has((PRESETS.find((x) => x.key === value)?.displayClass ?? "") as DisplayClass) ? (
                <p className="mt-1.5 rounded-[8px] bg-sunk px-2 py-1.5 text-[11.5px] leading-snug text-ink-3">{note}</p>
              ) : null;
            })()}
            <div className="scroll-thin mt-1.5 grid max-h-[248px] grid-cols-5 gap-1.5 overflow-y-auto pr-1">
              {list.map((x) => (
                <button
                  key={x.key}
                  ref={value === x.key ? chosen : undefined}
                  type="button"
                  onClick={(e) => pickTheme(x.key, e)}
                  aria-pressed={value === x.key}
                  data-tip={x.label}
                  aria-label={x.label}
                  className="group relative rounded-[10px] focus-visible:outline-offset-2"
                >
                  <Page
                    bg={x.bg}
                    fg={x.fg}
                    pen={x.pen ?? "var(--rubric)"}
                    on={value === x.key}
                    face={displayFaceOf(x.key)}
                  />
                  {value === x.key && (
                    <span className="absolute right-1 top-1 grid size-3.5 place-items-center rounded-full bg-[var(--ink)] text-[var(--bg)]">
                      <Check size={9} strokeWidth={3.2} aria-hidden />
                    </span>
                  )}
                </button>
              ))}
            </div>
            {selected && (
              <button type="button" onClick={own("paper")} className="mt-1.5 text-[11.5px] text-ink-4 transition-colors hover:text-ink">
                {t(lang, "backToOwn")}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
