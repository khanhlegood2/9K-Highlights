import { noDb, isCollection, pullRows, pushRows, schemaGaps, touchReader, type Collection, type PushRow } from "@/lib/db";
import { claimedReader } from "@/lib/reader";

export const runtime = "nodejs";

/** Vercel caps a request body at 4.5MB; the client batches below this. */
const MAX_BODY = 4_400_000;
const MAX_ROWS = 2000;
const MAX_DATA = 256_000;

type InRow = { id: string; articleId: string; data: unknown; deleted?: boolean; doc?: unknown };

/**
 * Pull: every row of the signed-in reader's that changed since `since`,
 * tombstones included. Article texts are left out; they are fetched one at a
 * time from /api/articles/[id], so a big shelf never makes a huge response.
 */
export async function GET(req: Request) {
  // The anonymous UUID is enough to sync: a reader who has not signed in still
  // keeps their shelf in the account, under the id their device made.
  const off = noDb();
  if (off) return off;
  const reader = await claimedReader(req);
  if (!reader) return Response.json({ error: "No reader identified." }, { status: 401 });
  await touchReader(reader).catch(() => {});
  const raw = new URL(req.url).searchParams.get("since");
  const since = raw && !Number.isNaN(Date.parse(raw)) ? new Date(raw).toISOString() : "1970-01-01T00:00:00Z";
  try {
    return Response.json(await pullRows(reader, since));
  } catch (e) {
    return Response.json({ error: "The pull did not land.", detail: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

/** Push: upsert the rows a device changed. */
export async function POST(req: Request) {
  const off = noDb();
  if (off) return off;
  const reader = await claimedReader(req);
  if (!reader) return Response.json({ error: "No reader identified." }, { status: 401 });
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return Response.json({ error: "Too large." }, { status: 413 });

  let body: { changes?: Record<string, InRow[]> };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Body must be JSON." }, { status: 400 });
  }

  const changes: Partial<Record<Collection, PushRow[]>> = {};
  let count = 0;
  for (const [table, rows] of Object.entries(body.changes ?? {})) {
    if (!isCollection(table) || !Array.isArray(rows)) continue;
    changes[table] = rows.filter(valid).map((r) => ({
      id: r.id,
      article_id: r.articleId,
      data: r.deleted ? {} : r.data,
      deleted: Boolean(r.deleted),
      ...(table === "articles" ? { doc: r.deleted ? null : r.doc ?? null } : {}),
    }));
    count += changes[table].length;
  }
  if (count > MAX_ROWS) return Response.json({ error: "Too many rows in one push." }, { status: 413 });

  try {
    await pushRows(reader, changes);
  } catch (e) {
    // Say which table and why. A bare 500 is unreadable from the browser's side,
    // and the likely cause here — a database older than this file's schema — has
    // an exact answer that costs one extra query to give.
    const gaps = await schemaGaps().catch(() => null);
    const missing = gaps ? Object.entries(gaps) : [];
    if (missing.length) {
      return Response.json(
        {
          error: "The database is missing columns this build writes to.",
          missing,
          fix: "Redeploy, or run `npm run db:migrate` against DATABASE_URL.",
        },
        { status: 500 }
      );
    }
    return Response.json(
      {
        error: "The push did not land.",
        detail: e instanceof Error ? e.message : String(e),
        tables: Object.keys(changes),
        count,
      },
      { status: 500 }
    );
  }
  return Response.json({ ok: true, count });
}

function valid(r: InRow): boolean {
  if (!r || typeof r.id !== "string" || typeof r.articleId !== "string") return false;
  if (!r.id || r.id.length > 120 || !r.articleId || r.articleId.length > 120) return false;
  if (r.deleted) return true;
  return typeof r.data === "object" && r.data !== null && JSON.stringify(r.data).length <= MAX_DATA;
}
