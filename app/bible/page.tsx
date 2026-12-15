import { readScriptureToc as toc } from "@/lib/scripture-server";
import type { Metadata } from "next";
import { TopBar } from "@/components/ui/TopBar";
import { Scripture } from "@/components/bible/Scripture";

/** The canon, to browse: every book, every chapter, one click from reading it. */
export const metadata: Metadata = {
  title: "Scripture, glossed",
  description:
    "The 66 books of the Bible, a chapter at a time, in Bản Truyền Thống 1926, Biblica’s Contemporary Vietnamese 2015 and the World English Bible. Highlight a verse and ask us anything.",
  alternates: { canonical: "/bible" },
};


export default async function BiblePage() {
  const t = await toc();
  return (
    <div className="relative z-[1] min-h-dvh">
      <TopBar here="bible" />
      {t ? (
        <Scripture toc={t} />
      ) : (
        <main id="main-content" tabIndex={-1} className="mx-auto max-w-[46rem] px-6 pt-[calc(var(--topbar-h)+64px)]">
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
