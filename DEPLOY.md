# Deploy: Vercel + Neon

Deployed app: **https://9k-highlights.vercel.app** (Vercel project `9k-highlights`,
team `KhanhLX2`, linked to `khanhlegood2/9K-Highlights`).

## What is already done

- Vercel project created, framework Next.js, build command `npm run vercel:build`.
- `NEXT_PUBLIC_SITE_URL=https://9k-highlights.vercel.app` set for Production.
- Two production builds pass (`READY`), Turbopack, Next.js 16.4.0.
- `neon.ts` + `.neon` link the Neon project `silent-meadow-97145815` (org
  `org-late-bonus-54958295`, branch `production`) for `neon deploy`.

## What is left, and why

The app needed env vars before it could render: `ClerkProvider` wraps the whole layout
and every route calls `auth()`. Clerk throws `Missing publishableKey` at runtime, so
no page can render until the two Clerk env vars exist. Answering also needs a model key; without one, `/health` reports `answers ✗`.

## 1. Neon

**Option A — Neon integration (no terminal).** Vercel dashboard → the
`9k-highlights` project → **Storage** → **Connect Database** → **Neon** → create.
Vercel injects `DATABASE_URL` (and `PG*`) for Production, Preview and
Development. Skip to step 3.

**Option B — the CLI, from a machine that can reach `api.neon.tech`.**

```bash
npm i -g neon@latest
neon login                       # browser sign-in
neon deploy                      # applies neon.ts, writes .env.local
```

Then copy the resulting `DATABASE_URL` into Vercel (step 3). Use the pooled
(`-pooler`) string: `lib/db.ts` uses the HTTP driver, which wants the pooled
endpoint for serverless.

> This sandbox could not do either: DNS for `neon.tech`, `api.neon.tech` and
> `console.neon.tech` does not resolve here, and `neon login`/`neon deploy` both
> fail against it. `neon init` wrote the config offline.

## 2. Tables

Nothing extra to run: `npm run vercel:build` applies `db/schema.sql` before
`next build` on every deployment. It is idempotent, and it fails the build if
the migration fails, which keeps the last good deployment serving.

## 3. Environment variables (Production, and Preview if you use it)

| Key | Where from | Needed? |
| --- | --- | --- |
| `DATABASE_URL` | Neon (step 1) | for account sync and the free allowance |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk dashboard → API keys | **yes**, the app cannot render without it |
| `CLERK_SECRET_KEY` | Clerk dashboard → API keys | **yes**, same |
| `OPENROUTER_API_KEY` | openrouter.ai/keys | **answers**, on free models (see below) |
| `TOGETHER_API_KEY` | api.together.ai/settings/api-keys | optional: covers, read-aloud, scanned-PDF vision only |
| `EXA_API_KEY` | exa.ai | optional, web search |
| `NEXT_PUBLIC_PLAUSIBLE_DOMAIN` | plausible.io | optional, analytics (no script loads without it) |
| `LLAMA_CLOUD_API_KEY` | llamacloud.ai | optional, careful PDF reading |

Then redeploy (env changes only apply to a new deployment).

### The free models, and why they are checked

Answers use `nvidia/nemotron-3.5-lightning:free`, then
`nvidia/nemotron-3.5-super-vl:free`, then `recursive/flint-v1.0:free`. On
2026-11-29 the slugs this build first shipped (deepseek-chat-v3.1,
llama-3.3-70b, mistral-small-3.2) were still listed in OpenRouter's catalog at
price 0 and all returned `404 unavailable for free`. The catalog is not proof.

`/health?probe=1` sends a one-token request to each model the build uses, so a
retired slug shows up before a reader meets it. Check it after any model change.

## 4. Prove it works

One URL reports the state of everything:

```bash
curl -s https://9k-highlights.vercel.app/api/health | jq
```

