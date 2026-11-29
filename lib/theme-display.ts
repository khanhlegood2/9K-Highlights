/**
 * What a Game9K preset's heads are set in, and why the catalog's own faces are
 * not used directly.
 *
 * A Game9K theme names its own heads (`display: grotesk-sans Hanken Grotesk`).
 * This reader cannot take every one of them literally: the Bible is read in
 * Vietnamese, and 33 of the catalog's 72 faces ship no Vietnamese subset in
 * Google Fonts — a Vietnamese reader would get Times for every word with a
 * diacritic, which is the exact bug this app already fixed once for the sans.
 * The audit and the specimen it was decided on are in design/type-specimen.html.
 *
 * So a preset keeps its paper, its ink, and its *kind* of letter: a slab theme
 * still heads in a slab, a high-contrast theme in a high-contrast face. The
 * mapping itself is generated — it lives in lib/theme-presets.ts, written by
 * scripts/build-themes.mjs from the same table that writes the stylesheet, so
 * the CSS and the settings cannot drift apart. This module only re-exports it
 * with the faces' provenance.
 *
 * Faces, all with `latin-ext` + `vietnamese` (app/layout.tsx):
 *
 *   roman-serif           Vollkorn        Sentient, Vollkorn, Instrument Serif…
 *   high-contrast-serif   Prata           Prata, Boska, Yeseva One, Bodoni Moda
 *   slab-serif            Bitter          Ultra, Zilla Slab
 *   grotesk-sans          Hanken Grotesk  Hanken, Familjen, Host, General Sans…
 *   grotesk-heavy         Archivo 700     Libre Franklin, Anybody, Cabinet…
 *   geometric-sans        Manrope         Chakra Petch, Gabarito, Syne, Jost…
 *   display-condensed     Oswald          Six Caps, Oswald, Anton, League Gothic…
 *   display-heavy         Archivo 800     Big Shoulders (Archivo Black has no VI)
 *   mono                  IBM Plex Mono   Martian Mono, Chivo Mono
 *   blackletter           Grenze Gotisch  Grenze Gotisch
 *   rounded-sans          → the page's own display face
 *   pixel                 → the page's own display face
 *
 * The last two are the declared waiver: no free rounded or pixel face carries
 * Vietnamese, so those two presets keep their paper and ink and take the page's
 * own heads — and components/ui/ThemeGrid.tsx says so where the reader picks
 * one, rather than passing a face off as something it is not.
 */

export {
  CLASS_FACE,
  DEAD_CLASSES,
  type DisplayClass,
} from "./theme-presets";

/** Which catalog themes fall in each class, for the notes in the source. */
export const CATALOG_EXAMPLES: Record<string, string> = {
  "roman-serif": "Sentient, Vollkorn, Libre Caslon Display, Instrument Serif",
  "high-contrast-serif": "Prata, Boska, Yeseva One, Bodoni Moda",
  "slab-serif": "Ultra, Zilla Slab",
  "grotesk-sans": "Hanken Grotesk, Ranade, Familjen Grotesk, Host Grotesk",
  "grotesk-heavy": "Libre Franklin, Anybody, Cabinet Grotesk",
  "geometric-sans": "Chakra Petch, Gabarito, Syne, Outfit, Jost",
  "display-condensed": "Six Caps, Oswald, Anton, League Gothic",
  "display-heavy": "Big Shoulders Display, Bowlby One SC",
  mono: "Martian Mono, Chivo Mono",
  blackletter: "Grenze Gotisch",
  "rounded-sans": "Chillax — no Vietnamese cut exists",
  pixel: "Silkscreen — no Vietnamese cut exists",
};
