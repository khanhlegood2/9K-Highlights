# Mobile-first design audit

This is a project-specific review, **not** a Lighthouse, Hallmark, WCAG or field
Core Web Vitals certification. See the three `.agents/skills/` guides for the
repeatable procedure and `docs/PROGRESSIVE_LOADING.md` for source attribution.

## Scores mean different things

### Automated technical guard: 0–100 per route/viewport

`npm run audit:mobile` awards layout 25, phone target-size ratio 25, detectable-name
ratio 15, HTTP/main heading 15, no browser exceptions with optional-service errors
10, skip link/reduced-motion guard 10. It checks only in-viewport standalone
controls; desktop gets no mobile target certification. It excludes inline prose
links. It is deliberately reproducible, but it cannot judge aesthetics or actual
screen-reader usability. See script source for exact conditions.

Fail <85, warn 85–94, pass technical guard 95–100. Horizontal content loss, a core
route non-200 or a browser exception blocks release regardless of the mean.
Record the weakest route instead of hiding it in an average.

Latest local run: **30/30 route/viewport cases passed**, weakest technical score
**100/100**. Routes: home, library, Bible, Genesis 1, Ada Lovelace, extension;
widths 320/360/390/768/1440px. No browser exceptions or viewport overflow observed.
This is a technical guard result only; dialogs are covered separately by regression,
not a full exhaustive controls audit. Environment: production build, stubbed local
fonts, emulated Chromium and delayed/error optional APIs.

### Manual design review: **82/100, provisional** (previously 80)

This score is an explicit reviewer judgment, not an automated measurement. Based
on inspected 320px home/library/reader screenshots (temporary local font stub),
source review and browser regressions. It is **not a final real-font/device score**.
The previous review was 80/100; this pass adds one mobile point for the input-size,
fine-pointer sizing, composition-key and short-landscape regressions, and one accessibility point for
the computed-color matrix and corrections. These are reviewer judgments, not
measured speed/accessibility percentages. Full points require the missing checks
below.

| Category | Points | Evidence and points withheld |
|---|---:|---|
| Hierarchy and reading | 16/20 | Clear title/input and consistent existing paper/ink tokens. Compact-header preview now brings the first verse above the composer at 320×568 in the local fixture. Production keeps the approved design until user review; real-font/device line breaks need review. |
| Mobile ergonomics | 18/20 | Existing touch-screen 16px field rule now also covers narrow fine-pointer windows; composer submit target is 44px, synthetic IME confirmation is blocked without blocking normal Enter. Short portrait/landscape and fine-pointer regressions pass. Real iOS/Android keyboard, pinch-zoom and focus behavior remain unverified. |
| Loading/performance | 14/20 | Home no longer awaits server auth; note copies/comments independent; server chapter seeded and key request dedup verified. Repeated diagnostics and intent-prefetch reduced observed background script traffic. Reader LCP significance and production/real-font performance remain unverified. |
| Accessibility | 17/20 | Native modal focus/inertness regressions pass. All 5,280 tested text-token pairs meet 4.5:1 across 55 themes × 4 pens. Alpha overlays, composed components, screen readers and real iOS remain unverified; not a WCAG certification. |
| Robustness/consistency | 17/20 | Mocked optional-service outages preserve reading; local paste survives reload; editions/anchors and lazy panels exercised. Real sync/AI/publication revocation not end-to-end verified. |
| **Total** | **82/100** | Provisional; do not replace it with the automated guard score. |

## Outstanding warnings and upgrade order

| Priority | Surface / state | Evidence / next action |
|---|---|---|
| P2 | Reader + library, slow cold navigation | Three-run local follow-up medians were stable/slightly lower; reader candidates included the pending shell then actual chapter. Production/real-font/device significance remains unverified. Keep profiling; do not infer speed from a skeleton FCP. |
| P2 | All routes, initial + deferred JS | Observed script traffic is lower after intent-based prefetch, but still substantial. Profile dependency/chunk graphs before imposing an initial-JS budget; observed total is not initial payload. |
| P2 | Paste/library/notebook and settings dialogs | Native modal containment/inertness/return and scroll restoration now pass Chromium tests; still audit screen-reader announcements and iOS virtual keyboard/landscape. Notebook/settings remain deliberately non-modal. |
| P2 | Themes + optional fonts | Core text-token contrast now passes for 5 built-in + 50 generated themes and 4 pens. Still inspect actual composited/alpha states, highlights, focus indicators, custom images, font/diacritic layouts and disabled controls with real fonts. |
| P2 | Live account and public-note flows | Test sign-in/out while key status is pending, two-device sync and revoke/read links on a disposable account/deployment. Never use a global note cache as a shortcut. |
| P3 | Compact chapter header — awaiting design review | Preview uses a native edition/source disclosure and tighter phone spacing, with the same desktop layout. First verse moves up locally; user must approve the real-font preview before merge. See `docs/DESIGN_REVIEW.md`. |
| P3 | Static home first language | Public static HTML starts in English, then immediate client hydration applies the pinned/browser language. Test the flash on slow phones; if necessary stream request-language content independently without restoring the auth gate. |

