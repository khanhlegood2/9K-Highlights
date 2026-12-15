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
- Public content must remain usable without waiting for server auth. Account
  features require a correctly configured Clerk instance
  (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` + `CLERK_SECRET_KEY`); do not make those
  credentials a prerequisite for rendering the public home or Scripture.
- Answers run on OpenRouter's free models (`OPENROUTER_API_KEY`), with a
  fallback chain in `lib/ai.ts` so a retired or rate-limited slug does not fail
  the question. `TOGETHER_API_KEY` is optional and only adds covers, read-aloud
  and scanned-PDF vision, which have no free equivalent. Readers can paste their
  own key instead of either.
- **A column added to `db/schema.sql` needs its own `alter table … add column if
  not exists`, always.** `create table if not exists` does nothing to a table that
  already exists, so a column written into that statement reaches a database made
  after the change and never one made before it. `doc` on `articles` was added
  that way: production had the table, not the column, and every sync push failed
  on `column "doc" does not exist` while `/api/health` reported the database
  ready, because it only counted tables. It now checks columns too
  (`schemaGaps()`), and `/api/sync` names the missing column in its 500.
- **Every API route that can throw answers in JSON.** An exception escaping a
  handler becomes the platform's HTML error page, and the browser's `res.json()`
  turns that into `SyntaxError: Unexpected token '<'` — a message about parsing
  for a fault on the server. `lib/json.ts` reads any body without throwing; the
  model routes (`ask`, `brief`, `speak`) wrap their handlers.
- **Clerk's middleware is skipped when it has no secret key**, so a request it
  cannot vouch for is served as a guest instead of a 401 on a route that needs no
  account. A `pk_test_` key in production is still wrong: its session tokens can
  never verify there. Pair `pk_live_` with `sk_live_` from one instance.
- `db.ts` uses the HTTP driver (`@neondatabase/serverless`), which speaks only
  to Neon's endpoints. Pointing `DATABASE_URL` at some other Postgres
  (Supabase, plain RDS) means switching to `pg` first.

## The library's ways in

`components/library/AddPanel.tsx` holds all three: **Classics** (the dozen essays in
one click, ticked off as they arrive), **Paste links**, and **Connect an agent**.

It used to be the other way round: a row of three cards on the page, shown only
while the shelf held fewer than six texts. It vanished the moment it was used,
which is exactly when the reader had learned what it was for. The row is now
always on the shelf and the topics view (`Starter`), big cards until the shelf has
six texts and one quiet row of four buttons after that; the same three doors are
also tabs in the add panel behind "Add articles".

`useClassics()` / `missingClassics()` in `components/library/classics-progress.ts`
are the one place that decides which classics are already on the shelf: matched by
`sourceUrl` and by title, so a renamed or re-pasted essay never offers itself
twice. Both the shelf row and the panel card read it, so their counts agree.

## Type

Two faces, named the way Game9K names them (`references/fonts.md` in
khanhlx6/hallmark-designai):

- `--font-display` is **Hanken Grotesk** — every head, plus the UI's labels,
  captions and table heads. `--font-body` is **Newsreader** — the prose a reader
  reads. Both carry a Vietnamese subset; `--font-serif` and `--font-sans` remain
  as aliases, because "Serif" and "Sans" in Settings are what those names promise.
- In a component, `font-display` means *a head or a UI string*, `font-serif`
  means *somebody's words*. A quote, a dek, a passage stays in the body face even
  when it sits where a head would go.
- A label is never tracked capitals and never small caps (the Floor). Sentence
  case, the body or display face, one step down.
- The heads' weight and tracking come from `--disp-weight` / `--disp-tracking`,
  set once in `:root` and overwritten per preset. One unlayered rule in
  `globals.css` applies them, for the same reason the presets are unlayered: it
  has to beat Tailwind's per-component utilities.

### A preset's heads

A Game9K preset names its own heads, but **33 of the catalog's 72 faces ship no
Vietnamese subset** (checked against `next/font`'s own font data, not assumed).
Taking them literally puts Times in a Vietnamese page — the exact bug the sans
already had. So a preset keeps its paper, its ink, and its *kind* of letter:

- `scripts/game9k-presets.json` carries the catalog's `display: <class> <face>`
  per preset (added from the catalog's `references/themes/index.json`).
- `scripts/build-themes.mjs` maps each class to a face and writes **both**
  `app/game9k-themes.css` (the `--font-display` override) and `lib/theme-presets.ts`
  (the table). One table, two outputs — never edit either by hand.
- 48 of 50 presets get their own face. `Hum` (rounded-sans) and `Arcade` (pixel)
  have no Vietnamese face anywhere in Google Fonts, so they keep the page's own
  display face and `ThemeGrid` says so in the settings. Declare the waiver; do
  not pass a face off as something it is not.
- `design/type-specimen.html` is the specimen the faces were chosen on, and the
  audit behind them.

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
- **The landing page carries a verse**: `app/page.tsx` reads `toc.json` and `JOH/3.json`
  at build time and hands one verse (John 3:16 in all three editions) to
  `components/landing/ScriptureBand.tsx`, which sits between the headline and the link
  bar. It is server-read on purpose: the verse is in the HTML, so it costs no request
  and does not shift the page. The band adds only what the browser knows: "continue
  where you were" (the most recent chapter in `progress`, keyed by the same `jhn-3`
  id the reader files it under, so resume and continue never disagree), and the
  reader's own language. A copy built without
  `npm run scripture` renders no band at all.
- An agent reads a chapter through the existing MCP server (`read_scripture`, in
  `lib/scripture-read.ts`), so there is one scripture source, not two. That reader is
  server-only and reads from `public/`, which is why the path has a leading slash
  stripped before `join()`: an absolute path would replace the directory.

### The canon is on the shelf

The 66 books are not a page of their own: they stand at the end of the library
shelf, in the order of the canon, as one run under a **Scripture** label
(`lib/scripture-shelf.ts`, `topic: "scripture"`).

- `app/library/page.tsx` reads `public/scripture/toc.json` on the server and hands
  it to `Library`, so the volumes are on the shelf before IndexedDB has answered.
  A copy built without `npm run scripture` simply has no volumes.
- **A volume's id is a chapter**, not the book: `jhn-3` for John, opening where the
  reader's bookmark (`gloss:scripture:last`, kept by `components/reader/Chapter.tsx`)
  sits in that book, else chapter 1. `/read/jhn-3` already answers, so a volume is
  one click from reading and the same page serves a shared link.
- The canon **stands first** and **never takes part in the shelf's sort**
  (`isScripture` in `lib/library.ts`): it is one work in 66 volumes, and sorting it
  in among the reader's own texts would bury them (or be buried by them). A Bible
  goes at the head of a shelf; `sortBooks` puts it first, in order, whatever the
  sort asks for, and `groupOf` gives it a run of its own.
- **The topic view obeys the same rule.** `sortTopics` puts the scripture card
  first, and the filter chips read the same list, so a reader never sees the
  canon lead the shelf while its card sits at the bottom of the topics. Adding
  a surface that lists topics means running it through `sortTopics` too.
- The canon **does not wait for the device**: the shelf is drawn from the first
  frame in the browser (`mounted` in `Library`), because the volumes come from the
  server and only the reader's own books need IndexedDB. The shelf cannot be
  server-rendered as it stands — its labels are measured with a canvas — so the
  first frame is the client's first frame, not the HTML.
- **Every label under the shelf is the reader's language.** `groupOf` only says
  which run a book is in (`scripture`, a topic key, a month, `quick`/`sitting`/
  `long`); the words come from `runLabel` in `lib/library-words.ts`, so the plank
  under the shelf is written in Vietnamese when the page is.
- Because the id moves with the bookmark, a volume's preferences are kept by
  `Book.stable` (`scripture:jhn`), not by its id: taking a book off the shelf
  (`library-prefs` `hidden`) must outlast the chapter it happened to be showing.
  `sample: true` (bundled, no renaming) with its own wording in `BookOpen`.
- Names follow the language switch: the spine is `Giăng` in Vietnamese with
  `John` under it, and the search matches either.

### The language switch, and where a setting lives

Every page's bar carries a **VI / EN** switch (`components/ui/LangSwitch.tsx`): the
home page, the library, the canon and the reader. Pressing it pins the language
(`settings.lang`), which is why it also appears on another device.

A setting is written in this order, and the order is the point:

1. **IndexedDB** (`gloss` DB, `settings` store, via `lib/settings-db.ts`). The
   device holds the change before anything is asked of the network.
2. **localStorage** (`gloss:settings`), because `BOOT_SCRIPT` reads it in `<head>`
   before React exists — that is what stops the theme and `document.lang` from
   flashing on a cold load.
3. **The account**, immediately: `POST /api/sync` `{ changes: { settings: [...] } }`
   with one row, `id = "settings"`. No debounce, because a language is a choice,
   not a keystroke.

The bar's own labels go through `t()` too (`headerLibrary`, `headerScripture` in
`TopBar`): they were the one piece of chrome that stayed English on a Vietnamese
page, which made the language switch look broken. Same for the panel that opens a
book (`BookOpen`).

`lib/sync.ts` guards the one dangerous case: settings are **only pushed after the
account's copy has been read** (`settingsPulled()`), so a new device full of
defaults cannot wipe the language set on another one. A choice made while a pull
is in flight wins over the row that pull brings (`beginSettingsPull()`).

Synced settings are the whole `Settings` object, so a reader's theme, face, size,
answer length and language all follow them to another device.

### Fonts and Vietnamese

`app/layout.tsx` declares the four reading faces through `next/font/google`, and
every one of them must keep a **vietnamese** subset: Vietnamese stacks a diacritic
on almost every word, and a face without that subset makes the browser fetch a
fallback for those words. The page then sets Latin in one font and Vietnamese in
Times, line by line.

- `--nf-serif` Newsreader, `--nf-book` Literata, `--nf-legible` Noto Sans — all
  three declare `vietnamese`. Noto Sans replaced Atkinson Hyperlegible Next, which
  has no Vietnamese subset (`next/dist/compiled/@next/font/dist/google/font-data.json`).
- Schibsted Grotesk (`--nf-sans`) has latin only, so `--font-sans` lists
  `var(--nf-vi-sans)` (Be Vietnam Pro) right after it: Vietnamese-script headings
  and UI labels stay in a real sans instead of the system one.
- Presets from the theme server may suggest other faces (`fontDisplay`/`fontBody`);
  check their subsets the same way before adopting one.

## Shared notes (`/p/<slug>`)

A note is private until its reader publishes it. Public means anyone with the
link reads it — no account, no cookie, no reader id — with the author's name and
the date on it. Private is the default and needs no explaining.

- **Reading is open, writing needs an account.** That split is deliberate: a
  stranger may read a note and see its likes; liking, commenting, publishing and
  withdrawing all need `reader.userId`. A reader with only a UUID is refused with
  `needAccount`, because a public note carries a name and there is none to carry.
- **A publication is a copy, not a pointer.** `publications.snapshot` holds the
  words as they were published. A private note id must never become a public one
  by a toggle, so the public id is its own random `slug`, not the note's id.
- **Publication is its own table, not a column on `glosses`.** A gloss row is
  rewritten whole by every sync push, so a flag inside `data jsonb` would be
  clobbered by whichever device synced last — and a public note must stay
  readable by a request that resolves to no reader at all.
- **Unpublishing revokes, never deletes**, so a link that was shared stops
  working and its slug is never reused. `publications_live_source` allows one
  live publication per note per account, and still allows publishing again after
  a revoke.
- **Whether a note is public is public information.** `/api/shared?article=<id>`
  lists *every* live note on that text — kind, the note's own id, its link, its
  author, its date, and the first line — with no claim and no account, because a
  reader has to see their own switch still reading Public after a reload, and a
  stranger has to see what other people published. Listing only the caller's own
  notes made every switch read Private after every refresh.
- **`mine` means "the caller may edit this", and the publisher's own device owns
  its note.** Ownership is the reader id *or* the account, the same pair
  `claimReader` keeps together — so a note published on this shelf can still be
  taken down from it after the session has stopped verifying. Every write to a
  public note goes through `ownsPublication()`; anonymous publishing stays refused
  (`user_id` is `NOT NULL`), because a note carries a name.
- **An open note that is public keeps its page in step.** Editing a published note
  (a follow-up, a retry) POSTs its new words with the existing `slug`, and
  `republishNote` updates that row — same link, new words. The effect only fires
  when the words changed *and* the component was already showing a slug; running it
  on mount raced the publish that creates the link.
- A public note is found from the text itself: `/read/<id>` lists what readers
  published on it, with author and date, and a published note's card links to its
  page. A link is not the only way in.
- **Each note has its own card.** `app/p/[slug]/opengraph-image.tsx` draws the
  note — the question (or the quoted line), one line of the answer, the author and
  the date — and Next fills `og:image` and `twitter:image` from it, because the
  page's metadata names no images at all. Naming the generic `/og.jpg` there would
  replace the card with it. A slug that does not resolve answers 404, so a card
  never outlives its link.
  - The drawing is satori, so the faces arrive as data: `assets/fonts/` holds the
    two the site already uses, cut to the weights the card sets (satori renders a
    variable font only at its default weight). They are read with `fs` at request
    time and traced into the function by `outputFileTracingIncludes` in
    `next.config.ts`; a font fetched from a CDN would be a third party making
    every card in the product depend on its uptime.
  - The words on the card go through `lib/og-card.ts`, which only ever cuts: a
    claim, one sentence of the answer, the date in English. Nothing is written for
    the note that the note does not say.
- **A copy credits its source, and keeps crediting it.** "Keep a copy" on a public
  note POSTs `{ remix: <slug> }`; the *server* copies the words from the
  publication (`snapshot` never travels from the browser), credits the author into
  `remix_of`/`remix_author`, and stores it under `sourceId = "remix:<slug>"` so the
  live-unique index makes a second press find the first copy instead of piling up.
  - Copying is shelf work, so it needs no account; publishing the copy does, like
    everything else. A reader's own note is refused with `409 { own: true }`.
  - Credit is resolved at copy time: a copy of a copy stores the *original*
    author, so a chain of remixes never credits the middleman.
  - The original may be taken down; the copy keeps its words and still says whose
    they were. `/p/<slug>` lists the live copies that name it, drawn on the server.
  - Publishing a copied note sends `remixOf`/`remixAuthor` from the shelf
    (`Gloss.from`) and the publish route stores them, so a remix of a remix keeps
    one name: the person who wrote it. The "keep the page in step" effect never
    sends these — words change, provenance does not.
- **A shared line can become your own highlight — if the words are still there.**
  "Highlight this line" finds the note's quote in *this reader's* copy of the text
  (`lib/locate.ts`, reached through `loadDoc`) and marks it with
  `store.addHighlightFrom`, then opens `/read/<id>?hl=<new id>`.
  - **It needs an account**, unlike copying: a highlight lives on a shelf, and the
    point is that it is the same shelf on every device. The sign-in round trip
    returns to `/p/<slug>?highlight=1`, and the island makes the mark on arrival.
  - **It refuses to guess.** `locate` folds case, quotes, dashes and whitespace,
    then accepts a match only if the whole quote — or one of its sentences, or its
    first twelve words — occurs *exactly once*. Two placements with nothing to
    choose between them resolve to nothing, and the reader is told the line has
    moved rather than being given a mark on the wrong sentence. A quote that runs
    across a paragraph break is marked to the end of the paragraph it began in.
  - The note quotes words, never the shelf's anchor: an anchor is private to the
    reader who made it, so the quote is the only address a stranger can be given.
- POST publishes or unpublishes. One fetch per text feeds every note in the
  margin, through `sharedOf`/`setShared` on `ReaderApi`.
- `/api/publications` and `/api/publications/[slug]` are public. They read the
  publication only; nothing about a viewer's shelf is consulted.
- Both publish and comment are rate-limited per account *and* per address, so
  several accounts on one network cannot flood a note either.
- A deployment with no `DATABASE_URL` has published nothing, and the public
  routes say so rather than failing: the shelf already works without a database.

## Every reader has a UUID before they have an account

The rule, learned from `khanhlegood3/ai-doctor-admin` (`docs/UID_RULE_AUDIT.md`)
and applied here: **the shelf is filed under a UUID the browser makes on its first
visit, and signing in claims that UUID rather than replacing it.**

- `lib/reader-id.ts` — the leaf: `newReaderId()` (crypto's v4 where it exists),
  the `gloss:reader` localStorage mirror, and the `gloss_reader` cookie. No
  imports, so nothing can cycle through it.
- `lib/identity.ts` — `ensureReaderId()`: read and write in **one IndexedDB
  transaction** (store `identity`, key `reader`), so two tabs opening at once agree
  on one id. The app's database is at version 4 for this store. A browser that will
  not store anything gets **no** id, never a fresh one per page: an id that changes
  scatters one reader's work across shelves that can never be joined.
- `lib/reader.ts` (server) — the id arrives as `x-gloss-reader`; a signed-in
  request also carries Clerk's user. `claimedReader()` refuses a request whose
  UUID another account already owns.
- `lib/db.claimReader()` — first account wins, for good. A second account sending
  the same UUID is refused, so a UUID that leaked (a shared link, a copied profile)
  cannot read a stranger's shelf. The claim is made by the sync route itself, not by
  a separate client step, so it cannot be skipped. The account also gets its own
  reader row (`reader_id = user_id`), which is how a shelf kept before this change
  is still found after signing in on a new browser.
- Rows carry `reader_id` (primary ownership) and `user_id` (the claim, nullable).
  `db/schema.sql` migrates the old rows with `update … set reader_id = user_id`, one
  table at a time — **no `do $$ … $$` blocks**, because `scripts/vercel-build.mjs`
  splits the file on semicolons.
- `components/account/SyncAgent.tsx` makes the id on the first visit and starts
  the sync **only when signed in** — the rule is "a UUID always, sync at sign-in".
  Nothing a reader does signed out is uploaded for them; it waits in IndexedDB and
  goes up under the same UUID with the account's first sync.
- An agent still reaches the shelf by the account's Clerk id (`shelfOf`,
  `shelveForUser`), which reads every reader id the account has claimed.

What is deliberately *not* done: no attempt to prove "the same phone" from a
user-agent, screen size or IP, and no deletion of ids that cannot be proven to be
one reader's. Both are ways to lose somebody's shelf.

## The language switch is a switch

`components/ui/LangSwitch.tsx` had two buttons with no `onClick`: pressing EN lit
up and changed nothing. Both halves now write `settings.lang` (`"vi" | "en"`, a
pinned choice, not `"auto"`), and `components/ui/SettingsEffect.tsx` — mounted once
in `app/layout.tsx` — applies the settings to `<html>` whenever they change, so
`documentElement.lang`, the theme and the type follow a switch made on any page,
and a setting pulled from another device lands on the page already open.

The library speaks Vietnamese too: its words are in `lib/strings.ts`, and topic and
tag names go through `lib/library-words.ts` (`lib/library.ts` stays untranslated
data, because the server-side classifier reads it).


## Progressive loading and mobile/design quality

Use the repository Skills when changing route loading or UI:

- `.agents/skills/progressive-loading/SKILL.md`
- `.agents/skills/mobile-first/SKILL.md`
- `.agents/skills/design-audit/SKILL.md`

Architecture and honest benchmark limitations: `docs/PROGRESSIVE_LOADING.md`.
Design rubric, provisional score and remaining warnings: `docs/DESIGN_AUDIT.md`.
Run `npm run test:progressive` and `npm run audit:mobile` against a production
server (Playwright Chromium required). Phones 320/360/390 come before 768/1440.
Never confuse a passing technical guard with a full visual/accessibility score.
Never globally cache private/account data or revoked public notes for speed.


### Dialog and profiling follow-up

Use the shared native `Modal` for blocking overlays; capture `returnFocus` at
lazy triggers before the module loads. Do not leave native dialogs open behind
third-party sign-in overlays. Popovers/notebook intentionally remain non-modal.
`npm run check:ui` starts/stops a dedicated production server and runs the browser
suites; `.github/workflows/reader-quality.yml` runs them on PRs without secrets.
Use `npm run profile:loading -- --runs=3` separately, never concurrently with
other browser workloads; distinguish shell FCP, real LCP candidates, and total
observed script traffic from initial JS. See the follow-up in performance docs.


### Contrast and mobile input guards

Run `npm run audit:contrast` for computed text tokens across all themes/pens;
change the theme generator, not its generated CSS. Validate serialized hex on
raised/sunk/pill and inverted hover surfaces, not just base paper. Muted hints,
licence attribution and placeholders are text, not exempt decoration. A token
matrix pass is not full WCAG compliance. `npm run test:mobile-input` covers short
portrait/landscape, narrow fine pointers and synthetic composition Enter, but not
a real virtual keyboard. Keep existing coarse-pointer 16px field sizing and
browser zoom. Both suites run under `check:ui` and real-font PR CI.


### Reader layout review

`npm run test:reader-layout` checks phone-first prose geometry, native edition
metadata disclosure, edition/anchor/licence preservation and the compact composer.
It runs in `check:ui`. App-bundle-blocked visibility is not a full JavaScript-off
promise: dynamic Next streaming still needs its inline reveal script. Do not
claim text is readable just because a hidden streamed DOM contains its nodes.
Material design candidates need exact preview routes and a user-review checklist
(`docs/DESIGN_REVIEW.md`); do not merge while a promised approval is outstanding.


### Continuous Scripture reading

`lib/scripture-edition.ts` owns the local edition preference, independent of the
bookmark and account-sync formats. It validates stored values, uses a stable
public SSR default and survives blocked storage in memory. Never save preference
state by mutating the corpus, dropping attribution, or fetching a second copy of
server-seeded editions. Top arrows/footer cards share `chapterNeighbors` in
`lib/scripture.ts`. Run `npm run test:scripture-flow` (Node 22+, Chromium), included
in `check:ui`; helper coverage is all 1,189 canonical chapters, browser coverage
is the explicitly reported subset. The compact layout was released in PR #47.

### Personal-text loading and recovery

`lib/use-reader-article.ts` owns the reader's local/account lookup lifecycle;
`lib/article-response.ts` classifies account responses and validates renderer
shape/exact ID before persistence. Keep 404 distinct from 401/403 and outages;
do not turn a network/JSON failure into “text missing”. Route/seed/account/retry
cleanup and text replacements cancel old requests; retain local-first behavior
and the existing identity/ownership semantics. `ReaderRecovery` keeps bilingual
status, retry and library/Scripture routes available. `test:reader-recovery` runs
in `check:ui`, with mocked responses explicitly not proving real account flows.


### Canonical resume bookmarks

Use `scriptureBookmark(toc, unknown)` to validate browser/progress targets against
real books and chapter bounds. `lib/scripture-bookmark.ts` shares post-mount read,
validation and scoped refresh for home/picker/library. Keep the existing last-opened
bookmark shape separate from progress/account data; invalid/deleted input clears
stale targets. Failed bookmark writes must not stop reading and do not imply a
persistent saved location. Run `test:scripture-bookmark` (included in `check:ui`).