`ready: true` and a `200` mean the database answered and every required key is
set. It never echoes a secret, only whether one is set. `503` with
`services.database.error = "Missing tables: ..."` means the migration did not
run — check the build log for `[build] Applied N statements`.

Then, with a signed-in session in a browser:

1. **Postgres** — paste an article, sign in, open it on a second device: it is in
   the library (`/api/sync` pulls it), with highlights, glosses and progress.
2. **Auth** — `Sign in` in the top bar completes and the account menu shows.
3. **AI gateway / Together** — highlight a sentence, ask a question, an answer
   streams into the margin with citations.
4. **Object storage** — the painted cover for the article appears on the shelf on
   the second device (`/api/covers/[id]`), instead of being painted again.

## 5. Two languages

The reader answers in Vietnamese or English. The switch is in the top bar (the
`文A` button) and again under Settings → Answers, with three positions:

- **Auto** (default) — the question decides. Ask in Vietnamese and the note
  comes back in Vietnamese; ask in English and nothing is translated. The quote
  is only read when a note has no question of its own, because an English text
  quoted from a Vietnamese reader is still an English text.
- **Tiếng Việt** / **English** — pinned, regardless of the question.

What changes with it: every answer (`/api/ask`), the brief (`/api/brief`), the
expenses and limit messages, and the reader's own words — the lens, the cards,
the notebook, the composer, the export Markdown. What does not: the text being
read. This is a bilingual *reader*, not a translator.

The instructions that vary per reader sit after the document in the system
messages, so the cached prefix (the whole text) is unchanged and a Vietnamese
answer costs the same as an English one.

Check both languages without signing in:

```bash
curl -s 'https://9k-highlights.vercel.app/api/diag?lang=vi&json=1' | jq '{ok,lang,chars,first}'
curl -s 'https://9k-highlights.vercel.app/api/diag?lang=en&json=1' | jq '{ok,lang,chars,first}'
```

`ok: true` with Vietnamese words in `first` is the proof. The reason it is worth
checking twice: an empty answer is a *silent* failure on a reasoning model (it
spends the whole budget thinking), so `/api/diag` reports the error instead of a
receipt with no words.

## 6. The Game9K grounds

The reader ships its own five grounds (Paper, Sepia, Snow, Night, Ink) and the
fifty [Game9K themes](https://game9k-theme.vercel.app/themes), picked in
Settings → Ground. The presets are folded into this reader's own variables, so
spacing, rules, the lens and the pen still work; only the paper and the ink come
from the preset.

Where they come from:

- the theme server: <https://game9k-theme.vercel.app/mcp>, tool
  `export_9k_highlights_themes`, repo
  <https://github.com/khanhlx6/hallmark-designai> (MIT)
- `.mcp.json` in this repo points an agent at that server, so a coding agent can
  deal and inspect themes directly.

The build-time half is committed, not fetched: the app never calls the MCP
server at runtime, so the reader renders in one request and keeps working if
that server is down.

```bash
npm run themes     # scripts/game9k-presets.json -> app/game9k-themes.css + lib/theme-presets.ts
```

To take an update from upstream, replace `scripts/game9k-presets.json` with the
`SITE_THEME_PRESETS` array from their `src/lib/theme/presets.generated.ts` and
run the command. The script refuses to write a ground whose text does not read:
every preset is asserted at 7:1 for body ink and 4.5:1 for quiet ink and for the
pen, so a broken preset fails the build rather than shipping unreadable paper.

Two deliberate departures from their converter:

- **fonts** are not applied. Their export writes `--font-serif`, which this
  reader uses for the reader's *chosen* typeface; a theme would silently
  override that choice, and their font CDN is a different one. The preset's paper
  and ink are the theme, and they are kept.
- **`ink`** already names this reader's own dark ground, so the incoming preset of
  that name ships as **Inkshed**. Theirs are renamed, never the reader's.

Check it on production: Settings → Ground, open *Game9K presets*, pick one, and
the page, the margin cards, the lens and the highlighter should all come with it.