No P0/P1 defect was observed in the exercised local scenarios. Untested scenarios
are not claimed safe. Technical guard results and release/deployment checks belong
in the change summary, with environment and scope, not as a fabricated full-design
100/100 badge in the product.


## Contrast and phone-input follow-up

The original token matrix found **1,269 / 5,280** text/background combinations
below 4.5:1: ink-3 96, ink-4 872, lens-mute 260, rubric-text 41. These are token
combinations, **not 1,269 independent on-screen defects**. The repeated pen
combinations intentionally cover CSS cascade interactions. Source inspection
confirmed that ink-4 is used for licence attribution, hints and timestamps, and
lens-mute for menu hints; they cannot be treated as purely decorative colors.

After correction: **0 / 5,280 fail**, minimum **4.5736:1**. `npm run audit:contrast`
reads browser-computed CSS with application JavaScript disabled so React effects
cannot silently reset a requested theme mid-measurement. It checks ink/ink-2/
ink-3/ink-4/rubric-text on bg/raised/sunk/pill and lens-fg/lens-mute on lens/hover.
It checks tokens, not full rendered/composited UI or font legibility. Alpha
foregrounds are composited over the selected opaque background; translucent
components and images are outside this matrix. Missing tokens fail the script.

The generator now evaluates **serialized hex values on all four surfaces**, with
rounding headroom. Ink-3 and ink-4 keep separate hierarchy. Pen text tones are
corrected only when needed (25 overrides), without changing the selected pen's
stroke/swatch. Base paper, main ink and theme/font identities remain intact.
Built-in text colors were adjusted separately; generated CSS is never hand-edited.

Source review found an existing global **coarse-pointer** 16px `!important` rule:
the composer's 14.5px utility alone was not proof of a touch-phone sizing bug.
This patch consolidates that existing rule and extends it to narrow **fine-pointer**
windows, rather than duplicating it or claiming a new fix for all touch fields.

`npm run test:mobile-input` passes seven profiles, phones first: 320×568,
360×740, 390×844, 667×375 touch; 320×568 fine pointer; 768×1024 and 1440×900.
It covers computed field size, no viewport overflow, composer input/submit
separation, touch submit size, synthetic composition Enter (including WebKit 229),
ordinary Enter, Escape, paste-panel fit and no disabled browser zoom. A real
virtual keyboard is **not** emulated. Paper/night/squeeze screenshots at 320px
were inspected with stubbed fonts; the existing tall chapter header remains a
known improvement opportunity, not hidden by the score.

Production-fixture build, TypeScript, progressive-content, dialog and mobile
guards pass locally. Real-font CI is required separately before merge. Reports
stay ignored under `.arena/quality`; CI uploads the token and mobile reports.
This pass makes no new loading-speed claim and adds no runtime dependency,
private cache, schema, cross-reference UI or game.


## Compact reader preview — awaiting user design approval

**Score remains 82/100 provisional.** Do not raise it merely because another test
passes. This candidate is intentionally not treated as an approved production
redesign. Review links and the checklist live in `docs/DESIGN_REVIEW.md`.

Measured Genesis 1 geometry after hydration/font readiness in the local production
fixture (temporary fonts, same Chromium viewports, no saved summary/annotations):

| Viewport | First verse top before → candidate | Difference |
|---|---:|---:|
| 320×568 touch | 768.0 → 455.0px | 313.0px earlier |
| 390×844 touch | 707.7 → 456.2px | 251.5px earlier |
| 768×1024 | 580.1 → 580.1px | unchanged |
| 1440×900 | 603.6 → 603.6px | unchanged |

These are **layout positions**, not load-time savings, CWV or a speed percentage.
The candidate keeps the translation row and chapter arrows visible, exposes the
canon label as an intent-prefetched navigation link, and places repeated source
metadata inside a native phone disclosure. The active edition remains in the
dek; the full licence notice remains rendered in the footer. At <400px the
visible edition labels use years, with full accessible labels/tooltips. The
composer web toggle becomes a labelled/pressed-state icon target, freeing input
space without removing the setting. AI summary remains explicitly AI and
user-requested; compact phone styling does not auto-generate a summary.

`test:reader-layout` covers six profiles (phones, short landscape, tablet/laptop),
native Enter/Space disclosure even with an active j/k paragraph cursor, unchanged verse IDs through English/2015 edition
changes, rendered Biblica attribution, source links, non-clipped visible edition
labels, usable narrow input width and web-toggle state. It also blocks React/app
bundles and proves visible streamed verses and native disclosure before hydration.

**Important correction to evidence scope:** plain JavaScript-disabled Chromium
can leave the dynamic App Router result inside an unrevealed Suspense container.
Counting 31 verse nodes in server HTML does not establish that all are visually
readable with every script disabled. The new pre-hydration test permits Next's
inline stream-reveal scripts while blocking application bundles; it is **not** a
full JavaScript-disabled-support claim. This inherited streaming limitation is
not changed by this layout patch. Real keyboard/screen-reader/device and live
account flows remain unverified.

