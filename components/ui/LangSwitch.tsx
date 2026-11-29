"use client";

import { useLang, useStore } from "@/lib/store";
import { t } from "@/lib/strings";

/**
 * VI / EN, in the bar of every page, one press to switch.
 *
 * The reader's language was already a setting; it was three clicks deep in a
 * panel on the reader page and absent everywhere else. It is now a switch that
 * sits in the same place on the home page, the library, the canon and the
 * reader, so the answer to "why is this page in the other language" is one
 * visible control rather than a hunt.
 *
 * The pick is a pinned language, not "auto": pressing EN means English, here and
 * on the other device, which is what the account sync carries across.
 *
 * A button with no handler is not a switch: it lit up and changed nothing. Both
 * halves now write the setting, which is the one place the language lives —
 * IndexedDB first, then the account, then every page that reads it.
 */
export function LangSwitch() {
  const lang = useLang();
  const setSettings = useStore((s) => s.setSettings);
  const label = t(lang, "language");

  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex h-8 shrink-0 items-center rounded-full border border-rule bg-raised p-[2px]"
    >
      {(["vi", "en"] as const).map((key) => {
        const on = lang === key;
        const name = key === "vi" ? "Tiếng Việt" : "English";
        return (
          <button
            key={key}
            type="button"
            lang={key}
            aria-pressed={on}
            aria-label={name}
            title={name}
            onClick={() => {
              if (!on) setSettings({ lang: key });
            }}
            className={`inline-flex h-6 min-w-[26px] items-center justify-center rounded-full px-1.5 text-[11.5px] font-semibold uppercase tracking-wide transition-colors ${
              on ? "bg-ink text-bg" : "text-ink-3 hover:text-ink"
            }`}
          >
            {key === "vi" ? "VI" : "EN"}
          </button>
        );
      })}
    </div>
  );
}
