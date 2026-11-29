/**
 * The Bible on the library's shelf.
 *
 * The 66 books are one work in 66 volumes, so they are not 66 separate things to
 * file under topics: they stand together, first on the shelf, in the order of
 * the canon, in one run of their own, as a shelf of Bibles does. Each volume's id is a chapter the
 * reader route already answers — `/read/jhn-3` — so taking one down opens the
 * book where the reader left it, and every mark made there is anchored to a
 * verse id like any other mark in the app.
 *
 * Pure: no React, no store, no fetching, so the server and the shelf build the
 * same volumes.
 */

import type { Book } from "./library";
import { chapterId, type ScriptureBook } from "./scripture";
import type { Lang } from "./lang";

/** Roughly a verse every four seconds: scripture is read aloud, not argued with. */
const SECONDS_PER_VERSE = 4;

/**
 * The key a volume is remembered by when it is taken off the shelf. Not the id:
 * the id moves with the bookmark, and taking a book off the shelf should outlast
 * that.
 */
export const scriptureKey = (usfm: string) => `scripture:${usfm.toLowerCase()}`;

/**
 * One volume, standing at its first chapter. The shelf re-points `id` at the
 * reader's own bookmark for the book — and lays their reading over `pct` and
 * `highlights` — since the id is the chapter the volume opens.
 */
export function scriptureSpine(book: ScriptureBook, lang: Lang): Book {
  const verses = book.verses.vi1926;
  return {
    id: chapterId(book.usfm, 1),
    // Named in the reader's own language, with the other name under it: the
    // smallest useful reminder that the same verses are read in three editions.
    title: lang === "vi" ? book.vi : book.en,
    author: lang === "vi" ? book.en : book.vi,
    topic: "scripture",
    minutes: Math.max(1, Math.round((verses * SECONDS_PER_VERSE) / 60)),
    dek: `${book.chapters.length} ch · ${verses.toLocaleString("en-GB")} v`,
    tags: [],
    favorite: false,
    pct: 0,
    highlights: 0,
    added: 0,
    agent: false,
    // Bundled with the app like a sample: it is the canon, so it cannot be
    // renamed or moved to another topic, and taking it off the shelf is
    // remembered by `stable`, not by the id that moves.
    sample: true,
    spine: book.num,
    stable: scriptureKey(book.usfm),
    // "Sáng-thế Ký" cut to its last word would be "Ký" on every book of the
    // Pentateuch; the tradition's own short name fits a spine.
    short: book.abbr,
  };
}