A related keyboard regression was reproduced before the fix: a retained paragraph
cursor let the reader's global Enter shortcut consume Enter on the new source
summary. The reader now yields Enter to focused buttons, links and native summaries
(and respects already-prevented events). The cursor+disclosure test failed on the
old build and passed after the guard, rather than merely testing an empty state.


## Continuous reading — same unmerged review candidate

Manual score remains **82/100 provisional** pending the user's real-font/device
review. Two reproducible friction points were addressed in the preview:

- **P2, edition continuity:** selecting English then following Next chapter reset
  the chapter to 1926. The device preference is now validated and retained on
  navigation/reload; cross-tab changes update text and attribution. Storage failure
  is caught and the tab continues in memory. No account setting/schema was added.
- **P2, end-of-chapter navigation:** at the bottom of Genesis 2 on the measured
  390px phone, the only Next link was roughly 2,914px above the viewport. New
  in-flow Previous/Next cards appear immediately after the passage, before full
  source/licence details. They use intent prefetch and existing contrast tokens.

Evidence: 1,189 canonical-neighbor helper cases (including the first/last chapter
and all book boundaries); five browser profiles, phones first, through 1440px;
actual Genesis 1→2→1, reload, Deuteronomy 34→Joshua 1, 3 John 1 and Revelation 22;
cross-tab/invalid/cleared/blocked preference scenarios; correct Biblica attribution;
zero duplicate server-seeded chapter JSON requests; no browser exceptions in the
exercised flows. Paper/night end-of-chapter screenshots were inspected locally
with the documented font stub. Full `check:ui`, TypeScript and fixture build pass.

These are continuity/navigation fixes, not new load-time or real-device claims.
A remembered edition is still client-applied after a public 1926 server snapshot;
its first-load flash and real phone keyboard/screen-reader behavior need review.
The new cards are part of the same unmerged design candidate. No third-party
application merge, new runtime dependency, Bible text edit, private cache or
cross-reference/game scope is included.

## Imported-reading recovery — preview follow-up

Manual design score stays **82/100 provisional**. The old client lookup mapped
HTTP failures, offline/timeout and JSON errors to the same “missing text” screen.
The candidate instead separates missing/access/failure, gives a 44px-minimum retry
action, and leaves library, Scripture, settings and configured account controls
available during loading. Copy is Vietnamese/English and never displays raw
server responses. Public chapters and available local texts do not wait for an
account lookup. Wrong-ID/malformed documents are rejected before rendering/saving.

Evidence: full `check:ui` passes on the production fixture build, including the
new three-profile mocked recovery suite, timeout and unavailable storage, plus
prior edition/end-navigation, mobile input, dialogs and pre-hydration checks.
Recovery screenshots at 320px Paper and 390px Night were inspected for hierarchy,
wrapping and action visibility. Fixtures use the documented local font stub;
real-font CI is separate. No new design score, real-device, live-auth/account-switch,
complete WCAG, speed or field-performance claim is made. Layout remains unmerged.

Final release gate: the user authorized completion and merge after checks. A
reproduced retry-focus loss was corrected and covered by success/failure/no-focus-
steal regressions; the full local production-fixture suite passed again. Earlier
“unmerged” descriptions record the review stage, not a standing release block.
Real-device and live-account limitations, and the provisional score, remain.

## Post-release continuity follow-up: edition on return

P2 reproduced: client-navigate away from an English chapter, change the edition
to 2015 in another tab, then Back displayed stale English despite the saved 2015
preference. Reconcile the local edition on subscription and visible/page-show
resume; re-read storage rather than trust obsolete notification payloads. Preserve
unsaved in-memory choices when writes are blocked and disk is unchanged.

No visual redesign or score change (**82/100 provisional** remains). Five browser
profiles now cover returning after another tab changed/removed the preference,
correct words/edition/licence, existing chapter/keyboard flows and zero duplicate
seeded corpus requests. Three blocked-storage modes cover remount/resume and
recovering readable storage. Full local production-fixture checks pass. Synthetic
resume events are handler tests, not real-device/BFCache certification; live
account and actual-device/screen-reader limits remain unchanged.

## Resume target validation — continuity follow-up

P2 reproduced: malformed browser bookmark data sends `/bible` to its error
boundary; nonexistent chapters can appear as Continue targets. Resume surfaces
now share canonical validation and post-mount refresh. Home progress must also
resolve to a real chapter before it can outrank a valid bookmark. Corrupt input
is ignored, not silently clamped to some different final chapter.

Minor picker correction: English Continue now uses the English book name; its
control has a minimum 44px height and can wrap long labels. No layout redesign or
score change (**82/100 provisional**). Full fixture-build `check:ui` passes,
including a new three-profile bookmark suite and existing edition, recovery,
keyboard/dialog/input/contrast checks. All 1,189 bookmark helper targets pass;
this is not exhaustive rendered-page coverage. Actual-device, live-account and
screen-reader testing remains unverified. No account/schema/provider changes.
