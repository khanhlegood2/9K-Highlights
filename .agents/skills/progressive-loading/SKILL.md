---
name: progressive-loading
description: Improve this Next.js reader's perceived loading, critical path and async resilience without weakening privacy, Scripture anchors, local-first storage or account sync. Use on slow routes, API waterfalls, large initial bundles or loading-state changes.
---

# Progressive loading — Game9K

## Read before changing

Read `AGENTS.md`, this task's routes and version-local Next docs under
`node_modules/next/dist/docs/`. Read `docs/PROGRESSIVE_LOADING.md` for the current
architecture and measurement caveats. Streaming and dynamic imports are different:
a spinner alone does not reduce a waterfall or JavaScript cost.

## Procedure

1. List **primary content**, **account/settings prerequisites**, **optional work**.
   Measure a production build before edits; record viewport, network, CPU, fonts,
   request count, FCP/LCP/CLS and errors. Keep browser/server environments identical.
2. Record the LCP candidate, not just its timestamp. Use
   `npm run profile:loading -- --runs=3` sequentially, with the same font/build
   fixture. Distinguish a pending shell FCP from useful content. CDP bytes include
   deferred/prefetched work and response overhead; do not call them initial JS.
   Global heavy sibling routes use `IntentLink` to warm on hover/focus/touch;
   account for the cold-navigation trade-off instead of disabling prefetch blindly.
3. Remove artificial waits. Use `loading.tsx` for route transitions and independent
   server `Suspense` boundaries around secondary data. Keep headings, input and
   available reading content usable while unrelated requests are slow.
4. Parallelize independent I/O with `Promise.all`. Use request-scoped React `cache`
   for repeated server reads. Never put reader/account data in process-global,
   CDN or cross-account caches. Keep `/p/[slug]` dynamic: revocation must work.
5. Use `next/dynamic` in client components for **conditionally mounted** heavy
   dialogs. Split tiny triggers from panel modules. Do not defer a component that
   owns global event handlers without preserving those handlers (e.g. lightbox).
   Keep theme/language hydration immediate. Use cancellable `afterPaint` only for
   optional background work; cancel timers/listeners and reject late account data.
6. Seed static chapter fetches from server data. Bound client caches, deduplicate
   in-flight requests, evict failures, provide a retry. Do not introduce a second
   download of all translations just to hydrate a page already containing them.
7. Bound external/optional requests with a timeout and show truthful error states.
   Failed comments are not zero comments; unknown counts are not zero. Do not
   change quota, ownership checks or silently skip local writes for speed.
8. Test slow/offline API behavior with mocks, route navigation, first chapter and
   translation switching, PDF/text import, settings, notebook and public-note
   revocation. Mark real account/AI/deployment tests unverified unless exercised.

## Required evidence

- `npm run lint`, `npm run build` / real-font deployment build.
- `npm run check:ui` (functional + modal + input + token/technical guards) or individual
  `npm run test:progressive`, `npm run test:dialogs`, `npm run audit:mobile` against a running production
  server. `npx playwright install chromium` or `CHROMIUM_PATH` is required.
- Compare like-for-like **cold** contexts; do not run performance tests concurrently.
  Separate prefetch and deferred JS from the initial bundle. A later LCP candidate
  or more split chunks is not proof of speedup; report regressions too.
- Prove that server content is **visible**, not merely present in a hidden streamed
  container. Blocking app bundles while allowing inline stream-reveal scripts tests
  pre-hydration; disabling all JavaScript is a different contract. Do not conflate them.
- Summarize changed critical paths, before/after measurements and remaining risk.
  Never claim Lighthouse, field Core Web Vitals or account sync passed from mocks.

## Sources

Next.js version-local streaming/lazy-loading documentation; project invariants in
`AGENTS.md`. Design review is delegated to the mobile-first and design-audit Skills.


Browser reading preferences need a stable public SSR snapshot, validated client
values and caught storage errors. A blocked write must not block reading. Scope
cross-tab listeners, clean them up, and do not turn a device edition preference
into an account/private-data cache. Restoring an edition must reuse the seeded
corpus; test navigation/reload/cross-tab/blocked storage and zero duplicate corpus
requests with `npm run test:scripture-flow`. Document any initial default-snapshot
flash instead of claiming server-personalized or zero-JavaScript behavior.

For personal-text lookup, keep local-first reading and distinguish not-found,
permission and retryable network/parse failures. Validate the renderer-consumed
shape and exact ID before persisting an account response. Scope cancellation to
route/seed/account/retry/replacement; gate rendered state by route so effect
cleanup is not the only stale-content defense. Preserve useful local content
across auth initialization and do not promise cancellation of storage writes
already started. Test retry, timeout, invalid payload, late result and unavailable
storage with `npm run test:reader-recovery`; mocks are not live account evidence.

External-store events can be missed while the reading subscriber is unmounted.
Reconcile after subscription and on scoped resume events, reading the current
storage value rather than trusting a queued payload. Preserve rejected-write
memory choices when disk has not changed. Test real client leave/Back across two
tabs, write-only denial and reads becoming available; distinguish synthetic
resume-handler coverage from genuine BFCache/OS-suspension evidence.

A browser bookmark or syntactically valid chapter ID is not proof that a chapter
exists. Use `scriptureBookmark` against the available canon before building resume
links, including progress-derived candidates. Share post-mount lifecycle refresh
across home/picker/library; malformed/deleted data must clear stale targets.
`test:scripture-bookmark` covers all canonical helper targets and an explicitly
limited browser subset. Do not claim persistence when bookmark writes are denied.
