"use client";

import { useSyncExternalStore } from "react";
import type { Tongue } from "./scripture";

/** Device preference only. Never an account token, note cache or server setting. */
export const EDITION_KEY = "gloss:scripture:edition";
const CHANGED = "gloss:scripture-edition";
const DEFAULT: Tongue = "vi1926";
let current: Tongue | undefined;
// Track the raw value, not its normalized edition: even an invalid/removed
// value is an external change. undefined means storage has not been readable.
let lastStored: string | null | undefined;
let memoryOnly = false;
const valid = (value: string | null): Tongue => value === "en" || value === "viovcb" ? value : DEFAULT;

function readStored() {
  try {
    const value = localStorage.getItem(EDITION_KEY);
    // A rejected write must survive a remount while disk is unchanged. If disk
    // really changed since the last read, follow the newer external preference.
    // After an unreadable start, establish a baseline without losing a choice
    // made in memory while access was blocked.
    if (!memoryOnly || (lastStored !== undefined && value !== lastStored)) {
      current = valid(value);
      memoryOnly = false;
    }
    lastStored = value;
  } catch {}
}

function snapshot(): Tongue {
  if (current === undefined) {
    readStored();
    current ??= DEFAULT;
  }
  return current;
}

function subscribe(notify: () => void) {
  const refresh = () => {
    readStored();
    // Every subscriber must check the shared snapshot, even if another one
    // already refreshed it for the same event. React skips unchanged values.
    notify();
  };
  const storage = (event: StorageEvent) => {
    // Ignore sessionStorage and unrelated preferences. clear() has a null key.
    if (event.key !== EDITION_KEY && event.key !== null) return;
    try { if (event.storageArea !== localStorage) return; } catch { return; }
    // Read the current value rather than a possibly queued, obsolete newValue.
    refresh();
  };
  const visible = () => { if (document.visibilityState === "visible") refresh(); };
  window.addEventListener(CHANGED, notify);
  window.addEventListener("storage", storage);
  window.addEventListener("pageshow", refresh);
  document.addEventListener("visibilitychange", visible);
  // The reading hook is absent on library/book-picker routes, so storage events
  // can be missed between subscriptions. Reconcile after listeners are attached.
  refresh();
  return () => {
    window.removeEventListener(CHANGED, notify);
    window.removeEventListener("storage", storage);
    window.removeEventListener("pageshow", refresh);
    document.removeEventListener("visibilitychange", visible);
  };
}

function selectEdition(tongue: Tongue) {
  // Establish the latest disk baseline before a possibly rejected explicit choice.
  readStored();
  current = tongue;
  memoryOnly = true;
  try {
    localStorage.setItem(EDITION_KEY, tongue);
    lastStored = tongue;
    memoryOnly = false;
  } catch {}
  window.dispatchEvent(new Event(CHANGED));
}

/** Stable SSR snapshot; the already-seeded three-edition corpus supplies the
 * remembered choice after hydration without downloading a second chapter. */
export function useScriptureEdition(): [Tongue, (tongue: Tongue) => void] {
  return [useSyncExternalStore(subscribe, snapshot, () => DEFAULT), selectEdition];
}
