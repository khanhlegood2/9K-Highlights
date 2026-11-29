import { addComment, commentsOf, deleteComment, getPublication, toggleLike } from "@/lib/db";
import { claimedReader, readerFrom } from "@/lib/reader";
import { allow, clientId } from "@/lib/ratelimit";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ slug: string }> };

/**
 * One public note: read by anyone, acted on by a signed-in reader.
 *
 * GET needs nothing. POST is like / comment / withdraw-a-comment, and every one
 * of those needs an account: the reader chose read-open, write-signed-in, so
 * there is a name against anything that changes the note.
 */
export async function GET(req: Request, ctx: Ctx) {
  const { slug } = await ctx.params;
  const viewer = await readerFrom(req).catch(() => null);
  const note = await getPublication(slug, viewer);
  if (!note) return Response.json({ error: "Not found." }, { status: 404 });
  return Response.json({ note, comments: await commentsOf(slug, viewer?.userId ?? null) }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request, ctx: Ctx) {
  const { slug } = await ctx.params;
  const reader = await claimedReader(req);
  if (!reader) return Response.json({ error: "No reader identified." }, { status: 401 });
  if (!reader.userId) return Response.json({ error: "Sign in to do that.", needAccount: true }, { status: 403 });

  const note = await getPublication(slug, reader);
  if (!note) return Response.json({ error: "Not found." }, { status: 404 });

  let body: { op?: string; body?: string; id?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Body must be JSON." }, { status: 400 });
  }

  if (body.op === "like") {
    if (!allow(`like:${reader.userId}`, 60, 60_000)) return Response.json({ error: "Slow down." }, { status: 429 });
    return Response.json(await toggleLike(slug, reader.readerId));
  }

  if (body.op === "uncomment") {
    const ok = await deleteComment(reader.userId, String(body.id ?? "").slice(0, 60));
    return Response.json({ ok }, { status: ok ? 200 : 403 });
  }

  if (body.op === "comment") {
    // Two windows: one per reader, one per address, so many accounts on one
    // network cannot flood a note either.
    if (!allow(`comment:${reader.userId}`, 10, 60_000) || !allow(`comment-ip:${clientId(req)}`, 20, 60_000)) {
      return Response.json({ error: "Too many comments. Wait a minute." }, { status: 429 });
    }
    const text = typeof body.body === "string" ? body.body.trim().slice(0, 2000) : "";
    if (!text) return Response.json({ error: "Say something." }, { status: 400 });
    const id = crypto.randomUUID();
    const author = note.mine ? note.author : await nameOf(reader.userId);
    const comment = await addComment({
      slug,
      id,
      readerId: reader.readerId,
      userId: reader.userId,
      author,
      body: text,
    });
    return Response.json({ comment, ok: true });
  }

  return Response.json({ error: "Unknown op." }, { status: 400 });
}

/** The commenter's display name, from Clerk. Falls back rather than failing. */
async function nameOf(userId: string): Promise<string> {
  try {
    const { clerkClient } = await import("@clerk/nextjs/server");
    const user = await (await clerkClient()).users.getUser(userId);
    return (user.fullName || user.firstName || user.username || "A Game9K reader").slice(0, 60);
  } catch {
    return "A Game9K reader";
  }
}
