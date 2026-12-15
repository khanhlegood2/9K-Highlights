"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { IntentLink } from "@/components/ui/IntentLink";
import { ChevronLeft, ChevronRight, Flame } from "lucide-react";
import { Reader } from "./Reader";
import { useLang } from "@/lib/store";
import { displayArticle } from "@/lib/article";
import { chapterArticle, SOURCES } from "@/lib/scripture-text";
import { chapterId, chapterPath, LAST_KEY, type ChapterText, type ScriptureBook, type ScriptureToc, type Tongue } from "@/lib/scripture";
import { useChapter } from "@/lib/scripture-client";

/**
 * A chapter of the Bible, and the switch between the three translations of it.
 *
 * The three texts are read from one chapter file and share their verse ids, so
 * changing translation keeps every highlight, note and gloss exactly where it was:
 * it is the same verse, in other words. The switch sits above the title rather
 * than in the top bar, because it is the one thing a reader of scripture changes
 * most often and it should be visible before the first verse, not behind a menu.
 */
export function Chapter({
  id,
  book,
  chapter,
  toc,
  text,
}: {
  id: string;
  book: ScriptureBook;
  chapter: number;
  toc: ScriptureToc;
  text: ChapterText;
}) {
  const lang = useLang();
  const [tongue, setTongue] = useState<Tongue>("vi1926");
  const file = chapterPath(book.code, chapter);
  // A cold start arrives with the file already in hand; stepping to another chapter
  // fetches that one, and the page keeps showing the old text until it lands.
  const { text: fetched } = useChapter<ChapterText>(file, text);
  const body = fetched ?? text;

  // Remembered for the canon page: "Continue · Giăng 3".
  useEffect(() => {
    try {
      localStorage.setItem(LAST_KEY, JSON.stringify({ usfm: book.usfm, chapter }));
    } catch {}
  }, [book.usfm, chapter]);

  const article = useMemo(() => chapterArticle(book, chapter, body, tongue), [book, chapter, body, tongue]);
  const shown = useMemo(() => displayArticle(article), [article]);

  const source = SOURCES[tongue];

  return (
    <>
      <Reader
        id={id}
        initial={shown}
        aboveTitle={<ChapterBar tongue={tongue} setTongue={setTongue} book={book} chapter={chapter} toc={toc} />}
        attribution={source.notice}
      />
    </>
  );
}

const TONGUE_SHORT: Record<Tongue, string> = { vi1926: "1926", viovcb: "2015", en: "English" };
const TONGUE_LABEL: Record<Tongue, string> = { vi1926: "Truyền Thống 1926", viovcb: "Hiện Đại 2015", en: "English" };

/** Above the title: which book and chapter, the three translations, and the two arrows. */
function ChapterBar({
  tongue,
  setTongue,
  book,
  chapter,
  toc,
}: {
  tongue: Tongue;
  setTongue: (t: Tongue) => void;
  book: ScriptureBook;
  chapter: number;
  toc: ScriptureToc;
}) {
  const lang = useLang();
  const prev = chapter > 1 ? { usfm: book.usfm, n: chapter - 1 } : book.num > 1 ? { usfm: toc.books[book.num - 2].usfm, n: toc.books[book.num - 2].chapters.length } : null;
  const next =
    chapter < book.chapters.length ? { usfm: book.usfm, n: chapter + 1 } : book.num < toc.books.length ? { usfm: toc.books[book.num].usfm, n: 1 } : null;
  return (
    <div className="chapter-bar focus-hide mb-8 flex flex-wrap items-center gap-x-3 gap-y-3">
      <IntentLink
        href="/bible"
        aria-label={lang === "vi" ? "Chọn sách và chương" : "Choose a book and chapter"}
        className="inline-flex items-center gap-1.5 rounded-full text-[13px] font-medium text-ink-3 transition-colors hover:text-ink"
      >
        <Flame size={13} className="text-[var(--rubric)]" aria-hidden />
        {lang === "vi" ? "Kinh Thánh" : "Scripture"}
      </IntentLink>
      <span aria-hidden className="h-3 w-px bg-rule" />
      <span className="ml-auto flex items-center gap-1">
        {prev && (
          <Link
            href={`/read/${chapterId(prev.usfm, prev.n)}`}
            aria-label={lang === "vi" ? "Chương trước" : "Previous chapter"}
            className="grid size-8 place-items-center rounded-full text-ink-3 transition-colors hover:bg-sunk hover:text-ink"
          >
            <ChevronLeft size={17} />
          </Link>
        )}
        {next && (
          <Link
            href={`/read/${chapterId(next.usfm, next.n)}`}
            aria-label={lang === "vi" ? "Chương sau" : "Next chapter"}
            className="grid size-8 place-items-center rounded-full text-ink-3 transition-colors hover:bg-sunk hover:text-ink"
          >
            <ChevronRight size={17} />
          </Link>
        )}
      </span>
      <div
        role="group"
        aria-label={lang === "vi" ? "Bản dịch" : "Translation"}
        // Three editions in one row on a phone: the row never wraps, and the
        // longest label gives up its width rather than turning into two lines.
        className="edition-switch flex w-full min-w-0 items-center gap-0.5 overflow-hidden rounded-full border border-rule p-0.5 sm:w-auto"
      >
        {(Object.keys(TONGUE_LABEL) as Tongue[]).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={tongue === k}
            aria-label={TONGUE_LABEL[k]}
            title={SOURCES[k].name}
            onClick={() => setTongue(k)}
            className={`min-w-0 flex-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[12.5px] font-medium transition-colors sm:flex-none sm:px-3 ${
              tongue === k ? "bg-ink text-bg" : "text-ink-3 hover:text-ink"
            }`}
          >
            <span className="edition-label-full">{TONGUE_LABEL[k]}</span>
            <span className="edition-label-short" aria-hidden>{TONGUE_SHORT[k]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
