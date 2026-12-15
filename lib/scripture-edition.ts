"use client";

import { useSyncExternalStore } from "react";
import type { Tongue } from "./scripture";

/** Device preference only. Never an account token, note cache or server setting. */
export const EDITION_KEY = "gloss:scripture:edition";
const CHANGED = "gloss:scripture-edition";
const DEFAULT: Tongue = "vi1926";
let current: Tongue | undefined;
const valid = (value: string | null): Tongue => value === "en" || value === "viovcb" ? value : DEFAULT;

function snapshot(): Tongue {
  if (current === undefined) {
    current = DEFAULT;
    try { current = valid(localStorage.getItem(EDITION_KEY)); } catch {}
  }
  return current;
}

function subscribe(notify: () => void) {
  const storage = (event: StorageEvent) => {
    // Ignore sessionStorage and unrelated preferences. clear() has a null key.
    if (event.key !== EDITION_KEY && event.key !== null) return;
    try { if (event.storageArea !== localStorage) return; } catch { return; }
    current = valid(event.newValue);
    notify();
  };
  window.addEventListener(CHANGED, notify);
  window.addEventListener("storage", storage);
  return () => {
    window.removeEventListener(CHANGED, notify);
    window.removeEventListener("storage", storage);
  };
}

function selectEdition(tongue: Tongue) {
  current = tongue;
  // A blocked/full store must not prevent switching in this tab/session.
  try { localStorage.setItem(EDITION_KEY, tongue); } catch {}
  window.dispatchEvent(new Event(CHANGED));
}

/** Stable SSR snapshot; the already-seeded three-edition corpus supplies the
 * remembered choice after hydration without downloading a second chapter. */
export function useScriptureEdition(): [Tongue, (tongue: Tongue) => void] {
  return [useSyncExternalStore(subscribe, snapshot, () => DEFAULT), selectEdition];
}
