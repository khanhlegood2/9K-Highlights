# Progressive loading and mobile performance

## What loads first

| Surface | Primary path | Secondary path |
|---|---|---|
| Home | Public headline, import field and navigation; no server auth/header round trip | Scripture server component in its own Suspense boundary; client auth enhances the page |
| Library / Bible | Server-read canon and route-local pending shell | Local shelf hydration, account sync and optional dialogs |
| Chapter | Server chapter text, stable verse IDs and translations | Shared annotations, account services, notebook and PDF tools |
| Imported text | Local IndexedDB first, then account fallback with a 10-second timeout | Optional classification, AI and public annotations |
| Public note | Request-scoped memoized publication read; never a persistent permission cache | Copies stream separately; comments load on open, with timeout/error/retry |
| All routes | Theme/language boot stays immediate | Tooltip/sync runtime starts after a paint; legacy document migration is scheduled in idle time |

`app/**/loading.tsx` provides navigable pending surfaces. `app/error.tsx` retains
retry and a corrected path back to the shelf, plus an accessible main/error status. A loading
boundary is not a timeout, and a skeleton is not proof that a waterfall is gone.

### Shared helpers

- `lib/scripture-server.ts`: server-only React request memoization of immutable
  corpus reads; validates filesystem inputs. No database/account data is cached.
- `lib/scripture-client.ts`: server chapter seeds the client cache instead of
  fetching it again; at most 48 entries, failed reads are evicted for future retry.
- `lib/key-status.ts`: browser-memory in-flight/30-second dedup, account transition
  invalidation, six-second timeout and failed-entry eviction. A quota event
  invalidates the cached reading. This is not a cache of API keys.
- `lib/schedule.ts`: cancellable double-animation-frame + idle scheduling with a
  timeout fallback. Do not schedule essential settings or saving work here.
- Optional paste, library Add/BookOpen/Arrivals, notebook and PDF reading tools
  use client dynamic imports. Triggers are split out of heavy panel modules.
- Chapter grids disable speculative prefetch of every visible chapter. Existing
  direct navigation and ordinary small navigation prefetch remain available.
- Mobile controls use scoped 44px hit areas, two-row phone toolbars, safe-area
  padding and viewport-constrained scrollable settings/key panels. Main landmarks
  are focusable through a skip link. Existing themes/fonts are preserved.

## Reproduce validation

```sh
npm ci
npm run lint
npm run vercel:build       # canonical deployment build: schema + corpus + Next
npm run start -- --hostname 0.0.0.0
# separate terminal:
npx playwright install chromium
npm run test:progressive
npm run audit:mobile -- --url=http://localhost:3100
```

`CHROMIUM_PATH` can select an installed browser. `TEST_BASE_URL` selects a deployed
target for regressions; use disposable/local contexts because the test imports a
text into its local shelf. Reports are ignored under `.arena/quality`.
`audit:mobile` runs phones 320/360/390 before tablet 768 and laptop 1440.
It delays optional API responses and returns errors, rather than depending on
working credentials. Tests use a clean browser context; no real account is needed.
The regression also checks chapter seeding, key dedup, edition/verse preservation,
lazy notebook, narrow settings/language, persistent local import and library Add.

### Measurement caveats from this change

Local Google Fonts endpoints are unavailable in this environment. Baseline and
comparison builds used the **same temporary font stub**, restored immediately
before any source commit. Real font declarations remain in `app/layout.tsx`.
These numbers cannot certify typography or production Core Web Vitals.

Exploratory single cold-run comparison, 390×844, Chromium, 4× CPU, 150ms latency,
200KB/s download, 90KB/s upload, production server, sampled after load + 1.8s:

| Route | FCP before → after (ms) | LCP before → after (ms) | CLS before → after |
|---|---:|---:|---:|
| Home | 860 → 884 | 860 → 884 | .0268 → .0054 |
| Library | 832 → 832 | 832 → 1384 | 0 → 0 |
| Genesis 1 | 808 → 612 | 808 → 1152 | .0028 → .0012 |
| Extension | 752 → 640 | 752 → 640 | .0046 → .0046 |

