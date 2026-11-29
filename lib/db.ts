/**
 * Postgres on Neon, over its HTTP driver: one round trip per query, no pool
 * to manage in serverless functions. Server-side only.
 */

import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

let client: NeonQueryFunction<false, false> | null = null;

export function db() {
  if (!client) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set.");
    client = neon(url);
  }
  return client;
}

/** The tables the sync route reads and writes. Names are only ever taken from this list. */
export const COLLECTIONS = ["articles", "highlights", "glosses", "briefs", "progress", "settings"] as const;
export type Collection = (typeof COLLECTIONS)[number];
export const isCollection = (v: unknown): v is Collection => typeof v === "string" && (COLLECTIONS as readonly string[]).includes(v);

export type PushRow = { id: string; article_id: string; data: unknown; deleted: boolean; doc?: unknown };
export type PullRow = { id: string; articleId: string; data: unknown; deleted: boolean };

/**
 * Whose rows these are.
 *
 * `readerId` is the anonymous UUID the device made before anyone signed in;
 * `userId` is the account that has claimed it, or null. A signed-in device sends
 * both, and a claim only counts when the UUID has no other owner (claimReader),
 * so knowing a UUID is not enough to read a shelf an account has claimed.
 */
export type Reader = { readerId: string; userId: string | null };

/** The one query function, named so a test can hand claimReader a stand-in. */
type Sql = ReturnType<typeof db>;

/* ---------- readers: the anonymous UUID and the account that claims it ---------- */

/**
 * Record the reader, and the account's claim on it if there is one.
 *
 * The first account to claim a UUID owns it for good: a second account sending the
 * same UUID is refused, which is what stops a UUID that leaked (a shared link, a
 * copied profile) from being used to read a stranger's shelf.
 *
 * Called by every request to the shelf, which is what makes the claim happen the
 * first time a reader signs in rather than in a separate step a client could skip.
 * The insert has no ON CONFLICT update on `user_id`, so two accounts claiming at
 * the same instant cannot overwrite each other: the second insert conflicts and
 * changes nothing.
 *
 * Returns false when another account already owns the UUID.
 */
export async function claimReader(r: Reader, sql: Sql = db()): Promise<boolean> {
  const { readerId, userId } = r;
  await sql.query(
    `insert into readers (reader_id, user_id, created_at, claimed_at, last_device_at)
     values ($1, $2, now(), case when $2::text is null then null else now() end, now())
     on conflict (reader_id) do update set
       user_id = coalesce(readers.user_id, excluded.user_id),
       claimed_at = coalesce(readers.claimed_at, excluded.claimed_at),
       last_device_at = now()
     where readers.user_id is null or readers.user_id = excluded.user_id or excluded.user_id is null`,
    [readerId, userId]
  );
  const rows = await sql.query("select user_id from readers where reader_id = $1", [readerId]);
  const owner = rows.length ? (rows[0].user_id ? String(rows[0].user_id) : null) : null;
  if (!userId) return true;
  if (owner !== userId) return false;
  // A shelf kept before the reader id existed is filed under the account's own id.
  // Claiming that name too means a reader who signs in on a new browser finds the
  // shelf they already had, not an empty one that looks like loss.
  await sql.query(
    `insert into readers (reader_id, user_id, created_at, claimed_at)
     values ($1, $1, now(), now())
     on conflict (reader_id) do update set user_id = coalesce(readers.user_id, excluded.user_id)`,
    [userId]
  );
  return true;
}

/** Note that this device is still writing. */
export async function touchReader(r: Reader): Promise<void> {
  await claimReader(r);
}

/** Which reader ids an account can see: the one on this device, and any it has claimed. */
export async function readersOfAccount(userId: string): Promise<string[]> {
  const rows = await db().query("select reader_id from readers where user_id = $1", [userId]);
  return rows.map((r) => String(r.reader_id));
}

/** Rows changed since `since` in every collection, tombstones included, plus the server clock to pull from next time. */
export async function pullRows(r: Reader, since: string): Promise<{ now: string; changes: Record<Collection, PullRow[]> }> {
  const sql = db();
  const { readerId, userId } = r;
  const [clock, ...results] = await sql.transaction([
    sql.query("select now() as now"),
    ...COLLECTIONS.map((t) =>
      sql.query(
        `select id, article_id, data, deleted from ${t}
         where (reader_id = $1 or ($2::text is not null and reader_id in (select reader_id from readers where user_id = $2)))
           and updated_at > $3 order by updated_at`,
        [readerId, userId, since]
      )
    ),
  ]);
  const changes = Object.fromEntries(
    COLLECTIONS.map((t, i) => [
      t,
      (results[i] as Record<string, unknown>[]).map((r) => ({ id: String(r.id), articleId: String(r.article_id), data: r.deleted ? null : r.data, deleted: Boolean(r.deleted) })),
    ])
  ) as Record<Collection, PullRow[]>;
  return { now: new Date((clock as { now: string }[])[0].now).toISOString(), changes };
}

/** Upsert every collection's rows in one transaction. The server stamps the time, so the latest write wins. */
export async function pushRows(r: Reader, changes: Partial<Record<Collection, PushRow[]>>): Promise<void> {
  const sql = db();
  const { readerId, userId } = r;
  const queries = Object.entries(changes)
    .filter(([t, rows]) => isCollection(t) && rows?.length)
    .map(([t, rows]) => sql.query(upsert(t as Collection), [readerId, userId, JSON.stringify(rows)]));
  // A text taken off the shelf takes its painted cover with it.
  const gone = (changes.articles ?? []).filter((r) => r.deleted).map((r) => r.id);
  if (gone.length) queries.push(sql.query("delete from covers where reader_id = $1 and id = any($2::text[])", [readerId, gone]));
  if (queries.length) await sql.transaction(queries);
}

