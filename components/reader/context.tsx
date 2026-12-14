"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { DocIndex } from "@/lib/doc";
import type { Simpler } from "@/lib/simple";

export type ReaderApi = {
  ix: DocIndex;
  /** The text's title, for the things made public out of it. */
  title: string;
  /** Scroll a paragraph into view and flash it. */
  jumpTo: (n: number, opts?: { flash?: boolean }) => void;
  jumpToBlock: (blockId: string, opts?: { flash?: boolean }) => void;
  /** Show a floating preview of a paragraph next to a citation chip. */
  peek: (n: number | null, rect?: DOMRect) => void;
  /**
   * Whether a note has been published, by the note's own id, and the way to say
   * so after the switch is pressed. The list is fetched once per text by the
   * reader and handed down, so a margin of twenty notes makes one request.
   */
  view: () => { texts: Map<string, string>; shownAs: (blockId: string) => Simpler | undefined };
  focus: () => string | null;
  sharedOf: (kind: "gloss" | "highlight", sourceId: string) => string | null;
  setShared: (kind: "gloss" | "highlight", sourceId: string, slug: string | null) => void;
};

export const ReaderContext = createContext<ReaderApi | null>(null);

export function useReader(): ReaderApi {
  const v = useContext(ReaderContext);
  if (!v) throw new Error("useReader outside ReaderContext");
  return v;
}

/**
 * The reader above this component, if there is one.
 *
 * A published note is rendered on a page of its own, where there is no text
 * behind it: no paragraphs to jump to, no shelf, no reader. The answer body's
 * pieces ask for whatever is there and fall back, so a note reads the same on
 * a stranger's screen as it does in the margin.
 */
export function useReaderMaybe(): ReaderApi | null {
  return useContext(ReaderContext);
}

export function useMedia(query: string, fallback = false): boolean {
  const [match, setMatch] = useState(fallback);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setMatch(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, [query]);
  return match;
}

export const fmtCost = (usd: number) => (usd < 0.0001 ? "<$0.0001" : usd < 0.01 ? `$${usd.toFixed(4)}` : `$${usd.toFixed(3)}`);

export const fmtTokens = (n: number) => (n >= 10_000 ? `${(n / 1000).toFixed(1)}k` : n.toLocaleString("en-US"));
