"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { IntentLink } from "@/components/ui/IntentLink";
import { useLang } from "@/lib/store";
import { chapterId, chapterNeighbors, type ScriptureBook, type ScriptureToc, type Tongue } from "@/lib/scripture";

/** Continue from the passage itself, without returning to the top toolbar.
 * Intent prefetch avoids warming unseen next/previous routes on initial load. */
export function ChapterNavigation({ book, chapter, toc, tongue }: { book: ScriptureBook; chapter: number; toc: ScriptureToc; tongue: Tongue }) {
  const lang = useLang();
  const { prev, next } = chapterNeighbors(toc, book, chapter);
  const label = lang === "vi" ? "Tiếp tục đọc" : "Continue reading";
  return (
    <nav className="chapter-footer-nav focus-hide" aria-label={label}>
      <p className="mb-3 text-[13px] font-medium text-ink-3">{label}</p>
      <div className={`chapter-footer-links${!prev || !next ? " is-single" : ""}`}>
        {([prev, next] as const).map((target, index) => {
          if (!target) return null;
          const action = index === 0 ? (lang === "vi" ? "Chương trước" : "Previous chapter") : (lang === "vi" ? "Chương sau" : "Next chapter");
          const title = `${tongue === "en" ? target.book.en : target.book.vi} ${target.chapter}`;
          const Icon = index === 0 ? ChevronLeft : ChevronRight;
          return (
            <IntentLink
              key={index}
              href={`/read/${chapterId(target.book.usfm, target.chapter)}`}
              rel={index === 0 ? "prev" : "next"}
              aria-label={`${action}: ${title}`}
              className="chapter-footer-link group rounded-[14px] border border-rule bg-raised px-3.5 py-3 text-ink transition-colors hover:border-rule-strong hover:bg-pill"
            >
              <span className="flex items-center gap-1 text-[12px] text-ink-3">
                {index === 0 && <Icon size={15} aria-hidden />}
                {action}
                {index === 1 && <Icon size={15} aria-hidden />}
              </span>
              <span className="mt-1 block break-words font-display text-[17px] leading-snug">{title}</span>
            </IntentLink>
          );
        })}
      </div>
    </nav>
  );
}