/** One article's full text. */
export async function articleDoc(r: Reader, id: string): Promise<unknown | null> {
  const rows = await db().query(
    `select doc from articles
     where (reader_id = $1 or ($2::text is not null and reader_id in (select reader_id from readers where user_id = $2)))
       and id = $3 and not deleted and doc is not null`,
    [r.readerId, r.userId, id]
  );
  return rows.length ? rows[0].doc : null;
}

/** One statement per table: unpack the JSON array of rows and upsert them all. An article pushed without its text keeps the stored one. */
function upsert(table: Collection): string {
  const isArticles = table === "articles";
  return `insert into ${table} (reader_id, user_id, id, article_id, data, deleted, updated_at${isArticles ? ", doc" : ""})
    select $1, $2, r.id, r.article_id, r.data, r.deleted, now()${isArticles ? ", r.doc" : ""}
    from jsonb_to_recordset($3::jsonb) as r(id text, article_id text, data jsonb, deleted boolean${isArticles ? ", doc jsonb" : ""})
    on conflict (reader_id, id) do update set
      article_id = excluded.article_id, data = excluded.data, deleted = excluded.deleted, updated_at = now()${
        isArticles ? ", doc = case when excluded.deleted then null else coalesce(excluded.doc, articles.doc) end" : ""
      }`;
}

/* ---------- painted covers ---------- */

export async function saveCover(r: Reader, id: string, jpeg: Uint8Array): Promise<void> {
  await db().query(
    `insert into covers (reader_id, user_id, id, jpeg) values ($1, $2, $3, $4)
     on conflict (reader_id, id) do update set jpeg = excluded.jpeg, created_at = now()`,
    [r.readerId, r.userId, id, Buffer.from(jpeg).toString("base64")]
  );
}

export async function loadCover(r: Reader, id: string): Promise<Uint8Array | null> {
  const rows = await db().query("select jpeg from covers where reader_id = $1 and id = $2", [r.readerId, id]);
  return rows.length ? Uint8Array.from(Buffer.from(String(rows[0].jpeg), "base64")) : null;
}

/* ---------- agent tokens ---------- */

export type AgentToken = { id: string; label: string; createdAt: string; lastUsedAt: string | null };

export async function createToken(userId: string, id: string, hash: string, label: string): Promise<void> {
  await db().query("insert into agent_tokens (id, user_id, hash, label) values ($1, $2, $3, $4)", [id, userId, hash, label]);
}

export async function listTokens(userId: string): Promise<AgentToken[]> {
  const rows = await db().query("select id, label, created_at, last_used_at from agent_tokens where user_id = $1 and not revoked order by created_at desc", [userId]);
  return rows.map((r) => ({ id: String(r.id), label: String(r.label), createdAt: new Date(r.created_at).toISOString(), lastUsedAt: r.last_used_at ? new Date(r.last_used_at).toISOString() : null }));
}

export async function revokeToken(userId: string, id: string): Promise<boolean> {
  const rows = await db().query("update agent_tokens set revoked = true where user_id = $1 and id = $2 and not revoked returning id", [userId, id]);
  return rows.length > 0;
}

/** The reader a token belongs to, noting that it was used. Null for an unknown or revoked token. */
export async function tokenUser(hash: string): Promise<{ userId: string; label: string } | null> {
  const rows = await db().query("update agent_tokens set last_used_at = now() where hash = $1 and not revoked returning user_id, label", [hash]);
  return rows.length ? { userId: String(rows[0].user_id), label: String(rows[0].label ?? "") } : null;
}

/* ---------- the library, for an agent ---------- */

export type ShelfRow = { id: string; data: Record<string, unknown>; pct: number };

/**
 * Every text on a reader's shelf, with how far they've read.
 *
 * An agent reaches here with the account's Clerk id, never with a device's UUID:
 * the shelf belongs to the account, and it includes every reader id the account
 * has claimed — the anonymous one this browser made, and the account's own.
 */
export async function shelfOf(userId: string): Promise<ShelfRow[]> {
  const rows = await db().query(
    `select a.id, a.data, p.data as progress from articles a
     left join progress p on p.reader_id = a.reader_id and p.id = a.id and not p.deleted
     where (a.reader_id = $1 or a.reader_id in (select reader_id from readers where user_id = $1))
       and not a.deleted order by a.updated_at desc`,
    [userId]
  );
  return rows.map((r) => ({ id: String(r.id), data: (r.data ?? {}) as Record<string, unknown>, pct: Number((r.progress as { pct?: number } | null)?.pct ?? 0) }));
}

/** Put one imported text on a reader's shelf, as their browser would: the next sync brings it down. */
export async function shelveForUser(userId: string, item: { id: string }, doc: unknown): Promise<void> {
  // On the account's own reader id, which is the one an agent's account claims.
  await db().query(
    `insert into articles (reader_id, user_id, id, article_id, data, doc, deleted, updated_at)
     values ($1, $1, $2, $2, $3, $4, false, now())
     on conflict (reader_id, id) do update set data = excluded.data, doc = excluded.doc, deleted = false, updated_at = now()`,
    [userId, item.id, JSON.stringify(item), JSON.stringify(doc)]
  );
}
