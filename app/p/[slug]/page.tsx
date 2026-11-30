import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getPublication, commentsOf, remixesOf } from "@/lib/db";
import { SITE_URL } from "@/lib/brand";
import { Shell } from "./Shell";

/**
 * /p/<slug> — one shared note, read by anyone.
 *
 * No account, no cookie, no reader id: this page is the point of publishing. It
 * is rendered on the server so a crawler, a shared link and a slow connection
 * all get the note in the first paint, and it reads only the publication — a
 * copy — never anyone's shelf.
 *
 * `dynamic` because a note can be taken down at any moment, and a cached page
 * would keep serving a link its author revoked.
 */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const note = await getPublication(slug, null).catch(() => null);
  if (!note) return { title: "Not found", robots: { index: false } };

  const said = note.snapshot.question || note.snapshot.quote || note.snapshot.text || note.title;
  const title = `${clip(said, 70)} — ${note.title}`;
  const description = note.snapshot.turns?.[0]?.content
    ? clip(note.snapshot.turns[0].content.replace(/[*_#>`]/g, ""), 200)
    : `A note shared by ${note.author} on ${note.title}.`;

  return {
    title,
    description,
    alternates: { canonical: `/p/${note.slug}` },
    openGraph: {
      type: "article",
      siteName: "Game9K",
      title,
      description,
      url: `${SITE_URL}/p/${note.slug}`,
      publishedTime: note.createdAt,
      authors: [note.author],
      // No `images` here: the card is drawn per note by ./opengraph-image.tsx, and
      // naming a picture here would replace it with the generic one. Twitter is told
      // the same, and the file's card is discovered and filled in by Next.
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function SharedNotePage({ params }: Props) {
  const { slug } = await params;
  const note = await getPublication(slug, null).catch(() => null);
  if (!note) notFound();
  const comments = await commentsOf(slug, null).catch(() => []);
  // Who has copied this note, drawn here rather than fetched: the credit and the
  // copies are part of what the page says, and a crawler reads them too.
  const copies = (await remixesOf(slug).catch(() => [])).map((c) => ({
    slug: c.slug,
    author: c.author,
    said: (c.snapshot.question || c.snapshot.quote || c.snapshot.text || c.title).slice(0, 90),
  }));

  return (
    <main className="mx-auto w-full max-w-[680px] px-6 pb-24 pt-10 sm:px-8">
      <p className="text-[13px] text-ink-3">
        <Link href="/" className="transition-colors hover:text-ink">
          Game9K
        </Link>
        {" · "}
        <Link href={`/read/${note.articleId}`} className="transition-colors hover:text-ink">
          {note.title}
        </Link>
      </p>
      <Shell note={note} comments={comments} copies={copies} />
    </main>
  );
}
