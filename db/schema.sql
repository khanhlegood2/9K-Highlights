-- Gloss: a signed-in reader's shelf, marks and notes, mirrored from the browser.
-- Every synced table has the same shape so one sync route serves them all:
-- rows are owned by a Clerk user id, carry the client's object as jsonb, and
-- are never hard-deleted by the app (a tombstone tells other devices).
-- Safe to run more than once.

create table if not exists articles (
  user_id text not null,
  id text not null,
  article_id text not null,
  data jsonb not null,          -- the shelf entry: title, author, words, origin
  doc jsonb,                    -- the full text; null for bundled samples and tombstones
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists highlights (
  user_id text not null,
  id text not null,
  article_id text not null,
  data jsonb not null,          -- anchor (with quote), colour, createdAt
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists glosses (
  user_id text not null,
  id text not null,
  article_id text not null,
  data jsonb not null,          -- anchor or position, action, question, turns
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists briefs (
  user_id text not null,
  id text not null,             -- the article id: one per text
  article_id text not null,
  data jsonb not null,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists progress (
  user_id text not null,
  id text not null,             -- the article id: one per text
  article_id text not null,
  data jsonb not null,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- The reader's own settings (language, type, colour, answers): one row per reader,
-- id 'settings'. Same shape as the rest so the one sync route serves it.
create table if not exists settings (
  user_id text not null,
  id text not null,
  article_id text not null,     -- 'settings': preferences belong to no text
  data jsonb not null,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists articles_user_updated on articles (user_id, updated_at);
create index if not exists settings_user_updated on settings (user_id, updated_at);
create index if not exists highlights_user_updated on highlights (user_id, updated_at);
create index if not exists glosses_user_updated on glosses (user_id, updated_at);
create index if not exists briefs_user_updated on briefs (user_id, updated_at);
create index if not exists progress_user_updated on progress (user_id, updated_at);

-- Free use of the shared Together key: one counter per reader per day.
-- A subject is "answer:user:<clerk id>" or "answer:ip:<hashed address>"; raw addresses are never stored.
create table if not exists free_usage (
  subject text not null,
  day date not null default current_date,
  count integer not null default 0,
  primary key (subject, day)
);

-- What that free use cost, in dollars: the allowance is a budget, not a count.
-- "free:all" is everyone's total, for the daily ceiling.
alter table free_usage add column if not exists usd double precision not null default 0;

-- Covers painted for a signed-in reader's texts (opt-in), so other devices fetch them
-- instead of painting them again. A JPEG, base64.
create table if not exists covers (
  user_id text not null,
  id text not null,             -- the article id
  jpeg text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- Tokens that let a reader's agent (Grok Bot, Claude, ...) save to their library through /mcp.
-- Only a hash of each token is kept; the token itself is shown once, when it is made.
create table if not exists agent_tokens (
  id text primary key,
  user_id text not null,
  hash text not null unique,
  label text not null default '',
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked boolean not null default false
);

create index if not exists agent_tokens_user on agent_tokens (user_id);

-- ── Who owns a row ─────────────────────────────────────────────────────────────
--
-- Every row used to be owned by a Clerk user id, which meant a reader who had not
-- signed in had nowhere to keep anything: their work lived in one browser and was
-- uploaded for the first time the moment they signed in. It is owned by a reader
-- id now, and that id is a UUID made on the device before the app asks who anyone
-- is (lib/identity.ts).
--
--   reader_id           — the anonymous UUID the browser made on first visit.
--   user_id             — the Clerk account that later claimed it, or null.
--   claimed_at          — when the claim happened; the first account to claim a
--                         UUID owns it, and no second account can take it over.
--   last_device_at      — when that device last wrote, for spotting a UUID that
--                         has been carried to another machine.
--
-- A signed-in device sends its UUID with every request; the server accepts it only
-- while no other account has claimed it, so a leaked UUID cannot be used to read
-- someone's shelf.
create table if not exists readers (
  reader_id text primary key,
  user_id text,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  last_device_at timestamptz
);

create index if not exists readers_user on readers (user_id);

-- Rows written before this table keep user_id and get reader_id = user_id, so a
-- signed-in reader who already has a shelf finds it exactly where it was.
--
-- The primary key moves with the ownership: it was (user_id, id), and a column in a
-- primary key cannot be made nullable, so the old key is dropped and a unique index
-- on (reader_id, id) takes over — which is what `on conflict (reader_id, id)` in
-- lib/db.ts infers. Every statement is idempotent, and written out one table at a
-- time on purpose: scripts/vercel-build.mjs splits this file on semicolons, so a
-- do-block would be torn apart before Postgres saw it.
-- `doc` is the text itself, added after the first databases were made. It has to be
-- an alter of its own: `create table if not exists` does not touch a table that is
-- already there, so a column written into that statement reaches a new database and
-- never an old one — and a push that names it fails on every write, not once.
alter table articles add column if not exists doc jsonb;
alter table articles add column if not exists reader_id text;
update articles set reader_id = user_id where reader_id is null;
alter table articles alter column reader_id set not null;
alter table articles drop constraint if exists articles_pkey;
alter table articles alter column user_id drop not null;
create unique index if not exists articles_reader_id on articles (reader_id, id);

alter table highlights add column if not exists reader_id text;
update highlights set reader_id = user_id where reader_id is null;
alter table highlights alter column reader_id set not null;
alter table highlights drop constraint if exists highlights_pkey;
alter table highlights alter column user_id drop not null;
create unique index if not exists highlights_reader_id on highlights (reader_id, id);

alter table glosses add column if not exists reader_id text;
update glosses set reader_id = user_id where reader_id is null;
alter table glosses alter column reader_id set not null;
alter table glosses drop constraint if exists glosses_pkey;
alter table glosses alter column user_id drop not null;
create unique index if not exists glosses_reader_id on glosses (reader_id, id);

alter table briefs add column if not exists reader_id text;
update briefs set reader_id = user_id where reader_id is null;
alter table briefs alter column reader_id set not null;
alter table briefs drop constraint if exists briefs_pkey;
alter table briefs alter column user_id drop not null;
create unique index if not exists briefs_reader_id on briefs (reader_id, id);

alter table progress add column if not exists reader_id text;
update progress set reader_id = user_id where reader_id is null;
alter table progress alter column reader_id set not null;
alter table progress drop constraint if exists progress_pkey;
alter table progress alter column user_id drop not null;
create unique index if not exists progress_reader_id on progress (reader_id, id);

alter table settings add column if not exists reader_id text;
update settings set reader_id = user_id where reader_id is null;
alter table settings alter column reader_id set not null;
alter table settings drop constraint if exists settings_pkey;
alter table settings alter column user_id drop not null;
create unique index if not exists settings_reader_id on settings (reader_id, id);

create index if not exists articles_reader on articles (reader_id);
create index if not exists highlights_reader on highlights (reader_id);
create index if not exists glosses_reader on glosses (reader_id);
create index if not exists briefs_reader on briefs (reader_id);
create index if not exists progress_reader on progress (reader_id);
create index if not exists settings_reader on settings (reader_id);

-- Painted covers are filed under the reader too (one per text), so the shelf stays
-- whole when an anonymous reader signs in: the account claims the UUID rather than
-- replacing it, and the covers come along with everything else.
alter table covers add column if not exists reader_id text;
update covers set reader_id = user_id where reader_id is null;
alter table covers alter column reader_id set not null;
alter table covers drop constraint if exists covers_pkey;
alter table covers alter column user_id drop not null;
create unique index if not exists covers_reader_id on covers (reader_id, id);
create index if not exists covers_reader on covers (reader_id);

-- ---------- shared notes: a note anyone with the link may read ----------

-- A gloss or a highlight is private until its reader publishes it. Publication is
-- its own table rather than a column on glosses, because a gloss row is rewritten
-- by every sync push (data jsonb, whole object) and a flag living in there would be
-- clobbered by whichever device synced last; and because a published note has to
-- stay readable by a stranger, whose request never resolves to a reader at all.
--
-- `slug` is the public id. It is random and 22 characters, not the note's own id:
-- an id that appears in a private URL must not become a public one by a toggle.
create table if not exists publications (
  slug text primary key,
  reader_id text not null,        -- whose note it is
  user_id text not null,          -- the account that published it; anonymous readers cannot
  kind text not null,             -- 'gloss' or 'highlight'
  source_id text not null,        -- the gloss/highlight id in that reader's shelf
  article_id text not null,
  title text not null,            -- the text's title, so a public page needs no shelf read
  author text not null,           -- the publisher's display name at publish time
  snapshot jsonb not null,        -- the note as it was published: quote, question, turns
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revoked boolean not null default false
);

-- Where a note was copied from, when it is a remix of someone else's note.
-- Two columns rather than a foreign key: the source may be taken down later, and
-- credit has to survive that, so the slug, the name and the link are kept as they
-- were at the moment of copying.
alter table publications add column if not exists remix_of text;
alter table publications add column if not exists remix_author text;

-- One live publication per note, so publishing twice updates rather than piles up.
create unique index if not exists publications_live_source
  on publications (user_id, kind, source_id) where not revoked;
create index if not exists publications_recent on publications (created_at desc) where not revoked;
create index if not exists publications_article on publications (article_id) where not revoked;

-- Likes: one per reader per note. The reader is the UUID, which may have no account.
create table if not exists publication_likes (
  slug text not null,
  reader_id text not null,
  created_at timestamptz not null default now(),
  primary key (slug, reader_id)
);

-- Comments: public to read, signed-in to write. No anonymous comments, and no
-- editing: a comment is what it said when it was said.
create table if not exists publication_comments (
  id text primary key,
  slug text not null,
  reader_id text not null,
  user_id text not null,
  author text not null,
  body text not null,
  created_at timestamptz not null default now(),
  deleted boolean not null default false
);
create index if not exists publication_comments_slug on publication_comments (slug, created_at) where not deleted;
