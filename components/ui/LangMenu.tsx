"use client";

import { useEffect, useState } from "react";
import { Check, Languages } from "lucide-react";
import { LANGS, type LangPref } from "@/lib/lang";
import { useLang, useStore } from "@/lib/store";
import { t } from "@/lib/strings";
import { Popover, barBtn } from "./Popover";

/**
 * The language of the reader: the notes, and every word this page says itself.
 *
 * A three-way switch rather than two, because "follow the question" is a real
 * choice and the one most readers want: Vietnamese in, Vietnamese out, without
 * a Vietnamese quote answered in English just because the text is.
 */
export function LangMenu() {
  const pref = useStore((s) => s.settings.lang);
  const lang = useLang();
  const hydrated = useStore((s) => s.hydrated);
  const setSettings = useStore((s) => s.setSettings);
  const [picked, setPicked] = useState<LangPref | null>(null);

  // Until the store reads localStorage, show what it will settle on rather than
  // flashing the other language's answer.
  const value: LangPref = picked ?? pref;

  useEffect(() => {
    if (hydrated) setPicked(null);
  }, [hydrated, pref]);

  const current = LANGS.find((l) => l.key === value) ?? LANGS[0];
  const label = value === "auto" ? t(lang, "languageAuto") : value === "vi" ? "Tiếng Việt" : "English";

  return (
    <Popover
      label={t(lang, "language")}
      tip={label}
      width={252}
      triggerClass={barBtn}
      trigger={
        <>
          <Languages size={16} strokeWidth={1.8} aria-hidden />
          <span className="text-[12.5px] font-medium tabular-nums max-sm:hidden">{value === "auto" ? "Auto" : value === "vi" ? "VI" : "EN"}</span>
        </>
      }
    >
      {() => (
        <div>
          <p className="mb-2 px-1 text-[12.5px] text-ink-3">{t(lang, "language")}</p>
          <div className="space-y-0.5">
            {LANGS.map((l) => (
              <button
                key={l.key}
                type="button"
                aria-pressed={value === l.key}
                onClick={() => {
                  setPicked(l.key);
                  setSettings({ lang: l.key });
                }}
                className={`flex w-full items-start gap-2 rounded-[9px] px-2 py-1.5 text-left transition-colors ${
                  value === l.key ? "bg-sunk" : "hover:bg-sunk/70"
                }`}
              >
                <span className={`mt-[2px] grid size-4 shrink-0 place-items-center rounded-full ${value === l.key ? "text-ink" : "text-transparent"}`}>
                  <Check size={13} strokeWidth={2.6} aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium leading-tight text-ink">{l.key === "auto" ? t(lang, "languageAuto") : l.label}</span>
                  <span className="mt-0.5 block text-[11.5px] leading-snug text-ink-3">{l.key === "auto" ? t(lang, "languageAutoHint") : l.hint}</span>
                </span>
              </button>
            ))}
          </div>
          <p className="mt-2 border-t border-rule px-1 pt-2 text-[11.5px] leading-snug text-ink-4">{t(lang, "languagePinHint")}</p>
        </div>
      )}
    </Popover>
  );
}
