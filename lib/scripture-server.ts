import "server-only";
import { cache } from "react";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { chapterPath, type ChapterText, type ScriptureToc } from "./scripture";

// Request-scoped memoization: metadata and the page share a read. No persistent
// cache for private data, and a missing development build is never cached forever.
export const readScriptureToc = cache(async (): Promise<ScriptureToc | null> => {
  try {
    return JSON.parse(await readFile(join(process.cwd(), "public/scripture/toc.json"), "utf8"));
  } catch { return null; }
});

export const readChapterText = cache(async (code: string, chapter: number): Promise<ChapterText | null> => {
  // Only trusted canon codes, never a user-provided filesystem path.
  if (!/^[A-Z0-9]{3}$/.test(code) || !Number.isInteger(chapter) || chapter < 1 || chapter > 150) return null;
  try {
    return JSON.parse(await readFile(join(process.cwd(), "public", chapterPath(code, chapter)), "utf8"));
  } catch { return null; }
});
