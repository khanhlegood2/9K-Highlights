import type { Metadata } from "next";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { TopBar } from "@/components/ui/TopBar";
import { Scripture } from "@/components/bible/Scripture";
import type { ScriptureToc } from "@/lib/scripture";

/** The canon, to browse: every book, every chapter, one click from reading it. */
export const metadata: Metadata = {
  title: "Scripture, glossed",
  description:
    "The 66 books of the Bible, a chapter at a time, in Bản Truyền Thống 1926, Biblica’s Contemporary Vietnamese 2015 and the World English Bible. Highlight a verse and ask us anything.",
  alternates: { canonical: "/bible" },
};

async function toc(): Promise<ScriptureToc | null> {
  try {
    return JSON.parse(await readFile(join(process.cwd(), "public/scripture/toc.json"), "utf8")) as ScriptureToc;
  } catch {
    return null;
  }
}

export default async function BiblePage() {
  const t = await toc();
  return (
    <div className="relative z-[1] min-h-dvh">
      <TopBar here="bible" />
      {t ? (
        <Scripture toc={t} />
      ) : (
        <main className="mx-auto max-w-[46rem] px-6 pt-[calc(var(--topbar-h)+64px)]">
          <h1 className="font-display text-[30px] text-ink">Scripture is not built into this copy.</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-2">
            The 66 books are generated at build time by <code>npm run scripture</code> into <code>public/scripture</code>. Run it once, or build with{" "}
            <code>npm run vercel:build</code>, and this page has something to show.
          </p>
        </main>
      )}
    </div>
  );
}