**Not a universal speedup.** LCP regressed in two local samples despite earlier
reader FCP. Different later LCP candidates and deferred work need profiling on
real-font deployments and repeated cold runs. No percentile/field claim is made.
Resource Timing exposed zero script bytes, so that metric was discarded. A
separate fetch + gzip sum of all observed JS (including deferred/prefetched chunks,
not initial JS and not actual wire bytes) was roughly home 331→312KB, library
309→312KB, reader 340→345KB, extension 309→323KB. Code splitting adds requests and
can increase total bytes. Keep this warning; do not report an across-project
bundle reduction. The concrete wins verified by regression are removal of
unnecessary primary-path waits, no duplicate chapter download and shared key fetch.

Do not run performance samples concurrently: CPU contention invalidates comparisons.
Use repeated runs, a real-font deploy and Web Vitals/RUM before setting budgets.

## Privacy and feature boundaries

- `/p/[slug]` remains `force-dynamic`; request cache only. Never persist a revoked
  publication or globally cache reader permissions.
- Sync still starts **only** for a signed-in account; guest work remains local.
  Late-loaded sync checks cancellation before starting.
- No schema changes, AI-provider changes, cross-reference UI or game were added.
- PDF tools remain optional; no claim that a particular user's blank PDF is fixed.
- Local mocks cannot certify real account sync, real AI calls or live note revocation.

## Source review and attribution

- Next.js 16.4.5 installed streaming/lazy-loading/loading-file documentation is the
  API authority for this checkout.
- Reviewed Vercel's [App Router loading example](https://github.com/vercel/next-app-router-playground/tree/b5c0f7eaf1ed070d20aa29f435ce22a48b987684/app/loading),
  especially `[section]/loading.tsx` and `page.tsx`: independently rendered route
  skeletons. The demonstration's artificial server delay was **not** adopted.
