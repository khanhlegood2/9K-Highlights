import { ownsPublication, publicationsFor, publishNote, publicationSlug, republishNote, unpublishNote } from "@/lib/db";
import { claimedReader } from "@/lib/reader";
import { allow, clientId } from "@/lib/ratelimit";

export const runtime = "nodejs";

/** A note: its quote, its question and its turns, as the reader wrote it. */
type Note = {
  quote?: string;
  question?: string;
  action?: string;
  turns?: { role: string; content: string }[];
  at?: string;
  color?: string;
  text?: string;
};

const cap = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");

/**
 * Which of this reader's notes are already public, for the switch in the margin.
 *
 * Only the reader's own publications, and only the three fields the switch needs:
 * the note's kind, its id, and its link. No note body, so a page with twenty notes
 * on it does not carry twenty answers over the wire to draw twenty locks.
 */
export async function GET(req: Request) {
  const articleId = new URL(req.url).searchParams.get("article") ?? "";
  // Which notes on this text are public is public information: a reader must see
  // the ones they just published after a reload, and the ones someone else did.
  // No claim is made here, so a broken session cannot empty the list and leave
  // every switch reading "Private" over a note that has a live link.
  const notes = articleId ? await publicationsFor(articleId.slice(0, 120)).catch(() => []) : [];
  return Response.json({ notes }, { headers: { "cache-control": "no-store" } });
}

/**
 * Publish a note, or take it down again.
 *
 * Publishing needs an account, not just a shelf. An anonymous reader has a UUID
 * and may keep notes, but a public note carries a name and a time, and there is
 * no name to carry: the request is refused here rather than publishing a note
 * credited to nobody.
 */
/** The account's display name, as Clerk knows it. */
async function accountName(userId: string): Promise<string> {
  try {
    const { clerkClient } = await import("@clerk/nextjs/server");
    const user = await (await clerkClient()).users.getUser(userId);
    return (user.fullName || user.firstName || user.username || "A Game9K reader").slice(0, 60);
  } catch {
    return "A Game9K reader";
  }
}

export async function POST(req: Request) {
  const reader = await claimedReader(req);
  if (!reader) return Response.json({ error: "No reader identified." }, { status: 401 });
  if (!reader.userId) return Response.json({ error: "Sign in to publish a note.", needAccount: true }, { status: 403 });

  if (!allow(`publish:${reader.userId}`, 30, 60_000) || !allow(`publish-ip:${clientId(req)}`, 60, 60_000)) {
    return Response.json({ error: "Too many publishes. Wait a minute." }, { status: 429 });
  }

  let body: {
    kind?: string;
    sourceId?: string;
    articleId?: string;
    title?: string;
    note?: Note;
    unpublish?: string;
    /** The note's existing public link, when this is an edit rather than a first publish. */
    slug?: string;
  };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Body must be JSON." }, { status: 400 });
  }

  // Take down: the slug is the reader's own, and unpublishNote checks the owner.
  if (typeof body.unpublish === "string" && body.unpublish) {
    const gone = await unpublishNote(body.unpublish.slice(0, 40), reader);
    if (!gone) return Response.json({ error: "That note is not yours to take down." }, { status: 403 });
    return Response.json({ ok: true, slug: null });
  }

  const kind = body.kind === "highlight" ? "highlight" : body.kind === "gloss" ? "gloss" : null;
  const sourceId = cap(body.sourceId, 120);
  const articleId = cap(body.articleId, 120);
  const title = cap(body.title, 300).trim();
  if (!kind || !sourceId || !articleId || !title) {
    return Response.json({ error: "kind, sourceId, articleId and title are required." }, { status: 400 });
  }

  // The note itself, cut down to what a public page draws. Nothing here is
  // trusted to be shaped: each field is coerced or dropped.
  const note = body.note ?? {};
  const snapshot = {
    quote: cap(note.quote, 2000),
    question: cap(note.question, 2000),
    action: cap(note.action, 40),
    at: cap(note.at, 200),
    color: cap(note.color, 20),
    text: cap(note.text, 8000),
    turns: Array.isArray(note.turns)
      ? note.turns
          .slice(0, 40)
          .map((t) => ({ role: t?.role === "user" ? "user" : "assistant", content: cap(t?.content, 8000) }))
          .filter((t) => t.content)
      : [],
  };
  if (!snapshot.quote && !snapshot.question && !snapshot.text && !snapshot.turns.length) {
    return Response.json({ error: "The note is empty." }, { status: 400 });
  }

  // The name on a public note is the account's, not the request's: a client must
  // not be able to publish under someone else's name. Clerk is the only source,
  // and a lookup that fails leaves the note under a neutral byline, never under
  // whatever the body asked for.
  const author = await accountName(reader.userId);

  // Already published? Then this is an edit, and the public page must follow it —
  // under the same link. Without this, a note people were sent keeps showing words
  // its reader has since replaced, or a follow-up they asked afterwards.
  const editing = typeof body.slug === "string" && body.slug ? body.slug.slice(0, 40) : "";
  if (editing && (await ownsPublication(editing, reader))) {
    await republishNote(editing, { title, author, snapshot });
    return Response.json({ ok: true, slug: editing, updated: true });
  }

  const slug = await publishNote({
    readerId: reader.readerId,
    userId: reader.userId,
    kind,
    sourceId,
    articleId,
    title,
    author,
    snapshot,
    slug: publicationSlug(),
  });
  return Response.json({ ok: true, slug });
}
