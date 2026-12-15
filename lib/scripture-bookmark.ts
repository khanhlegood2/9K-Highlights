"use client";

import { useEffect, useMemo, useState } from "react";
import { LAST_KEY, scriptureBookmark, type ScriptureBookmark, type ScriptureToc } from "./scripture";

const CHANGED = "gloss:scripture-bookmark";

/** Existing on-device format; no account write or replacement of progress.
 * A denied write must not prevent reading. Unlike edition selection, this
 * bookmark is not promised to survive in memory when persistence is blocked. */
export function rememberScriptureChapter(at: ScriptureBookmark) {
  try {
    localStorage.setItem(LAST_KEY, JSON.stringify(at));
    window.dispatchEvent(new Event(CHANGED));
  } catch {}
}

/** All resume surfaces share validation and lifecycle handling. Server/first
 * hydration render has no private browser bookmark; storage is read on mount. */
export function useScriptureBookmark(toc: ScriptureToc | null): ScriptureBookmark | null {
  const [last, setLast] = useState<ScriptureBookmark | null>(null);
  useEffect(() => {
    const refresh = () => {
      let next: ScriptureBookmark | null = null;
      try { next = scriptureBookmark(toc, JSON.parse(localStorage.getItem(LAST_KEY) ?? "null")); } catch {}
      setLast(previous => previous?.usfm === next?.usfm && previous?.chapter === next?.chapter ? previous : next);
    };
    const storage = (event: StorageEvent) => {
      if (event.key !== LAST_KEY && event.key !== null) return;
      try { if (event.storageArea !== localStorage) return; } catch { return; }
      refresh();
    };
    const visible = () => { if (document.visibilityState === "visible") refresh(); };
    window.addEventListener(CHANGED, refresh);
    window.addEventListener("storage", storage);
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", visible);
    refresh();
    return () => {
      window.removeEventListener(CHANGED, refresh);
      window.removeEventListener("storage", storage);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [toc]);
  // Also reject a prior bookmark if the available canon changed before effect cleanup.
  return useMemo(() => scriptureBookmark(toc, last), [toc, last]);
}
