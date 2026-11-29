"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import { chapterId, LAST_KEY, parseChapterId, type ScriptureToc } from "@/lib/scripture";
import type { Lang } from "@/lib/lang";
import { useLang, useStore } from "@/lib/store";

/**
 * Scripture on the landing page itself, not only behind the bar.
 *
 * Everything else on this page is something you bring; this is the one text the
 * app already holds, so it gets a line of its own above the link bar — the place
 * you left off, or the verse a reader lands on first, read in one click.
 *
 * The verse comes with the page, so there is no request and no layout shift: the
 * server picks it, and the browser can only add "continue where you were".
 */

/** Where a first-time reader starts: the verse the whole book is usually opened to. */
export const FIRST_VERSE = { usfm: "JHN", chapter: 3, verse: 16 } as const;

type Text = { vi1926: string; viovcb: string; enweb: string };

/** The three readings of the first verse, with the reference they are cited by. */
export function firstVerse(toc: ScriptureToc, text: Text | null) {
  const book = toc.books.find((b) => b.usfm === FIRST_VERSE.usfm);
  if (!book || !text) return null;
  const title = { vi: `${book.vi} ${FIRST_VERSE.chapter}`, en: `${book.en} ${FIRST_VERSE.chapter}` };
  const ref = `${title.en}:${FIRST_VERSE.verse}`;
  return { book, title, ref, vi: text.vi1926, modern: text.viovcb, en: text.enweb };
}

export function ScriptureBand({
  toc,
  text,
  defaultLang = "en",
}: {
  toc: ScriptureToc | null;
  text: Text | null;
  /** The language the page was requested in, so the first paint is already right. */
  defaultLang?: Lang;
}) {
  const chosen = useLang();
  const pinned = useStore((s) => s.langPinned);
  const hydrated = useStore((s) => s.hydrated);
  // Before the store is read, the language the request asked for. After, the
  // reader's own pick — but only if they picked one: their browser's guess must
  // not re-render away the wording the server already sent.
  const lang = hydrated && pinned ? chosen : defaultLang;
  const hydrate = useStore((s) => s.hydrate);
  const verse = useMemo(() => (toc ? firstVerse(toc, text) : null), [toc, text]);
  // Read after mount: localStorage during render would differ from what the server sent.
  const [last, setLast] = useState<{ usfm: string; chapter: number } | null>(null);
  // The reading edge is stored under the chapter's own id (jhn-3), which is also its
  // "/read/<id>" id, so "resume" and "continue" can never point at different chapters.
  const where = useStore((s) => s.progress);

  useEffect(() => {
    hydrate();
    try {
      const at = JSON.parse(localStorage.getItem(LAST_KEY) ?? "null") as { usfm: string; chapter: number } | null;
      if (at) setLast(at);
    } catch {}
  }, [hydrate]);

  // Nothing generated into this copy: the bar's link is the whole offer.
  if (!toc || !verse) return null;

  // Where to open a chapter: the edge of the last one read, else the last one opened, else the verse.
  const resumed = useMemo(() => {
    // Later finished chapters first, then whichever was touched most recently.
    const read = Object.entries(where)
      .filter(([id, p]) => p && p.pct > 0 && parseChapterId(id))
      .sort((a, b) => b[1].at - a[1].at);
    const hit = read[0];
    if (hit) return parseChapterId(hit[0]);
    return last;
  }, [where, last]);
  const book = resumed ? toc.books.find((b) => b.usfm === resumed.usfm) : null;
  const vi = lang === "vi";

  return (
    <section className="scripture-band" aria-label={vi ? "Đọc Kinh Thánh" : "Read Scripture"}>
      <div className="scripture-band-head">
        <p className="scripture-band-label">
          <span aria-hidden className="sql-dot" />
          {vi ? "Kinh Thánh, 66 sách" : "Scripture, 66 books"}
          <span className="sql-sep" aria-hidden>
            ·
          </span>
          <span className="sql-quiet">{vi ? "Ba bản, câu nào cũng neo cùng chỗ" : "Three editions, one anchor per verse"}</span>
        </p>
        <Link href="/bible" className="desk-link">
          {vi ? "Cả 66 sách" : "All 66 books"}
          <ArrowRight size={13} aria-hidden />
        </Link>
      </div>

      <div className="scripture-band-body">
        <p className="sql-verse">
          <span className="sql-text">“{vi ? verse.vi : verse.en}”</span>{" "}
          <Link href={`/read/${chapterId(verse.book.usfm, FIRST_VERSE.chapter)}`} className="sql-ref">
            {vi ? verse.title.vi : verse.title.en}
            <span className="sql-ref-n">:{FIRST_VERSE.verse}</span>
          </Link>
        </p>
        <div className="sql-actions">
          {book && resumed ? (
            <Link href={`/read/${chapterId(book.usfm, resumed.chapter)}`} className="sql-go">
              {vi ? "Đọc tiếp" : "Continue"} · {vi ? book.vi : book.en} {resumed.chapter}
              <ArrowRight size={14} aria-hidden />
            </Link>
          ) : (
            <Link href={`/read/${chapterId(verse.book.usfm, FIRST_VERSE.chapter)}`} className="sql-go">
              {vi ? `Mở ${verse.title.vi}` : `Open ${verse.title.en}`}
              <ArrowRight size={14} aria-hidden />
            </Link>
          )}
          <Link href="/bible" className="sql-more">
            {vi ? "Chọn sách khác" : "Pick another book"}
          </Link>
        </div>
      </div>
    </section>
  );
}
