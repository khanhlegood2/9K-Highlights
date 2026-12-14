/**
 * Postgres on Neon, over its HTTP driver: one round trip per query, no pool
 * to manage in serverless functions. Server-side only.
 */
import "server-only";

import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

let client: NeonQueryFunction<false, false> | null = null;

/** Without a database (a local run), the account routes answer this instead of failing. */
export function noDb(): Response | null {
  return process.env.DATABASE_URL ? null : Response.json({ error: "Accounts are not set up on this server.", code: "no_db" }, { status: 503 });
}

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

/* ---------- the shape of the database ---------- */

/**
 * The columns a synced table must have for a push to land.
 *
 * The health check used to ask only whether the tables existed, which it could
 * answer yes to while every write failed: `create table if not exists` does
 * nothing to a table that already exists, so a column added to this file later
 * never reaches a database created before it. This asks the columns themselves.
 */
export const SYNC_COLUMNS = {
  articles: ["reader_id", "user_id", "id", "article_id", "data", "deleted", "updated_at", "doc"],
  highlights: ["reader_id", "user_id", "id", "article_id", "data", "deleted", "updated_at"],
  glosses: ["reader_id", "user_id", "id", "article_id", "data", "deleted", "updated_at"],
  briefs: ["reader_id", "user_id", "id", "article_id", "data", "deleted", "updated_at"],
  progress: ["reader_id", "user_id", "id", "article_id", "data", "deleted", "updated_at"],
  settings: ["reader_id", "user_id", "id", "article_id", "data", "deleted", "updated_at"],
  covers: ["reader_id", "user_id", "id", "jpeg"],
} as const;

/** Every synced table, and the columns it is missing. Empty means a push can land. */
export async function schemaGaps(sql: Sql = db()): Promise<Record<string, string[]>> {
  const rows = (await sql.query(
    `select table_name, column_name from information_schema.columns where table_schema = 'public'`
  )) as { table_name: string; column_name: string }[];
  const have = new Map<string, Set<string>>();
  for (const r of rows) {
    if (!have.has(r.table_name)) have.set(r.table_name, new Set());
    have.get(r.table_name)!.add(r.column_name);
  }
  const gaps: Record<string, string[]> = {};
  for (const [table, wanted] of Object.entries(SYNC_COLUMNS)) {
    const present = have.get(table);
    const missing = present ? wanted.filter((c) => !present.has(c)) : [...wanted];
    if (missing.length) gaps[table] = missing;
  }
  return gaps;
}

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

/* ---------- shared notes ---------- */

/**
 * A note its reader has published. Read by strangers, so it carries everything a
 * public page needs — the author's name and the moment — and never the shelf.
 *
 * The snapshot is a copy, not a pointer: a published note keeps the words it was
 * published with. Editing the note afterwards does not silently rewrite what
 * other people already read and discussed; publishing again does.
 */
/** The note itself, cut down by the publish route to exactly what a public page draws. */
export type NoteSnapshot = {
  quote?: string;
  question?: string;
  action?: string;
  at?: string;
  color?: string;
  text?: string;
  turns?: { role: string; content: string }[];
};

export type Publication = {
  slug: string;
  kind: "gloss" | "highlight";
  sourceId: string;
  articleId: string;
  title: string;
  author: string;
  snapshot: NoteSnapshot;
  createdAt: string;
  updatedAt: string;
  /** Whether the reader asking owns it — false for everyone when nobody is signed in. */
  mine: boolean;
  likes: number;
  liked: boolean;
  comments: number;
  /**
   * Set when this note is a copy of someone else's: where it came from, by whom.
   * Credit, not ownership — the source may since have been taken down, and the
   * copy keeps saying whose words these were.
   */
  remix?: { slug: string; author: string };
};

/** 22 characters of randomness: long enough not to be guessed, short enough for a URL. */
export function publicationSlug(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 22);
}

type PubRow = {
  slug: string; kind: string; source_id: string; article_id: string; title: string;
  author: string; snapshot: unknown; created_at: string; updated_at: string;
  likes: string | number; comments: string | number; liked: boolean; mine: boolean;
  remix_of?: string | null; remix_author?: string | null;
};

