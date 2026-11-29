# The two faces the social card is drawn in

Not a webfont directory: the browser gets its faces from Google through
`next/font` in `app/layout.tsx`. These three files exist for one reader — the
satori renderer behind `app/p/[slug]/opengraph-image.tsx`, which needs raw font
data and cannot use a CSS file.

They are the same two faces the site sets its pages in:

- **Newsreader** (serif) — the note's words on the card.
- **Hanken Grotesk** (sans) — the wordmark's neighbours, the byline, the label.

Each is the static instance cut from the upstream variable font, because satori
renders a variable font only at its default instance and the card sets a weight
the default does not have. To remake one:

```sh
pip install fonttools
# ofl/newsreader/Newsreader[opsz,wght].ttf and ofl/hankengrotesk/HankenGrotesk[wght].ttf
# from github.com/google/fonts
python3 - <<'PY'
from fontTools import ttLib
from fontTools.varLib import instancer
for src, loc, out in [
    ("HankenGrotesk[wght].ttf", {"wght": 500}, "HankenGrotesk-Medium.ttf"),
    ("HankenGrotesk[wght].ttf", {"wght": 700}, "HankenGrotesk-Bold.ttf"),
    ("Newsreader[opsz,wght].ttf", {"wght": 400, "opsz": 36}, "Newsreader-Regular.ttf"),
]:
    instancer.instantiateVariableFont(ttLib.TTFont(src), loc, inplace=False, updateFontNames=False).save(out)
PY
```

Both families are under the SIL Open Font License 1.1; the OFL text travels with
them here in `OFL-Newsreader.txt` and `OFL-HankenGrotesk.txt`.
