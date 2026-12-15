# Reader design review — compact mobile header

**Status: preview candidate; awaiting user approval, not merged to production.**

## Links

Branch preview (updates when this branch is pushed):

- [Genesis 1 — chapter layout](https://9k-highlights-git-arena-a39160df-9k-highlights-khanh-lx-2.vercel.app/read/gen-1)
- [John 3 — another book / translation](https://9k-highlights-git-arena-a39160df-9k-highlights-khanh-lx-2.vercel.app/read/jhn-3)
- [Ada Lovelace — ordinary article](https://9k-highlights-git-arena-a39160df-9k-highlights-khanh-lx-2.vercel.app/read/ada-lovelace)
- [Library — regression comparison](https://9k-highlights-git-arena-a39160df-9k-highlights-khanh-lx-2.vercel.app/library)

Approved-production comparison:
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
   IDs/highlights must remain tied to the same verses.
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
7. **Themes/language:** try Paper, Night and Squeeze; Vietnamese and English UI.
   Then check 768px tablet and 1440px laptop: the desktop byline stays in place.

## Approval questions

- Is the compact title/spacing comfortable to read on your actual phone?
- Are the year-based edition labels clear, or should we prefer shorter words?
- Is the source disclosure discoverable enough without showing the full byline?
- Is the globe-only toggle clear enough, or should the word “Web” remain?

Please approve or give edits before merging this layout change. Prior merged
contrast/input fixes remain live independently of this candidate.

## Evidence and limitations

See `docs/DESIGN_AUDIT.md` for baseline/candidate geometry and the unchanged
**82/100 provisional** reviewer score. Local build/tests use temporary fonts;
GitHub CI builds with the actual font declarations. Geometry is not a CWV or
speed claim. Automated contrast/input/dialog tests do not replace real-device,
screen-reader, keyboard or live account testing. No database/provider changes,
private cache, cross-reference UI, game or third-party source merge is included.
