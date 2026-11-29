import { recentPublications, publicationsOfArticle } from "@/lib/db";
import { readerFrom } from "@/lib/reader";

export const runtime = "nodejs";

/**
 * What has been published, for anyone — no account, no cookie, no reader id.
 *
 * The reader, when there is one, is used only to say whether a note is the
 * caller's own and whether they have liked it. Nothing else about the caller is
 * read, and no shelf is consulted: a public note is a copy, not a pointer.
 *
 *   /api/publications            the newest notes, site-wide
 *   /api/publications?article=id the notes on one text
 */
export async function GET(req: Request) {
  const viewer = await readerFrom(req).catch(() => null);
  const article = new URL(req.url).searchParams.get("article");
  // A deployment with no database has published nothing, which is not an error:
  // the shelf works without one, and so must this.
  const notes = await (article
    ? publicationsOfArticle(article.slice(0, 120), viewer)
    : recentPublications(viewer, 30)
  ).catch(() => []);
  return Response.json({ notes }, { headers: { "cache-control": "no-store" } });
}
