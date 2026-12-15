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
| Hierarchy and reading | 16/20 | Clear title/input and consistent existing paper/ink tokens. At 320px, metadata/tooling still pushes first verses below the fold. Real-font line breaks need review. |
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
| P3 | 320px chapter header | Several blocks of metadata precede the first verse. Consider a compact mobile metadata treatment with user review, not removing reading controls. |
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