- Reviewed [hallmark-designai](https://github.com/khanhlx6/hallmark-designai/tree/eaa83522efda82377d7f0ecb89be01269bbcda97),
  `skills/hallmark/SKILL.md` and `eval/score.mjs`, MIT, copyright 2026 Game9K
  contributors. Adapted the concepts of token consistency, mobile checks,
  reduced-motion/focus and explicit evidence-based scoring into original Skills.
  No source package or unrelated design application was merged.

See `docs/DESIGN_AUDIT.md` for the two distinct scoring rubrics and remaining work.


## PR #45 follow-up: repeated profiling and modal accessibility

Added `npm run profile:loading` as a reusable cold-browser diagnostic. It records
all LCP candidates (including selector/text), long tasks, CLS and CDP script-byte
counts. `npm run profile:loading -- --runs=3 --out=.arena/quality/profile.json`
requires the production server and Chromium, just like the functional checks.
Do not run another browser test or build concurrently with this measurement.

Three sequential cold contexts per route, same 390×844 / 4× CPU / 150ms / 200KB/s
fixture as above, before = d998803, after = this follow-up. Both local builds used
the same restored-after-build font stub. These are **medians of three**, not field
percentiles, and are not measurements of the real-font deployment:

| Route | FCP before → after | LCP before → after | Observed CDP JS bytes before → after |
|---|---:|---:|---:|
| Home | 740 → 696ms | 740 → 696ms | 324,482 → 302,945 |
| Library | 808 → 800ms | 808 → 800ms | 324,482 → 295,287 |
| Genesis 1 | 660 → 640ms | 1048 → 1000ms | 357,008 → 336,406 |

The byte totals include prefetched/deferred scripts and response overhead: **not
initial JS**, not gzip sums from the earlier table, and not a universal 6–9% app
size reduction. The observed saving comes from global sibling-route links warming
on hover/focus/touch intent rather than merely entering the viewport. Native Next
Link navigation/cache behavior is retained. Next's installed prefetching guide
(Hover-triggered prefetch) is the reference; the trade-off is that untouched
links are not warmed ahead of time on slow phones.

Library's previous isolated LCP increase did not reproduce consistently. Reader
samples showed the pending shell painting first, then the real chapter becoming
LCP. Removing the title's entrance animation also changed its LCP candidate from
the description to the actual h1. A 48ms median change is not sufficient evidence
of a significant reader speedup; this warning remains. Initial shelf/book-drop
staggering and its 1.8-second reset render were removed; sort/new-arrival animations
remain. No private-data/full-route caching was introduced to improve the numbers.

### Dialogs and focus

`components/ui/Modal.tsx` uses native `dialog.showModal()` for paste, shelf,
library Add and book preview. The browser owns top-layer inertness and Tab
containment; existing panel styling and book animations remain. Body scrolling is
restored on cleanup. Lazy triggers capture their opener **before** loading the
panel, and return focus after top-layer cleanup instead of guessing from body.
The paste field's initial focus is applied only after opening, not while hidden.
An external Clerk modal must not open behind a native modal: Add's sign-in action
closes its own modal synchronously before handing off. Real Clerk login still
needs a disposable-account check; no credentials were requested or changed.

Settings/key popovers and the notebook are intentionally **non-modal**, with
entry/return focus rather than trapping users away from the reading page.
Popovers dismiss when focus leaves; queued opening frames are cancelled on unmount.

Source review: W3C ARIA Practices
[`dialog.js`](https://github.com/w3c/aria-practices/blob/58ad8278dcda846ba4c47781a0886cab6392ddad/content/patterns/dialog-modal/examples/js/dialog.js)
for focus-return/containment semantics. The APG's manual trapping implementation
was not copied; native browser semantics are used, with original React lifecycle
code. No additional runtime dependency or unrelated upstream application was merged.

### Durable regressions and CI

- `npm run test:dialogs`: 320/390/1440px native modal Tab containment, blocked
  programmatic background focus, Escape, focus return and scroll restoration;
  shelf shortcut; non-modal settings entry/return focus.
- `npm run test:progressive`: now also checks next/previous chapter counts (25/31)
  and confirms locally imported prose does not appear in server HTML.
- Earlier no-JavaScript inspection found home/Genesis text in the response DOM.
  Follow-up found dynamic Suspense content may remain visually hidden without
  inline stream-reveal scripts. DOM presence is not a no-JavaScript usability pass;
  the new blocked-app-bundle regression checks actual pre-hydration visibility.
- `npm run check:ui`: starts its own production server on 4173, runs functional,
  dialog and technical-audit checks, and closes its server even on test failure.
- `.github/workflows/reader-quality.yml`: performs these guest checks on PRs,
  builds with real font declarations, uploads the technical audit and needs no
  database/AI/account secrets. It does not migrate a database. CI success is only
  claimed after the actual GitHub job completes.


## Contrast/input follow-up and GitHub source review

`npm run check:ui` also runs `test:mobile-input` and `audit:contrast`. CI regenerates
themes and checks for generator/output drift before building, then uploads both
mobile and contrast reports. Color adjustments are build-time only; no client
module or dependency was added. The 25 pen-text overrides are emitted only where
needed instead of expanding every theme/pen combination in the CSS.

Reviewed Adobe React Spectrum's
[`useViewportSize.ts`](https://github.com/adobe/react-spectrum/blob/399190c7f6bfd486764b99e721b680a78d62c49d/packages/react-aria/src/utils/useViewportSize.ts)
(Apache-2.0, copyright Adobe) to understand its visualViewport, zoom and iOS keyboard
handling. **No source was copied and no package/branch was merged.** Its careful
zoom/keyboard-specific behavior is why this patch does not introduce a simplistic
viewport-resize hook or claim real-keyboard correctness from Chromium emulation.
The smaller project fixes use CSS input sizing and an original composition-key
handler; real iOS validation remains outstanding. Installed Next CSS guide was
reviewed before editing global styles. See the design audit for measured results.


## Compact reader review candidate

Mobile spacing and a native edition/source disclosure move actual prose earlier
without waiting for new data or hiding licence attribution. Desktop geometry is
unchanged in the measured fixture. This is a layout improvement, not a measured
network/LCP improvement. `test:reader-layout` runs under `check:ui` and uploads its
geometry report in PR CI. The summary placeholder and compact trigger reserve the
same 44px phone height. No new dependency or viewport effect is needed.

Reviewed Readest's
[`NavigationBar.tsx`](https://github.com/readest/readest/blob/29ef99a38f244b461dc8e11a14b14b5e37572e8c/apps/readest-app/src/app/reader/components/footerbar/NavigationBar.tsx)
and its AGPL-3.0 licence to understand mobile action separation, labelled controls
and safe-area handling. **No code was copied, no dependency was installed and no
upstream branch was merged.** The implementation here is original CSS/React/native
HTML suited to this reader; an unrelated application merge is unnecessary.

Review workflow: publish an isolated branch preview, include exact routes and
mobile/desktop acceptance checks, run real-font CI, and leave a material layout
change unmerged while the user reviews it. See `docs/DESIGN_REVIEW.md`.


## Continuous-reading follow-up

`lib/scripture-edition.ts` uses a stable public server snapshot and React's
`useSyncExternalStore` for a tiny browser-only edition preference. Only explicit
user choices are written. Invalid values fall back to 1926; blocked storage falls
back to memory; subscriptions clean up and cross-tab changes are filtered to the
local preference. The existing bookmark format and account settings are unchanged.
All three editions already come from the server seed, so restoring the preference
does not request the chapter JSON again. This does not personalize server HTML
or eliminate the initial default-edition flash.

`chapterNeighbors` is shared by top arrows and the new end-of-passage cards.
Footer cards use `IntentLink` so merely rendering an unseen card does not add
another viewport-prefetch trigger. Existing top-arrow warming behavior remains;
no byte/speed saving is claimed. Cards are in normal flow above, not instead of,
licence attribution. `test:scripture-flow` runs in `check:ui` and emits a CI artifact.

Reviewed React's
[`useSyncExternalStore` documentation](https://github.com/reactjs/react.dev/blob/3d9862bce9612a3aefb110d6e1f623e907e8bce2/src/content/reference/react/useSyncExternalStore.md)
for browser external-state subscriptions, stable snapshots and server hydration.
Also reviewed the effect-cleanup guidance at that revision. This is an original
small project-specific implementation; no example/application source was copied,
no dependency was installed and no third-party branch merge was needed. The prior
Readest navigation reference remains relevant to separating reading from tools.

## Imported-reading recovery

`useReaderArticle` keeps local-first loading separate from the display component.
State is tied to the requested ID and server seed, so a previous route/edition is
not rendered while a new effect starts. Each lookup owns an AbortController;
route/seed/account changes, unmount, retry and a local text-replacement cancel the
old lookup. Account initialization can trigger another lookup without blanking
available local content. This is lifecycle protection, not an account-isolation
redesign or a verified cross-account exploit fix.

`fetchText` retains the ten-second network bound and the existing reader identity
header. It distinguishes 401/403, 404, and retryable failures (including malformed
JSON, wrong IDs and invalid renderer shapes), checks cancellation before saving,
and does not add a private response cache. Local saving remains best effort; a
valid account copy is readable even when both browser stores reject writes.
Already-started storage transactions retain their existing semantics.

`ReaderRecovery` uses localized loading/access/missing/error text, an accessible
status, keyboard-operable retry and persistent routes to the library/Scripture.
No raw server/provider response is shown and outages no longer assert absence.
The existing account control remains available when Clerk is configured.

`npm run test:reader-recovery` is included in `check:ui` and PR CI. It validates
bundled articles and all block kinds, then exercises mocked 401/403/404/500,
offline, invalid JSON/payload, keyboard retry, local reload, leaving a pending
lookup, superseding it with a local reading, the ten-second timeout and blocked
storage. Three profiles cover 320px Vietnamese/Paper, 390px English/Night and
1440px English/Paper. JSON and recovery screenshots are CI artifacts. These mocks
do **not** verify real login, account switching, ownership or synchronization.

Consulted React's pinned
[`useEffect` cleanup guidance](https://github.com/reactjs/react.dev/blob/3d9862bce9612a3aefb110d6e1f623e907e8bce2/src/content/reference/react/useEffect.md)
and the installed Next.js expected-error-handling guide. No external example code
was copied, dependency installed or third-party application merged.

Final keyboard review also covers focus continuity: retry focuses the main
result region after its button is removed, including a failed retry, without
overriding a deliberate focus move during loading. The user has authorized
completion/merge after verification; prior “unmerged candidate” notes describe
the earlier review stage. See PR #47 for current deployment evidence.

## Edition reconciliation after leaving the reader

A follow-up regression reproduced: tab A selected English, navigated to `/bible`
with client navigation, tab B selected 2015, then A used Back. A still rendered
English while localStorage already held `viovcb`. The new browser regression
failed against the released build before the fix (timeout waiting for the saved
edition), with a same-document marker proving it did not merely reload the module.

The edition store now reconciles after attaching each reading subscription and
on visible/page-show resume. Storage events read the actual current preference,
not a potentially obsolete queued `newValue`. Snapshots remain stable primitives;
all listeners are scoped to subscriptions and removed on cleanup. No polling,
private state, new dependencies, server personalization or corpus fetch is added.

A raw last-observed disk value and an unsaved-choice flag keep rejected writes
from reverting the tab's in-memory choice on resubscribe/resume. If a different
raw value is later observed, the tab adopts it. When initial reads were blocked,
the first successful read establishes a baseline without discarding an explicit
in-memory choice. This is best-effort device preference reconciliation, not a
timestamped cross-device synchronization/conflict-resolution protocol.

Expanded `test:scripture-flow` covers real two-tab client navigation/Back with
changed and removed values across five profiles; stale notification payloads;
synthetic page-show/visibility handlers; and fully blocked, write-only blocked,
and initially unreadable storage. No browser exceptions or duplicate seeded
chapter downloads occurred. Synthetic lifecycle events do not certify actual
BFCache restoration or phone OS suspension. The public 1926 SSR snapshot and its
possible client-restore flash remain unchanged. React's pinned external-store
documentation was reviewed again; no third-party source was copied or merged.

## Canonical bookmarks across resume surfaces

A malformed stored bookmark (`{ usfm: 42, chapter: 3 }`) reproduced the `/bible`
error boundary. The mount-time lookup rendered an unchecked bookmark through
`chapterId`, which expects a string. Invalid chapter bounds could also create a
nonexistent Continue target. The regression was exercised against the previous
production fixture before the fix; it failed after allowing the mount effect to
commit, rather than accidentally passing on the still-visible server heading.

`scriptureBookmark(toc, unknown)` now returns a canonical copy only for a real
book and integer chapter in the available canon. `useScriptureBookmark` shares
post-mount parsing/validation and scoped same-document/storage/focus/page-show/
visibility refresh across `/bible`, the home Scripture band and library spines.
Invalid/cleared/unreadable storage clears the stale target instead of keeping it.
The chapter writer keeps the existing `{ usfm, chapter }` format and emits a
same-document notification after a successful save. Writes are best effort; no
bookmark-in-memory persistence is promised if storage rejects the save.

The home band's existing precedence remains: most recent valid Scripture progress,
then a valid last-opened chapter, then John 3. Syntactically plausible but unknown
books/out-of-range chapters in progress no longer hide a later valid candidate.
The picker Continue label uses the selected UI language and has a minimum 44px
height, with wrapping for long book names. No public HTML personalization,
account format, schema, identity/ownership, corpus or provider change is involved.

`test:scripture-bookmark` is included in `check:ui`/PR CI. It checks all 1,189
canonical bookmark **helper targets**, three browser profiles (320px vi/Paper,
390px en/Night, 1440px en/Paper), malformed/removed/changed storage, canonical
progress precedence, home/picker/library targets, blocked reads/writes, public
server HTML, same-document chapter writing and keyboard resume. Synthetic
page-show coverage is a handler check, not real-device/BFCache certification.
The existing public SSR defaults and edition-restore flash remain unchanged.

Bookmark test-fixture note: progress is installed before the destination document
hydrates, rather than mutating the app store mirror just before navigation where
the old page's debounced persistence could overwrite it. The test waits for an
actual Continue state instead of accepting the public default John 3 link. The
browser runner preserves streaming output and adds an escaped, bounded failure
excerpt to GitHub Checks annotations for guest fixture tests, so diagnostics do
not depend solely on downloading the separate Actions log archive.

A final local run exposed a separate pre-hydration test timing assumption: the
31 verse nodes had arrived at `load`, but Next's inline stream-reveal animation
frame had not run yet. The app-bundle-blocked test now requires actual verse
visibility within five seconds before its unchanged count/native-details checks.
It does not unblock application JavaScript or accept hidden DOM as readable.
