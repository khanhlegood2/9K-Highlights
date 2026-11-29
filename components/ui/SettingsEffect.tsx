"use client";

import { useEffect } from "react";
import { applySettings } from "@/lib/settings";
import { useLang } from "@/lib/store";
import { useStore } from "@/lib/store";

/**
 * Makes the reader's settings true of the document, and keeps them true.
 *
 * Every page used to call applySettings once on mount, which was enough while a
 * setting could only change on the page that drew the control. Now the language
 * switch sits in every bar and settings can arrive from another device mid-read,
 * so the document has to follow the setting whenever it changes, not whenever a
 * page happens to mount. Mounted once in app/layout.tsx, beside SyncAgent.
 *
 * The language is written as <html lang>, which is what tells the browser and a
 * screen reader which language this is; the rest (theme, pen, type, measure) is
 * what lib/settings.ts already applies to the same element.
 */
export function SettingsEffect() {
  const settings = useStore((s) => s.settings);
  const lang = useLang();
  const hydrated = useStore((s) => s.hydrated);
  useEffect(() => {
    // Until the stored settings are in memory, the store holds the defaults, and
    // applying those would undo the boot script's first paint: a reader on a pinned
    // dark theme would see light paper for a frame, and a Vietnamese reader's
    // <html lang> would briefly say English.
    if (!hydrated) return;
    applySettings(settings);
    document.documentElement.lang = lang;
  }, [settings, lang, hydrated]);
  return null;
}
