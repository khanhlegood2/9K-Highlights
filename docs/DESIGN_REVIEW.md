# Reader design review — compact mobile header

**Status: user authorized completion and merge after final checks.**

Current merge/deployment evidence is recorded in [PR #47](https://github.com/khanhlegood2/9K-Highlights/pull/47); the branch links below remain available for comparison.

## Links

Branch preview (updates when this branch is pushed):

- [Genesis 1 — chapter layout](https://9k-highlights-git-arena-a39160df-9k-highlights-khanh-lx-2.vercel.app/read/gen-1)
- [Short chapter — end navigation](https://9k-highlights-git-arena-a39160df-9k-highlights-khanh-lx-2.vercel.app/read/3jn-1)
- [Long book title / next-book boundary](https://9k-highlights-git-arena-a39160df-9k-highlights-khanh-lx-2.vercel.app/read/deu-34)
- [John 3 — another book / translation](https://9k-highlights-git-arena-a39160df-9k-highlights-khanh-lx-2.vercel.app/read/jhn-3)
- [Ada Lovelace — ordinary article](https://9k-highlights-git-arena-a39160df-9k-highlights-khanh-lx-2.vercel.app/read/ada-lovelace)
- [Personal-text loading/recovery shell](https://9k-highlights-git-arena-a39160df-9k-highlights-khanh-lx-2.vercel.app/read/design-recovery-review) — uses the current session’s real API result, not a fake demo.
- [Library — regression comparison](https://9k-highlights-git-arena-a39160df-9k-highlights-khanh-lx-2.vercel.app/library)

Stable production entry (updated after successful merge/deployment):
[Genesis 1](https://9k-highlights.vercel.app/read/gen-1).
The branch URL is a Vercel preview and may require the owner's Vercel session if
protection is enabled. Do not disable deployment protection or share account
credentials to bypass it. Arena's live preview is another local review surface;
it uses the documented temporary font fixture, unlike the real-font deployment.

## What to inspect on a phone first

1. **First reading screen:** title remains clear, but the first verse is no longer
   preceded by a large repeated author/source/AI card stack. Try 320–390px widths.
2. **Edition row:** on narrow phones the labels are `1926`, `2015`, `English`.
   The selected edition's name is still below the title. Switch all three; verse
   IDs/highlights must remain tied to the same verses. Your selection now stays
   across chapters and reloads on this device; another open tab follows the choice.
   It is a local preference, not account sync. With blocked storage, it lasts only
   in the current tab's client-navigation session.
3. **Edition details:** tap the row below the description to open the source,
   date and reading information. Test keyboard Enter/Space if available.
   Required Biblica copyright/licence stays visible in the chapter footer.
4. **Question box:** below 400px, the globe is the web-search toggle. It keeps its
   accessible name and pressed state, with more room to type a question. Toggle
   it without losing the question. Decide whether you prefer an icon or a label.
5. **AI entry:** the smaller “AI summary and outline” action is explicit about AI.
   It does not fetch/generate an answer until requested.
6. **Navigation:** Scripture/Kinh Thánh opens book/chapter selection. Previous and
   next arrows, settings, notebook and local pasted articles still work.
7. **End of a chapter:** use the new “Continue reading” cards after the last verse.
   You should not need to return to the header. Try 3 John 1 (short), Deuteronomy 34
   (next book), Genesis 1 (no previous) and Revelation 22 (no next).
8. **Themes/language:** try Paper, Night and Squeeze; Vietnamese and English UI.
   Then check 768px tablet and 1440px laptop: the desktop byline stays in place.

## Personal-text recovery follow-up

Open the recovery-shell link above: an unknown personal-text ID uses the current
session's real API result, so access/missing/service states may differ. It should
not say a text was deleted on a connection error. Try **Try again / Thử lại**, the
library/Scripture links and settings at 320–390px; retry should not reload the
whole page. Do not expect a successful recovery for that invented review ID.
The loading shell itself is visible while lookup is pending. Error/timeout and
successful-retry scenarios are exercised with explicit test mocks, not hidden
production demo logic; see `test:reader-recovery` and its CI screenshots.

## Approval questions

- Is the compact title/spacing comfortable to read on your actual phone?
- Are the year-based edition labels clear, or should we prefer shorter words?
- Is the source disclosure discoverable enough without showing the full byline?
- Is the globe-only toggle clear enough, or should the word “Web” remain?
- Are the end-of-chapter cards clear and easy to reach without interrupting the text?

The user has now authorized completing and merging this change after checks.
The questions above remain useful for subsequent real-device feedback, not a
remaining approval gate. Prior contrast/input fixes were released independently.

## Evidence and limitations

See `docs/DESIGN_AUDIT.md` for baseline/candidate geometry and the unchanged
**82/100 provisional** reviewer score. Local build/tests use temporary fonts;
GitHub CI builds with the actual font declarations. Geometry is not a CWV or
speed claim. Automated contrast/input/dialog tests do not replace real-device,
screen-reader, keyboard or live account testing. No database/provider changes,
private cache, cross-reference UI, game or third-party source merge is included.


## Continuous-reading follow-up

The next improvement pass reproduced the old reset: English → next chapter →
1926. A tiny validated local edition preference now survives navigation/reload,
updates other tabs via storage events, ignores unrelated storage, and degrades to
memory if reading/writing that preference is blocked. Initial public server HTML
still uses 1926; the saved edition is applied after hydration from the three
already-seeded editions. No zero-flash or server-personalization claim is made.

The top arrows and footer cards share one canonical-neighbor helper, checked
against all 1,189 chapters. This is exhaustive **helper/route-target** coverage,
not 1,189 rendered browser page tests. Five browser profiles cover navigation,
keyboard Enter with an active paragraph cursor, reload/cross-tab choice, clearing
and malformed preference, licences, long book names, one-chapter books, canon
ends and no duplicate corpus downloads. Local blocked-storage behavior also passes.
`npm run test:scripture-flow` is included in `check:ui` and PR CI.


## Final keyboard review

Reproduced focus falling onto `body` after a failed retry. Retry now keeps focus
at the main result region through loading and either outcome. If the user moves
to navigation/settings while waiting, completion does not take focus back.
Regression tests cover successful retry in all three recovery profiles, failed
retry followed by Tab back to retry, and preserving a deliberate move during a
held response. This does not replace testing with an actual screen reader.

## Follow-up: returning after a change in another tab

With two tabs open, select English in A, open its book picker, select 2015 in B,
then use Back in A. A should now follow 2015, including the correct attribution,
without needing reload. Removing the saved preference while A is away should
restore 1926 on return. Rejected storage writes still keep an explicit selection
in the current tab's memory. This is a continuity fix, not a new layout or account
sync feature; automated lifecycle-event tests are not actual-phone certification.

## Follow-up: safe Continue targets

On `/bible`, Continue should name the book in the chosen UI language and remain
easy to activate with keyboard/touch. It reflects a valid chapter opened in
another tab without a reload. Invalid or removed browser bookmarks should hide
Continue, not open a broken route or the error boundary. The home Scripture band
prefers valid recent reading progress, then the bookmark; library spines use the
same validated bookmark. With blocked bookmark storage, reading still works but
saving the last-opened location is not guaranteed.
