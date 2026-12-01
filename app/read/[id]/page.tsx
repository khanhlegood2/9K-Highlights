import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Reader } from "@/components/reader/Reader";
import { Chapter } from "@/components/reader/Chapter";
import { sampleById } from "@/lib/samples";
import { bookByUsfm, chapterPath, parseChapterId } from "@/lib/scripture";
import { OG_IMAGE } from "@/lib/brand";
import type { ChapterText, ScriptureToc } from "@/lib/scripture";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * /read/jhn-3 — one chapter, in one of three translations.
 *
 * The scripture files are generated at build time into public/scripture and read
 * here from disk, so the first paint has the verses in it: a crawler, a shared
 * link and a slow connection all get the same page.
 *
 * The route is dynamic on purpose. Pre-rendering 1,189 chapters into the build
 * triples its length and puts a megabyte of HTML in every deployment, and the
 * whole point of these files is that a chapter costs one small request.
 */
type Props = { params: Promise<{ id: string }> };

const ROOT = join(process.cwd(), "public");

async function toc(): Promise<ScriptureToc | null> {
  try {
    return JSON.parse(await readFile(join(ROOT, "scripture/toc.json"), "utf8")) as ScriptureToc;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const sample = sampleById(id);
  if (sample) {
    const title = `${sample.title}, glossed`;
    const description = sample.dek ?? `${sample.title}${sample.author ? `, by ${sample.author}` : ""}. Highlight any line and ask us anything.`;
    return {
      title,
      description,
      alternates: { canonical: `/read/${id}` },
      openGraph: { title, description, url: `/read/${id}`, type: "article", images: [OG_IMAGE] },
      twitter: { card: "summary_large_image", title, description, images: [OG_IMAGE.url] },
    };
  }
  const at = parseChapterId(id);
  const t = await toc();
  const book = at && t ? bookByUsfm(t, at.usfm) : null;
  if (!at || !book || at.chapter > book.chapters.length) return { robots: { index: false } };
  const title = `${book.vi} ${at.chapter} — ${book.en} ${at.chapter}, glossed`;
  const description = `${book.en} ${at.chapter}, read in Bản Truyền Thống 1926, the Biblica 2015 Vietnamese or the World English Bible. Highlight a verse and ask us anything.`;
  return {
    title,
    description,
    alternates: { canonical: `/read/${id}` },
    openGraph: { title, description, url: `/read/${id}`, type: "article", images: [OG_IMAGE] },
    twitter: { card: "summary_large_image", title, description, images: [OG_IMAGE.url] },
  };
}

export default async function ReadPage({ params }: Props) {
  const { id } = await params;
  // Three texts ship with the app; everything else here is a chapter of scripture
  // or a text of the reader's own.
  const sample = sampleById(id);
  if (sample) return <Reader id={id} initial={sample} />;
  const at = parseChapterId(id);
  const t = await toc();
  const book = at && t ? bookByUsfm(t, at.usfm) : null;

  // Not a chapter: an imported PDF, a pasted page, a text picked up on another
  // device. Only the reader can say which — it lives in their browser or their
  // account — so the server ships the shell and the reader looks it up. That is
  // what this route did before the canon was added, and 404ing here hid every
  // imported text behind "Nothing written here".
  if (!at || !book || !t || at.chapter < 1 || at.chapter > book.chapters.length) {
    // A chapter of a book that exists, whose text did not get generated, is a
    // broken build and not a reader's text: that one is still a 404.
    if (at && t && bookByUsfm(t, at.usfm)) notFound();
    return <Reader id={id} initial={null} />;
  }

  let text: ChapterText | null = null;
  try {
    text = JSON.parse(await readFile(join(ROOT, chapterPath(book.code, at.chapter)), "utf8")) as ChapterText;
  } catch {
    text = null;
  }
  // No files: the build that publishes them did not run. Say so rather than 404.
  if (!text) notFound();

  return <Chapter id={id} book={book} chapter={at.chapter} toc={t} text={text} />;
}
