<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Deploying (Vercel + Neon)

Postgres comes from Neon. On Vercel the easiest path is the Neon integration
(Vercel dashboard → Storage → Connect Database → Neon), which creates a Neon
project and injects `DATABASE_URL` into the project. `neon.ts` in the root
declares the services this app uses, for `neon deploy` from a machine that can
reach `api.neon.tech` (this sandbox cannot).

- Build command is `npm run vercel:build`, not `npm run build`. It applies
  `db/schema.sql` (idempotent) before Next builds, so a fresh deploy has its
  tables. A failed migration fails the build on purpose, which leaves the last
  good deployment serving.
- `DATABASE_URL` unset → the migration is skipped and the app still builds;
  everything except account sync works signed out.
- `ClerkProvider` wraps every page and every API route calls `auth()`, so
  `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` are required for
  the app to render at all.
- Answers run on OpenRouter's free models (`OPENROUTER_API_KEY`), with a
  fallback chain in `lib/ai.ts` so a retired or rate-limited slug does not fail
  the question. `TOGETHER_API_KEY` is optional and only adds covers, read-aloud
  and scanned-PDF vision, which have no free equivalent. Readers can paste their
  own key instead of either.
- `db.ts` uses the HTTP driver (`@neondatabase/serverless`), which speaks only
  to Neon's endpoints. Pointing `DATABASE_URL` at some other Postgres
  (Supabase, plain RDS) means switching to `pg` first.

## Scripture (`/bible`, `/read/<usfm>-<chapter>`)

The 66 books are **generated, not committed**: `scripts/build-scripture.mjs`
(`npm run scripture`) downloads three pinned commits, cuts them into one file per
chapter under `public/scripture/` (git-ignored, ~17 MB), and `npm run vercel:build`
runs it before `next build`, so a deploy always has them.

- Every chapter file holds all three editions: `vi1926` (Bản Truyền Thống 1926, public
  domain), `viovcb` (Biblica Open Vietnamese Contemporary Bible 2015, **CC BY-SA 4.0**)
  and `enweb` (World English Bible, CC0).
- **A block id is the verse**: `jhn-3-16`. It is built from the USFM code, which is not
  eBible's file code (`JOH` on disk, `JHN` in every link and anchor). Same id in all
  three editions, so a highlight, note or gloss survives a change of translation.
- The CC BY-SA licence requires the copyright notice on the page: it is passed to
  `Reader` as `attribution` and shown in the footer. Do not move it to `sr-only`.
- `/read/[id]` serves both the three bundled samples and any chapter; dynamic on
  purpose, so 1,189 chapters are not pre-rendered into the build.
- An agent reads a chapter through the existing MCP server (`read_scripture`, in
  `lib/scripture-read.ts`), so there is one scripture source, not two. That reader is
  server-only and reads from `public/`, which is why the path has a leading slash
  stripped before `join()`: an absolute path would replace the directory.
