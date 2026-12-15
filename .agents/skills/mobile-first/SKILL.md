---
name: mobile-first
description: Implement and validate phone-first responsive reader, library and tool interfaces before tablet/desktop, with safe touch targets, overflow, accessibility, language and theme checks.
---

# Mobile-first — Game9K

Preserve this reader's visual identity, all existing theme/font presets,
Vietnamese diacritics, verse anchors and local-first shelf. This is not permission
to redesign the app into a game or import another application's design wholesale.

## Work order

1. Inspect 320, 360 and 390px phones **before** 768px tablet and 1440px laptop.
   Include coarse pointer, portrait/landscape, zoom, reduced motion and long
   Vietnamese labels. Never fix mobile by hiding the feature entirely.
2. One readable column first; add columns only with room. Use `min-width: 0`,
   wrapping and intentional scroll regions. No global overflow clipping as the
   only fix: inspect clipped children and intersecting controls too.
3. Standalone interactive controls should have a 44×44 CSS-pixel hit area.
   Inline prose links are a separate WCAG spacing/inline exception, not buttons.
   Keep adjacent targets separated; do not satisfy the size check with overlaps.
4. Use the existing tokens for color, text, measure, radius and shadows. Keep
   input text at least 16px on phones to avoid focus zoom, even with a fine pointer.
   Never disable browser zoom. Respect safe-area insets
   and the virtual keyboard; bottom composer must not hide the active passage.
5. Give icon controls accessible names, a visible focus state, keyboard escape
   and meaningful loading/error feedback. Use the skip link and a focusable main.
   Do not animate layout geometry, use `transition: all`, or gate prose behind
   opacity/motion. Honor `prefers-reduced-motion`.
6. For blocking overlays use the shared `Modal` (native top-layer dialog), not
   just `aria-modal`. Lazy triggers must pass `returnFocus` captured before loading;
   apply initial field focus after `showModal`. Close native overlays before
   launching an external account/provider modal or its portal becomes inert.
   Keep notebook/settings non-modal. Run `npm run test:dialogs` for containment,
   actual background inertness, Escape, opener return and scroll cleanup.
7. Validate light/dark, English/Vietnamese, modal open/close, translation switch,
   local text import and notebook. Check touch + mouse, not just viewport width.
8. Run `npm run test:mobile-input`, `npm run audit:contrast`,
   `npm run audit:mobile` and `npm run test:progressive`. Test short landscape
   and IME confirmation Enter separately from submit; synthetic events are not a
   real keyboard certification. Inspect screenshots
   manually: a 100 technical guard score is **not** a 100 design or WCAG score.
   Browser emulation does not replace iOS/Android device/keyboard testing.

When compacting a reader header, record the first real paragraph's top coordinate
before/after and ensure at least one line is above any sticky composer on a short
phone. Keep chapter/edition controls visible; put repeated source metadata in a
native disclosure, never the required licence notice. Abbreviated visible labels
need full accessible names. Preserve desktop geometry unless explicitly changing
it. Run `npm run test:reader-layout`; positions in pixels are not loading-time wins.
For a significant design change, provide a branch preview and review checklist;
wait for user review when promised, even when automated checks are green.

Record problems with route + width + control + expected fix. Score and prioritize
using `../design-audit/SKILL.md`; retain warnings that have not been resolved.

Reference: original project adaptation of principles reviewed in
`khanhlx6/hallmark-designai`, pinned in `docs/PROGRESSIVE_LOADING.md`.


For continuous reading, test the **end** of a long chapter as well as its header.
Keep next/previous targets reachable after the last verse, preserve the selected
edition across navigation, and keep full licence attribution. Share canonical
neighbor rules between top/bottom controls. Test all book-boundary target rules
and rendered one-chapter/first/last-book cases; do not mistake helper coverage for
rendering every chapter. Run `npm run test:scripture-flow`.
