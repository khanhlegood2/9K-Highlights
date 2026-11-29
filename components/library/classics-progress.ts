"use client";

import { useMemo } from "react";
import { CLASSICS } from "@/lib/classics";
import { normalizeUrl } from "@/lib/links";
import { useStore } from "@/lib/store";

/**
 * How far along the dozen classics this reader is, counted off the shelf itself.
 *
 * Matched two ways: by the link it was saved from, and by its title, because a
 * classic read once may since have been renamed, re-shelved from a paste, or
 * imported before the URL was kept. Its own file, so both the shelf's row and the
 * add panel's card can ask the same question and never disagree.
 */
export function useClassics() {
  const library = useStore((s) => s.library);
  const hydrated = useStore((s) => s.hydrated);
  const done = useMemo(() => {
    const have = new Set(library.flatMap((x) => (x.sourceUrl ? [normalizeUrl(x.sourceUrl)] : [])));
    const titles = new Set(library.map((x) => x.title.trim().toLowerCase()));
    return CLASSICS.filter((c) => have.has(normalizeUrl(c.url)) || titles.has(c.title.toLowerCase())).length;
  }, [library]);
  return { done, total: CLASSICS.length, hydrated };
}

/** The classics not on the shelf yet: what "Shelve 7 more" will read in. */
export function missingClassics(): typeof CLASSICS {
  const lib = useStore.getState().library;
  const have = new Set(lib.flatMap((x) => (x.sourceUrl ? [normalizeUrl(x.sourceUrl)] : [])));
  const titles = new Set(lib.map((x) => x.title.trim().toLowerCase()));
  return CLASSICS.filter((c) => !have.has(normalizeUrl(c.url)) && !titles.has(c.title.toLowerCase()));
}
