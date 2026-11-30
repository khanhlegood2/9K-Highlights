/**
 * Other readers' highlights, placed on this reader's page.
 *
 * A public note carries the words its reader highlighted, not the paragraph they
 * were highlighted in: a shelf's anchor never leaves the reader who made it. So
 * the quote has to be found in the text on screen, and `locate` does that under
 * a rule worth keeping here — a mark in the wrong place is worse than no mark,
 * so a quote that matches nothing, or several places with nothing to choose
 * between them, is dropped.
 *
 * A shelf may be the same text in another translation, with other words and the
 * same verse ids. A quote that is not in this reader's edition is therefore
 * looked for in the other editions of the same chapter: when it lands on a
 * verse, the mark is drawn on that verse, which is the same verse in every
 * edition. Only an exact match is drawn, never a guess.
 */

import { useCallback, useEffect, useState } from "react";
import { blockText, type Article } from "./article";
import { locate, type Located } from "./locate";
import { useStore } from "./store";

/** The shelf header, the same one lib/reader.ts reads on the server. */
const READER_HEADER = "x-gloss-reader";

/** This browser's shelf id, sent only so the server can name the notes that are still this reader's. */
function readerId(): string {
  try {
    return localStorage.getItem("gloss:reader") ?? "";
  } catch {
    return "";
  }
}

export type ShareMark = {
  slug: string;
  author: string;
  /** When it was published, as the server said it: the panel shows the date. */
  when: string;
  /** When it was published, for ordering inside one passage. */
  at: number;
  /** The author's own first line: what they asked, or what they noted. */
  line: string;
  /** The passage, as this page has it. */
  anchor: Located;
  /** The note's own words, when they are in another edition: what they marked. */
  saidIn?: string;
  /** True when the note's own words are in another edition: the mark is the verse. */
  elsewhere: boolean;
  /** The paragraph number of the passage on this page, when it has one. */
  n?: number;
};

/** A published note, cut to what placing it needs. */
type Note = {
  slug: string;
  author?: string;
  createdAt?: string;
  question?: string;
  text?: string;
  quote?: string;
};

const shelfKey = (id: string) => `gloss:readers:${id}`;

/** One request per text per tab. A second visit draws from it immediately. */
const shelves = new Map<string, Promise<Note[]>>();

function shelf(articleId: string): Promise<Note[]> {
  const hit = shelves.get(articleId);
  if (hit) return hit;
  const p = (async () => {
    try {
      const saved = sessionStorage.getItem(shelfKey(articleId));
      if (saved) return JSON.parse(saved) as Note[];
    } catch {}
    try {
      // The reader's own id goes with it only so the server can say which notes
      // are theirs; those are dropped below, because a reader's own highlights
      // belong in the margin, not here.
      const res = await fetch(`/api/publications?article=${encodeURIComponent(articleId)}`, {
        headers: { [READER_HEADER]: readerId() },
      });
      if (!res.ok) return [];
      const body = await res.json();
      const notes: Note[] = (Array.isArray(body.notes) ? body.notes : [])
        // A reader's own notes live in their margin; drawing them here as well
        // would show one highlight twice, as two readers.
        .filter((n: { mine?: boolean }) => !n.mine)
        .map((n: { slug: string; author?: string; createdAt?: string; snapshot?: Record<string, unknown> }) => ({
          slug: n.slug,
          author: n.author,
          createdAt: n.createdAt,
          question: typeof n.snapshot?.question === "string" ? n.snapshot.question : undefined,
          text: typeof n.snapshot?.text === "string" ? n.snapshot.text : undefined,
          quote: typeof n.snapshot?.quote === "string" ? n.snapshot.quote : undefined,
        }));
      try {
        sessionStorage.setItem(shelfKey(articleId), JSON.stringify(notes));
      } catch {}
      return notes;
    } catch {
      return [];
    }
  })();
  shelves.set(articleId, p);
  return p;
}

/** A reader has just published or taken something down: the shelf in memory is stale. */
export function forgetShelf(articleId: string) {
  shelves.delete(articleId);
  try {
    sessionStorage.removeItem(shelfKey(articleId));
  } catch {}
}

