"use client";

import { useEffect, useState } from "react";

/**
 * Static files, fetched once per session.
 *
 * A chapter is 6-10 KB of JSON and never changes, so the browser may keep it: the
 * cache survives a reload and a hop between chapters costs nothing. The map below
 * is only to keep two components asking for the same chapter from making two
 * requests, and to hold the chapter while a reader steps forward and back.
 */

const chapters = new Map<string, Promise<unknown>>();

export function loadScripture<T>(path: string): Promise<T | null> {
  const hit = chapters.get(path) as Promise<T | null> | undefined;
  if (hit) return hit;
  const p = fetch(path, { cache: "force-cache" })
    .then((r) => (r.ok ? (r.json() as Promise<T>) : null))
    .catch(() => null);
  chapters.set(path, p);
  // Only static corpus data; bound memory on a long reading session.
  if (chapters.size > 48) chapters.delete(chapters.keys().next().value!);
  void p.then((value) => { if (value === null && chapters.get(path) === p) chapters.delete(path); });
  return p;
}

/** What a chapter file holds, for a cold start: it is small, so it loads in one hop. */
export function useChapter<T>(path: string | null, initial?: T): { text: T | null; loading: boolean } {
  const [state, setState] = useState<{ path: string; text: T | null } | null>(null);
  useEffect(() => {
    let live = true;
    if (!path) return;
    // The server already sent this chapter; do not download all editions twice.
    if (initial !== undefined) {
      chapters.set(path, Promise.resolve(initial));
      if (chapters.size > 48) chapters.delete(chapters.keys().next().value!);
    }
    void loadScripture<T>(path).then((text) => {
      if (live) setState({ path, text });
    });
    return () => {
      live = false;
    };
  }, [path, initial]);
  if (!path) return { text: null, loading: false };
  if (initial !== undefined) return { text: initial, loading: false };
  return state?.path === path ? { text: state.text, loading: false } : { text: null, loading: true };
}
