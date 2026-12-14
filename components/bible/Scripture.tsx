"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { chapterId, isNewTestament, LAST_KEY, type ScriptureBook, type ScriptureToc } from "@/lib/scripture";
import { useLang, useStore } from "@/lib/store";

/**
 * The canon, to pick a chapter from.
 *
 * Two things decide the order: the book, and how far into it the reader is. A
 * reader of scripture is usually in one book for a while, so the chapter grid is
 * drawn flat — every chapter of the book at once — and the last chapter opened is
 * marked, which is what "continue" means here.
 */

export function Scripture({ toc }: { toc: ScriptureToc }) {
  const lang = useLang();
  const hydrate = useStore((s) => s.hydrate);
  const [query, setQuery] = useState("");
  const [usfm, setUsfm] = useState(toc.books.find((b) => b.num === 43)?.usfm ?? toc.books[0].usfm);
  const book = toc.books.find((b) => b.usfm === usfm) ?? toc.books[0];
  // Read after mount: localStorage during render would differ from what the server sent.
  const [last, setLast] = useState<{ usfm: string; chapter: number } | null>(null);
  // The reader's own language and theme live in the store, which every page hydrates itself.
  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    try {
      const at = JSON.parse(localStorage.getItem(LAST_KEY) ?? "null") as { usfm: string; chapter: number } | null;
      if (at) setLast(at);
    } catch {}
  }, []);

  const q = query.trim().toLowerCase();
  const shown = q ? toc.books.filter((b) => b.vi.toLowerCase().includes(q) || b.en.toLowerCase().includes(q) || b.abbr.toLowerCase() === q) : toc.books;
  const ot = shown.filter((b) => !isNewTestament(b));
  const nt = shown.filter(isNewTestament);

  return (
    <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[1080px] px-5 pb-24 pt-[calc(var(--topbar-h)+28px)] sm:px-8">
      <header className="mb-10">
        <p className="mb-3 flex items-center gap-2 text-[13px] font-medium text-ink-3">
          <span aria-hidden className="size-1.5 rounded-full bg-[var(--rubric)]" />
          {lang === "vi" ? "Kinh Thánh, 66 sách" : "Scripture, 66 books"}
        </p>
        <h1 className="font-display text-[clamp(2rem,4.4vw,3.1rem)] font-semibold leading-[1.05] tracking-[-0.03em] text-ink">
          {lang === "vi" ? "Đọc từng chương" : "Read a chapter at a time"}
        </h1>
        <p className="mt-4 max-w-[46rem] text-[15.5px] leading-relaxed text-ink-2">
          {lang === "vi"
            ? "Ba bản: Truyền Thống 1926, Hiện Đại 2015 (Biblica, CC BY-SA) và World English Bible. Cùng một câu thì cùng một chỗ neo, nên tô sáng bản này, đổi sang bản kia vẫn còn nguyên."
            : "Three translations: Bản Truyền Thống 1926, Biblica’s Contemporary Vietnamese 2015, and the World English Bible. A verse keeps its anchor across all three, so a highlight made in one is still there in another."}
        </p>
      </header>

      {last && (
        <Link
          href={`/read/${chapterId(last.usfm, last.chapter)}`}
          className="mb-8 inline-flex h-10 items-center gap-2 rounded-full bg-ink px-5 text-[14px] font-medium text-bg"
        >
          {lang === "vi" ? "Đọc tiếp" : "Continue"} · {toc.books.find((b) => b.usfm === last.usfm)?.vi} {last.chapter}
        </Link>
      )}

      <label className="mb-8 flex h-11 max-w-[420px] items-center gap-2 rounded-full border border-rule px-4 focus-within:border-rule-strong">
        <Search size={15} className="shrink-0 text-ink-3" aria-hidden />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={lang === "vi" ? "Tìm sách: Giăng, Psalm, 1 Cô-rinh-tô" : "Find a book: John, Thi-thiên, 1 Corinthians"}
          className="w-full bg-transparent text-[14px] text-ink outline-none placeholder:text-ink-4"
        />
      </label>

      <div className="grid gap-10 md:grid-cols-[220px_1fr]">
        <nav aria-label={lang === "vi" ? "Các sách" : "Books"} className="h-[min(60vh,560px)] overflow-y-auto pr-2 scroll-thin">
          {[
            { title: lang === "vi" ? "Cựu Ước" : "Old Testament", books: ot },
            { title: lang === "vi" ? "Tân Ước" : "New Testament", books: nt },
          ].map((group) =>
            group.books.length ? (
              <section key={group.title} className="mb-6">
                <h2 className="mb-2 text-[13px] font-semibold text-ink-3">{group.title}</h2>
                <ul>
                  {group.books.map((b) => (
                    <li key={b.code}>
                      <button
                        type="button"
                        onClick={() => setUsfm(b.usfm)}
                        aria-current={b.usfm === book.usfm ? "true" : undefined}
                        className={`w-full truncate rounded-lg px-2.5 py-1.5 text-left text-[14px] transition-colors ${
                          b.usfm === book.usfm ? "bg-sunk font-medium text-ink" : "text-ink-2 hover:bg-sunk hover:text-ink"
                        }`}
                      >
                        {lang === "vi" ? b.vi : b.en}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null
          )}
        </nav>

        <section aria-live="polite">
          <h2 className="mb-1 font-display text-[26px] leading-tight text-ink">{lang === "vi" ? book.vi : book.en}</h2>
          <p className="mb-5 text-[13px] text-ink-3">
            {book.chapters.length} {lang === "vi" ? "chương" : "chapters"} · {(lang === "vi" ? book.verses.vi1926 : book.verses.enweb).toLocaleString("en-US")}{" "}
            {lang === "vi" ? "câu" : "verses"}
          </p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(46px,1fr))] gap-2">
            {book.chapters.map((verses, i) => {
              const n = i + 1;
              const here = last?.usfm === book.usfm && last.chapter === n;
              return (
                <Link
                  prefetch={false}
                  key={n}
                  href={`/read/${chapterId(book.usfm, n)}`}
                  title={`${verses} ${lang === "vi" ? "câu" : "verses"}`}
                  className={`grid h-11 place-items-center rounded-lg border text-[14px] tabular-nums transition-colors ${
                    here ? "border-transparent bg-ink font-medium text-bg" : "border-rule text-ink-2 hover:border-rule-strong hover:text-ink"
                  }`}
                >
                  {n}
                </Link>
              );
            })}
          </div>
          <p className="mt-8 text-[13px] leading-relaxed text-ink-3">
            {lang === "vi"
              ? "Truyền Thống 1926 và World English Bible thuộc phạm vi công cộng. Bản Hiện Đại 2015 © Biblica, Inc., dùng theo CC BY-SA 4.0."
              : "Bản Truyền Thống 1926 and the World English Bible are public domain. The Contemporary Vietnamese 2015 is © Biblica, Inc., used under CC BY-SA 4.0."}
          </p>
        </section>
      </div>
    </main>
  );
}

export type { ScriptureBook, ScriptureToc };