const pubFrom = (r: PubRow): Publication => ({
  slug: r.slug,
  kind: r.kind === "highlight" ? "highlight" : "gloss",
  sourceId: r.source_id,
  articleId: r.article_id,
  title: r.title,
  author: r.author,
  snapshot: (r.snapshot ?? {}) as NoteSnapshot,
  createdAt: new Date(r.created_at).toISOString(),
  updatedAt: new Date(r.updated_at).toISOString(),
  mine: Boolean(r.mine),
  likes: Number(r.likes ?? 0),
  liked: Boolean(r.liked),
  comments: Number(r.comments ?? 0),
  ...(r.remix_of ? { remix: { slug: r.remix_of, author: r.remix_author || "A Game9K reader" } } : null),
});

/**
 * Publish a note, or update it if the reader already published this one.
 *
 * `userId` is the account, and it is required: an anonymous reader has a shelf
 * (a UUID) but no name to be credited by, so the route refuses before this is
 * reached. The author's name is frozen at publish time — a reader who changes
 * their Clerk name does not rewrite the past.
 */
export async function publishNote(p: {
  readerId: string;
  userId: string;
  kind: "gloss" | "highlight";
  sourceId: string;
  articleId: string;
  title: string;
  author: string;
  snapshot: NoteSnapshot;
  slug: string;
  /** Where this copy came from, when it is a remix. Frozen at publish time. */
  remixOf?: string | null;
  remixAuthor?: string | null;
}): Promise<string> {
  const sql = db();
  // The live row if there is one, so a second publish keeps its link.
  const existing = (await sql.query(
    `select slug from publications where user_id = $1 and kind = $2 and source_id = $3 and not revoked`,
    [p.userId, p.kind, p.sourceId]
  )) as { slug: string }[];
  if (existing.length) {
    // A note already published keeps its attribution: whatever it was copied from
    // when it first went out stays on it, even though this save no longer says so.
    await sql.query(
      `update publications set title = $2, author = $3, snapshot = $4, updated_at = now() where slug = $1`,
      [existing[0].slug, p.title, p.author, JSON.stringify(p.snapshot)]
    );
    return existing[0].slug;
  }
  await sql.query(
    `insert into publications (slug, reader_id, user_id, kind, source_id, article_id, title, author, snapshot, remix_of, remix_author)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      p.slug, p.readerId, p.userId, p.kind, p.sourceId, p.articleId, p.title, p.author,
      JSON.stringify(p.snapshot), p.remixOf ?? null, p.remixAuthor ?? null,
    ]
  );
  return p.slug;
}

/**
 * Whether this reader is the one who published a note.
 *
 * The publisher's device owns it, and so does the account that published it on a
 * device — the same two names `claimReader` keeps together. Anything that changes
 * a public note (taking it down, replacing what it says) asks this first.
 */
export async function ownsPublication(
  slug: string,
  r: { readerId: string; userId: string | null }
): Promise<{ readerId: string; userId: string } | null> {
  const rows = (await db().query(
    "select reader_id, user_id from publications where slug = $1 and not revoked",
    [slug]
  )) as { reader_id: string; user_id: string }[];
  if (!rows.length) return null;
  const owner = rows[0];
  const byDevice = !!r.readerId && owner.reader_id === r.readerId;
  const byAccount = !!r.userId && owner.user_id === r.userId;
  return byDevice || byAccount ? { readerId: owner.reader_id, userId: owner.user_id } : null;
}

/**
 * Publish again under an existing link, keeping the link.
 *
 * This is the one that makes the switch trustworthy: an already-public note that
 * is edited (a follow-up asked, an answer retried) would otherwise still advertise
 * words its public page no longer shows. The link stays, the words catch up.
 */
export async function republishNote(slug: string, p: { title?: string; author?: string; snapshot: unknown }): Promise<void> {
  await db().query(
    `update publications set
       title = coalesce($2, title), author = coalesce($3, author), snapshot = $4, updated_at = now()
     where slug = $1 and not revoked`,
    [slug, p.title ?? null, p.author ?? null, JSON.stringify(p.snapshot)]
  );
}

/** Take a note down. The row stays, revoked, so a link that was shared stops working but is not reused. */
export async function unpublishNote(slug: string, r: { readerId: string; userId: string | null }): Promise<boolean> {
  const rows = (await db().query(
    `update publications set revoked = true, updated_at = now()
     where slug = $1 and not revoked and (reader_id = $2 or ($3::text is not null and user_id = $3))
     returning slug`,
    [slug, r.readerId, r.userId]
  )) as { slug: string }[];
  return rows.length > 0;
}

/**
 * The live publications on one text, so the margin can show which notes are already
 * public.
 *
 * Every live publication of the text, not only the caller's. A reader has to be
 * able to see and open what other people published about the paragraph they are
 * reading — that is the whole point of publishing — and the three fields here are
 * public by definition: kind, the note's own id, and its link. Note bodies are not
 * included, so a page with twenty notes on it never carries twenty answers.
 */
export type SharedItem = {
  kind: string;
  sourceId: string;
  slug: string;
  /** Absent on the item the margin adds itself the moment a note is published. */
  author?: string;
  createdAt?: string;
  /** The first words of the note, in its reader's own words. Never the answer. */
  excerpt?: string;
};

export async function publicationsFor(articleId: string): Promise<SharedItem[]> {
  // The first line of each note, so the text's own page can list what readers have
  // published without carrying the notes themselves: a question, else the passage,
  // else the first thing they wrote.
  const rows = (await db().query(
    `select kind, source_id, slug, author, created_at,
       left(coalesce(nullif(snapshot->>'question', ''), nullif(snapshot->>'quote', ''), nullif(snapshot->>'text', ''), title), 120) as excerpt
     from publications
     where article_id = $1 and not revoked
     order by created_at desc limit 200`,
    [articleId]
  )) as { kind: string; source_id: string; slug: string; author: string; created_at: string; excerpt: string }[];
  return rows.map((r) => ({
    kind: r.kind,
    sourceId: r.source_id,
    slug: r.slug,
    author: r.author,
    createdAt: new Date(r.created_at).toISOString(),
    excerpt: r.excerpt ?? "",
  }));
}

/**
 * One reader's own live publications on a text — the same three fields, read back
 * under a named owner. Kept for the case where the caller wants only its own.
 */
export async function publicationsOfOwner(userId: string, articleId: string): Promise<{ kind: string; sourceId: string; slug: string }[]> {
  const rows = (await db().query(
    "select kind, source_id, slug from publications where user_id = $1 and article_id = $2 and not revoked",
    [userId, articleId]
  )) as { kind: string; source_id: string; slug: string }[];
  return rows.map((r) => ({ kind: r.kind, sourceId: r.source_id, slug: r.slug }));
}

const PUB_COLUMNS = (viewer: string | null) => `
  p.slug, p.kind, p.source_id, p.article_id, p.title, p.author, p.snapshot, p.created_at, p.updated_at,
  p.remix_of, p.remix_author,
  (select count(*) from publication_likes l where l.slug = p.slug) as likes,
  exists(select 1 from publication_likes l where l.slug = p.slug and l.reader_id = $1) as liked,
  (select count(*) from publication_comments c where c.slug = p.slug and not c.deleted) as comments,
  ($1::text <> '' and (p.reader_id = $1 or ($2::text is not null and p.user_id = $2))) as mine`;

/**
 * The columns a publication is read with, for any viewer.
 *
 * One definition, used to read a note, a list of notes, and the writer's own copy
 * of notes. `mine` is the only field that depends on the viewer, and it says
 * "the caller may edit this": either they published it, or they are signed in to
 * the account that did.
 */
export type PubViewer = { readerId: string; userId: string | null } | null;

/** One published note by its public slug, or null. No account is needed to ask. */
export async function getPublication(slug: string, viewer: PubViewer): Promise<Publication | null> {
  const rows = (await db().query(
    `select ${PUB_COLUMNS(viewer?.readerId ?? null)} from publications p where p.slug = $3 and not p.revoked`,
    [viewer?.readerId ?? "", viewer?.userId ?? null, slug]
  )) as PubRow[];
  return rows.length ? pubFrom(rows[0]) : null;
}

/** What has been published lately, newest first. The reader is only used for "mine" and "liked". */
export async function recentPublications(viewer: PubViewer, limit = 30): Promise<Publication[]> {
  const rows = (await db().query(
    `select ${PUB_COLUMNS(viewer?.readerId ?? null)} from publications p
     where not p.revoked order by p.created_at desc limit $3`,
    [viewer?.readerId ?? "", viewer?.userId ?? null, Math.min(Math.max(limit, 1), 100)]
  )) as PubRow[];
  return rows.map(pubFrom);
}

/** Every live publication of one text, for the reader who is reading it. */
export async function publicationsOfArticle(articleId: string, viewer: PubViewer): Promise<Publication[]> {
  const rows = (await db().query(
    `select ${PUB_COLUMNS(viewer?.readerId ?? null)} from publications p
     where not p.revoked and p.article_id = $3 order by p.created_at desc limit 100`,
    [viewer?.readerId ?? "", viewer?.userId ?? null, articleId]
  )) as PubRow[];
  return rows.map(pubFrom);
}

/**
 * Like, or take the like back. A reader may like their own note: the count is a
 * count, and refusing would make an owner's own view of it ambiguous.
 */
export async function toggleLike(slug: string, readerId: string): Promise<{ liked: boolean; likes: number }> {
  const sql = db();
  const gone = await sql.query(
    "delete from publication_likes where slug = $1 and reader_id = $2 returning slug",
    [slug, readerId]
  );
  if (!gone.length) {
    await sql.query(
      `insert into publication_likes (slug, reader_id) values ($1, $2)
       on conflict (slug, reader_id) do nothing`,
      [slug, readerId]
    );
  }
  const [count] = (await sql.query("select count(*) as n from publication_likes where slug = $1", [slug])) as { n: string }[];
  return { liked: !gone.length, likes: Number(count.n) };
}

export type Comment = { id: string; author: string; body: string; createdAt: string; mine: boolean };

export async function addComment(c: {
  slug: string; id: string; readerId: string; userId: string; author: string; body: string;
}): Promise<Comment> {
  await db().query(
    `insert into publication_comments (id, slug, reader_id, user_id, author, body)
     values ($1, $2, $3, $4, $5, $6)`,
    [c.id, c.slug, c.readerId, c.userId, c.author, c.body]
  );
  return { id: c.id, author: c.author, body: c.body, createdAt: new Date().toISOString(), mine: true };
}

/**
 * The live notes that say they were copied from this one, newest first.
 *
 * Read from the copies, not from the original: a copy is a publication like any
 * other, and this is only an index of attribution. A copy whose source has since
 * been taken down still lists itself here — it is the original that is 404 now.
 */
export async function remixesOf(slug: string): Promise<Publication[]> {
  const rows = (await db().query(
    `select ${PUB_COLUMNS(null)} from publications p
     where not p.revoked and p.remix_of = $3 order by p.created_at asc limit 40`,
    ["", null, slug]
  )) as PubRow[];
  return rows.map(pubFrom);
}

export async function commentsOf(slug: string, userId: string | null): Promise<Comment[]> {
  const rows = (await db().query(
    `select id, author, body, created_at, ($2::text is not null and user_id = $2) as mine
     from publication_comments where slug = $1 and not deleted order by created_at asc limit 500`,
    [slug, userId]
  )) as { id: string; author: string; body: string; created_at: string; mine: boolean }[];
  return rows.map((r) => ({ id: r.id, author: r.author, body: r.body, createdAt: new Date(r.created_at).toISOString(), mine: Boolean(r.mine) }));
}

/** A comment's own author may withdraw it; nobody else can. */
export async function deleteComment(userId: string, id: string): Promise<boolean> {
  const rows = await db().query("update publication_comments set deleted = true where id = $1 and user_id = $2 returning id", [id, userId]);
  return rows.length > 0;
}
