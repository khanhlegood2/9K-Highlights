---
name: design-audit
description: Audit reader UI professionally on a transparent 0–100 rubric, flag weak surfaces, prioritize fixes and distinguish automated technical guards from manual design judgments and unverified evidence.
---

# Professional design audit — Game9K

Read the mobile-first Skill and `docs/DESIGN_AUDIT.md`. Preserve the existing
product identity. Adapt principles, not an unrelated application's full UI.

## Two different scores — never conflate them

### A. Automated technical guard (0–100)

`npm run audit:mobile` measures each route/viewport: layout/no viewport overflow 25,
44px standalone targets on phones 25 (ratio), detectable names 15 (ratio), HTTP/main
heading 15, no browser exception with slow/error optional APIs 10, skip-link and
no infinite reduced-motion animation 10. Desktop targets are not touch-certified.
It checks visible controls only, names only heuristically, and optional mocks only
when requested. It does NOT measure beauty, contrast, focus order, field CWV,
real auth, screen-reader usability or external service correctness.

- <85: fail the guard; investigate before merge.
- 85–94: warning; list exact weaknesses and a fix plan.
- 95–100: technical guard passes only; perform the review below.
- Any overflow that loses content, runtime exception or non-200 core route blocks
  release regardless of the average score. Report the **weakest** route, not only
  an average that hides broken phones.

### B. Evidence-based design review (0–100)

Manually assign points **with a reason**, at most 20 per category:

1. Hierarchy/readability: useful content first, legible Vietnamese type, readable
   line length, stable loading geometry, restrained consistent token use.
2. Mobile ergonomics: 320/360/390px, no clipped labels/overlap, targets, safe area,
   keyboard and navigation; then tablet/laptop.
3. Loading/performance: shell before secondary work, no needless waterfalls,
   measured cold production behavior and JS cost, truthful loading and retries.
4. Accessibility: contrast across themes, semantic landmarks, actual focus order,
   dialog focus/escape, names, screen reader and reduced motion.
5. Robustness/consistency: empty/error/offline/slow states, local import, Scripture
   anchors/editions, account transitions, cross-route consistency.

Full points require full evidence. Mark untested areas **unverified**, not passed.
State whether the overall score is provisional (e.g. local fonts stubbed, no real
phone/auth). Quantitative performance claims need comparable actual measurements;
do not invent speed percentages, testimonials, benchmark results or certifications.

## Token contrast guard (separate from the 0–100 heuristic)

Run `npm run audit:contrast` against the production build. Include all themes and
pens, every surface on which text can appear, inverted menu hover states and
serialized-color rounding. Treat hints, attribution and placeholders as text,
not decorative ink. React/theme effects must not overwrite the measured theme.
Change the generator, not generated CSS. Keep paper/main ink identity; adjust
failing text tones and emit only necessary pen-text overrides. A passing token
matrix does not certify alpha overlays, focus indicators, images or full WCAG.
Record actual tested pairs and minimum contrast; do not award a design 100 from it.

## Report and repair

For each issue give severity (P0 broken/private-data risk, P1 task blocked,
P2 friction/accessibility/performance, P3 polish), route/state, evidence, points
lost, smallest safe fix and retest. Fix P0/P1 first, then the weakest phone
surface. Rerun the guard after changes and retain unresolved warnings. Never
inflate the review score to match the technical guard.

## Provenance

This is an original project-specific rubric informed by the MIT-licensed
`khanhlx6/hallmark-designai` Skill/scoring structure, commit
`eaa83522efda82377d7f0ecb89be01269bbcda97`, and Next.js local docs. No third-party
runtime or unrelated application code is merged. See documentation for attribution.
