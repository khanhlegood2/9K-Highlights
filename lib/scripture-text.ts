import type { Article, Block } from "./article";
import { chapterId, verseId, type ChapterText, type ScriptureBook, type Tongue } from "./scripture";

/**
 * A chapter of the Bible as this reader's own document model.
 *
 * One verse is one block, and its id is the verse — `jhn-3-16` — in every
 * translation. That is what makes the editions useful side by side: a highlight
 * made on John 3:16 in the 1926 text is the same anchor as John 3:16 in the
 * English, so switching translation keeps every mark where it was made.
 */

const EDITION_FOR: Record<Tongue, keyof ChapterText> = { vi1926: "vi1926", viovcb: "viovcb", en: "enweb" };

export type ScriptureSource = {
  /** "Bản Truyền Thống 1926", "World English Bible". */
  name: string;
  url: string;
  /** The line the footer must carry. CC BY-SA requires it in full. */
  notice: string;
};

export const SOURCES: Record<Tongue, ScriptureSource> = {
  vi1926: {
    name: "Bản Truyền Thống 1926",
    url: "https://ebible.org/Scriptures/vie1934_usfm.zip",
    notice: "Bản Truyền Thống 1926, phạm vi công cộng (public domain), theo eBible.org.",
  },
  viovcb: {
    name: "Biblica® Thiên Ban Kinh Thánh Hiện Đại™ 2015",
    url: "https://github.com/BibleAquifer/BiblicaOpenVietnameseContemporaryBible2015",
    notice:
      "Biblica® Thiên Ban Kinh Thánh Hiện Đại™ (Biblica® Open Vietnamese Contemporary Bible 2015)\n" +
      "Copyright © 1982, 1987, 1994, 2005, 2015 by Biblica, Inc. Used by permission. All rights reserved worldwide.\n" +
      "Bản dịch này được phát hành theo giấy phép Creative Commons Attribution-ShareAlike 4.0 (CC BY-SA 4.0).\n" +
      "Bản văn ở đây được chép lại nguyên văn, không sửa; phần đánh số câu và chia đoạn do Game9K thêm vào. " +
      "Việc Game9K dùng bản dịch này không có nghĩa Biblica, Inc. bảo trợ hay chứng thực Game9K.",
  },
  en: {
    name: "World English Bible",
    url: "https://ebible.org/web/",
    notice: "World English Bible, public domain (CC0), via Bible Aquifer.",
  },
};

const TITLE: Record<Tongue, (b: ScriptureBook, chapter: number) => { title: string; dek: string }> = {
  vi1926: (b, c) => ({ title: `${b.vi} ${c}`, dek: `Chương ${c} · ${b.chapters.length} chương · Bản Truyền Thống 1926` }),
  viovcb: (b, c) => ({ title: `${b.vi} ${c}`, dek: `Chương ${c} · ${b.chapters.length} chương · Bản Hiện Đại 2015` }),
  en: (b, c) => ({ title: `${b.en} ${c}`, dek: `Chapter ${c} of ${b.chapters.length} · World English Bible` }),
};

/**
 * The chapter as an article.
 *
 * `text` may hold more editions than the one asked for — the chapter file does —
 * and only the chosen one is read here. A verse a translation leaves out leaves a
 * hole; holes stay out of the document so a chapter is never full of empty lines,
 * which means paragraph numbers on those four chapters run on past the gap. The
 * block id keeps the verse number, so a citation still resolves.
 */
export function chapterArticle(book: ScriptureBook, chapter: number, text: ChapterText, tongue: Tongue): Article {
  const verses = text[EDITION_FOR[tongue]] ?? [];
  const { title, dek } = TITLE[tongue](book, chapter);
  const blocks: Block[] = verses
    .map((v, i): Block | null =>
      v ? { id: verseId(book.usfm, chapter, i + 1), type: "p", runs: [{ text: v }] } : null
    )
    .filter((b): b is Block => b !== null);
  const source = SOURCES[tongue];
  return {
    id: chapterId(book.usfm, chapter),
    title,
    dek,
    author: tongue === "en" ? "Scripture" : "Kinh Thánh",
    published: tongue === "viovcb" ? "2015" : tongue === "vi1926" ? "1926" : "",
    source: source.name,
    sourceUrl: source.url,
    blocks,
    origin: "sample",
  };
}

/**
 * Starter questions for a chapter. The general ones ("what is the core argument")
 * are written for an essay; a chapter of scripture wants its own.
 */
export function scriptureQuestions(lang: "vi" | "en"): string[] {
  return lang === "vi"
    ? ["Ý chính của chương này là gì?", "Những chỗ khó hiểu, và vì sao?", "Chương này nối với chương trước thế nào?"]
    : ["What is this chapter doing?", "What is hardest to understand here, and why?", "How does this connect to the chapter before it?"];
}
