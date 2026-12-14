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