/**
 * The same chapter in the other editions.
 *
 * `/scripture/TOC.json` is the canon, and the chapter's own file holds all three
 * translations of it side by side; `chapterArticle` builds one edition's article
 * from that file, with the verse ids all editions share.
 */
async function otherEditions(articleId: string): Promise<Article[]> {
  const { parseChapterId, chapterPath } = await import("./scripture");
  const at = parseChapterId(articleId);
  if (!at) return [];
  try {
    const [toc, file] = await Promise.all([
      fetch("/scripture/toc.json", { cache: "force-cache" }).then((r) => (r.ok ? r.json() : null)),
      fetch(chapterPath(at.usfm, at.chapter), { cache: "force-cache" }).then((r) => (r.ok ? r.json() : null)),
    ]);
    const book = toc?.books?.find((b: { usfm: string }) => b.usfm === at.usfm);
    if (!book || !file) return [];
    const { chapterArticle } = await import("./scripture-text");
    return (["vi1926", "viovcb", "en"] as const).map((e) => chapterArticle(book, at.chapter, file, e));
  } catch {
    return [];
  }
}

/**
 * One public note, whole, as its own page would read it.
 *
 * The column lists just enough to place a mark — a name, a line, a passage. The
 * panel that opens on a click is the note itself, so the words come from the
 * publication rather than from the shelf: this is a copy, and it reads the same
 * for every reader.
 */
export function usePublicNote() {
  const [cache] = useState(() => new Map<string, Promise<unknown>>());
  return useCallback(
    (slug: string) => {
      let hit = cache.get(slug);
      if (!hit) {
        hit = fetch(`/api/publications/${encodeURIComponent(slug)}`, { headers: { [READER_HEADER]: readerId() } })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);
        cache.set(slug, hit);
      }
      return hit;
    },
    [cache]
  );
}

export function useShareMarks(article: Article): ShareMark[] {
  const [marks, setMarks] = useState<ShareMark[]>([]);
  const on = useStore((s) => s.settings.shareMarks);
  const hydrated = useStore((s) => s.hydrated);

  useEffect(() => {
    let live = true;
    if (!hydrated) return;
    if (!on) {
      setMarks([]);
      return;
    }
    void (async () => {
      const notes = await shelf(article.id);
      if (!live || !notes.length) return;

      const placed: ShareMark[] = [];
      const waiting: Note[] = [];
      for (const n of notes) {
        const quote = n.quote?.trim();
        if (!quote) continue;
        const hit = locate(article, quote);
        if (hit) placed.push(mark(n, hit, false));
        else waiting.push(n);
      }

      if (waiting.length) {
        // Another translation of this text: find the quote there, then draw the
        // same verse here. A chapter is small, so this is one cached file.
        const editions = await otherEditions(article.id);
        if (editions.length) {
          const order = new Map(article.blocks.map((b, i) => [b.id, i]));
          for (const n of waiting) {
            for (const edition of editions) {
              const found = locate(edition, n.quote!);
              if (!found) continue;
              // The verse id is the same in every edition; the words are not.
              const here = article.blocks[order.get(found.blockId) ?? -1];
              const words = here ? blockText(here) : "";
              if (!here || !words.trim()) break;
              placed.push({
                ...mark(n, { blockId: here.id, quote: words, start: 0, end: words.length, n: found.n }, true),
                saidIn: n.quote,
              });
              break;
            }
          }
        }
      }

      if (!live) return;
      const order = new Map(article.blocks.map((b, i) => [b.id, i]));
      setMarks(placed.sort((a, b) => (order.get(a.anchor.blockId) ?? 0) - (order.get(b.anchor.blockId) ?? 0) || b.at - a.at));
    })();
    return () => {
      live = false;
    };
  }, [article, on, hydrated]);

  return marks;
}

function mark(n: Note, anchor: Located, elsewhere: boolean): ShareMark {
  return {
    slug: n.slug,
    author: n.author ?? "",
    when: n.createdAt ?? "",
    at: n.createdAt ? Date.parse(n.createdAt) || 0 : 0,
    n: anchor.n,
    // A highlight with no words of its own says nothing twice: the card shows the
    // passage, never the passage again as its own description.
    line: (n.question?.trim() || n.text?.trim().split("\n")[0] || "").slice(0, 140),
    anchor,
    elsewhere,
  };
}
