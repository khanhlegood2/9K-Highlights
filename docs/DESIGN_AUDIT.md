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

### Manual design review: **80/100, provisional** (previously 76)

This score is an explicit reviewer judgment, not an automated measurement. Based
on inspected 320px home/library/reader screenshots (temporary local font stub),
source review and browser regressions. It is **not a final real-font/device score**.
The previous review was 76/100; +3 accessibility points reflect the new modal
regressions and +1 loading point reflects repeatable diagnostics and lower observed
background JS. These are reviewer judgments, not measured speed/accessibility
percentages. Full points require the missing checks below.

| Category | Points | Evidence and points withheld |
|---|---:|---|
| Hierarchy and reading | 16/20 | Clear title/input and consistent existing paper/ink tokens. At 320px, metadata/tooling still pushes first verses below the fold. Real-font line breaks need review. |
| Mobile ergonomics | 17/20 | Phone-first 44px standalone controls, wrapped header, safe-area padding, constrained settings. Real iOS keyboard, zoom/landscape and modal focus testing incomplete. |
| Loading/performance | 14/20 | Home no longer awaits server auth; note copies/comments independent; server chapter seeded and key request dedup verified. Repeated diagnostics and intent-prefetch reduced observed background script traffic. Reader LCP significance and production/real-font performance remain unverified. |
| Accessibility | 16/20 | Native modal inertness, Tab containment, Escape, opener focus and scroll cleanup now tested at 320/390/1440px; non-modal panel focus improved. Full contrast, screen-reader and real iOS testing remain unverified. |
| Robustness/consistency | 17/20 | Mocked optional-service outages preserve reading; local paste survives reload; editions/anchors and lazy panels exercised. Real sync/AI/publication revocation not end-to-end verified. |
| **Total** | **80/100** | Provisional; do not replace it with the automated guard score. |

## Outstanding warnings and upgrade order

| Priority | Surface / state | Evidence / next action |
|---|---|---|
| P2 | Reader + library, slow cold navigation | Three-run local follow-up medians were stable/slightly lower; reader candidates included the pending shell then actual chapter. Production/real-font/device significance remains unverified. Keep profiling; do not infer speed from a skeleton FCP. |
| P2 | All routes, initial + deferred JS | Observed script traffic is lower after intent-based prefetch, but still substantial. Profile dependency/chunk graphs before imposing an initial-JS budget; observed total is not initial payload. |
| P2 | Paste/library/notebook and settings dialogs | Native modal containment/inertness/return and scroll restoration now pass Chromium tests; still audit screen-reader announcements and iOS virtual keyboard/landscape. Notebook/settings remain deliberately non-modal. |
| P2 | All 50 themes + optional fonts | Existing tokens and fonts preserved, but contrast/diacritic/font-layout matrix not fully checked. Run contrast review with actual fonts, including dark themes. |
| P2 | Live account and public-note flows | Test sign-in/out while key status is pending, two-device sync and revoke/read links on a disposable account/deployment. Never use a global note cache as a shortcut. |
| P3 | 320px chapter header | Several blocks of metadata precede the first verse. Consider a compact mobile metadata treatment with user review, not removing reading controls. |
| P3 | Static home first language | Public static HTML starts in English, then immediate client hydration applies the pinned/browser language. Test the flash on slow phones; if necessary stream request-language content independently without restoring the auth gate. |

No P0/P1 defect was observed in the exercised local scenarios. Untested scenarios
are not claimed safe. Technical guard results and release/deployment checks belong
in the change summary, with environment and scope, not as a fabricated full-design
100/100 badge in the product.
