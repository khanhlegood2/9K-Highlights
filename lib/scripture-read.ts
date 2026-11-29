import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { chapterPath, type ChapterText, type ScriptureToc } from "./scripture";

/**
 * Reading a chapter on the server, for the agent server.
 *
 * The same files the reader's own pages are built from, so an agent quoting John
 * 3:16 and a reader highlighting it are reading the same words. Server only: this
 * imports node:fs. The files are generated at build time by
 * scripts/build-scripture.mjs; if that step did not run, this says so rather than
 * returning nothing.
 */

const TRANSLATIONS = ["vi1926", "viovcb", "enweb"] as const;
export type Translation = (typeof TRANSLATIONS)[number];

const TRANSLATION_NAME: Record<Translation, string> = {
  vi1926: "Bản Truyền Thống 1926",
  viovcb: "Biblica Contemporary Vietnamese 2015",
  enweb: "World English Bible",
};

const ROOT = () => join(process.cwd(), "public");
const TOC = () => join(ROOT(), "scripture/toc.json");

async function toc(): Promise<ScriptureToc | null> {
  try {
    return JSON.parse(await readFile(TOC(), "utf8")) as ScriptureToc;
  } catch {
    return null;
  }
}

/** A book from a USFM code, a name, or the first letters of one. */
export function findBook(all: ScriptureToc, input: string) {
  const q = input.trim().toLowerCase();
  if (!q) return null;
  return (
    all.books.find((b) => b.usfm.toLowerCase() === q) ??
    all.books.find((b) => b.code.toLowerCase() === q) ??
    all.books.find((b) => b.vi.toLowerCase() === q || b.en.toLowerCase() === q) ??
    all.books.find((b) => b.vi.toLowerCase().startsWith(q) || b.en.toLowerCase().startsWith(q)) ??
    null
  );
}

export type ChapterRead = {
  ok: true;
  book: string;
  bookVi: string;
  usfm: string;
  chapter: number;
  translation: Translation;
  total: number;
  verses: { verse: number; text: string }[];
};

export type ChapterError = { ok: false; error: string };

/**
 * One chapter, or the verses of it that were asked for.
 *
 * `query` is there for the book of Psalms: a chapter is up to 176 verses, and an
 * agent that only wants the verse about the shepherd should not have to carry the
 * whole thing into the conversation.
 */
export async function readChapter(args: Record<string, unknown>): Promise<ChapterRead | ChapterError> {
  const all = await toc();
  if (!all) return { ok: false, error: "The scripture files are not built on this server (npm run scripture)." };
  const book = findBook(all, String(args.book ?? ""));
  if (!book) {
    return {
      ok: false,
      error: `No book called "${String(args.book ?? "")}". Send a USFM code such as JHN, GEN, PSA, 1CO, or a name like John or Giăng.`,
    };
  }
  const chapter = Number(args.chapter);
  if (!Number.isInteger(chapter) || chapter < 1 || chapter > book.chapters.length) {
    return { ok: false, error: `${book.en} has ${book.chapters.length} chapters; ${chapter} is not one of them.` };
  }
  const translation = (TRANSLATIONS as readonly string[]).includes(String(args.translation)) ? (args.translation as Translation) : "enweb";

  let text: ChapterText;
  try {
    // chapterPath is the public URL ("/scripture/JOH/3.json"); drop its leading
    // slash, since join() would treat an absolute path as replacing the directory.
    text = JSON.parse(await readFile(join(ROOT(), chapterPath(book.code, chapter).replace(/^\//, "")), "utf8")) as ChapterText;
  } catch (e) {
    return { ok: false, error: `Could not read ${book.en} ${chapter} from this server: ${e instanceof Error ? e.message : String(e)}` };
  }

  const verses = text[translation] ?? [];
  const query = String(args.query ?? "").trim().toLowerCase();
  const from = Number(args.from) || 1;
  const to = Number(args.to) || verses.length;
  const picked: { verse: number; text: string }[] = [];
  verses.forEach((verseText, i) => {
    const verse = i + 1;
    if (!verseText || verse < from || verse > to) return;
    if (query && !verseText.toLowerCase().includes(query)) return;
    picked.push({ verse, text: verseText });
  });
  return { ok: true, book: book.en, bookVi: book.vi, usfm: book.usfm, chapter, translation, total: verses.length, verses: picked };
}

/** What the model reads: a citation per line, then the words. */
export function formatChapter(r: ChapterRead): string {
  if (!r.verses.length) return `Nothing in ${r.book} ${r.chapter} matched.`;
  const head = `${r.book} ${r.chapter} (${r.bookVi}), ${TRANSLATION_NAME[r.translation]}: ${r.verses.length} of ${r.total} verses.`;
  const body = r.verses.map((v) => `${r.usfm} ${r.chapter}:${v.verse} ${v.text}`).join("\n");
  return `${head}\n\n${body}`;
}
