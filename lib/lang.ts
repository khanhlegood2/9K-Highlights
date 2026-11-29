/**
 * Which language the reader wants to read in.
 *
 * "auto" is the default and means: follow the question. Ask in Vietnamese and
 * the note comes back in Vietnamese; ask in English and it does not translate
 * anything. The other two pin it, so a reader can keep English notes on a
 * Vietnamese text, or the reverse.
 */

export type Lang = "en" | "vi";
export type LangPref = "auto" | Lang;

export const LANGS: { key: LangPref; label: string; hint: string }[] = [
  { key: "auto", label: "Auto", hint: "Answer in the language you ask in" },
  { key: "vi", label: "Tiếng Việt", hint: "Always answer in Vietnamese" },
  { key: "en", label: "English", hint: "Always answer in English" },
];

export const isLangPref = (v: unknown): v is LangPref => v === "auto" || v === "en" || v === "vi";

/**
 * Enough Vietnamese to know what language a question is in.
 *
 * Diacritics are the giveaway: Vietnamese stacks them on almost every word, and
 * a sentence in it has far more than a borrowed name or a cafe menu does. So
 * three marked letters, or one beside đ, is Vietnamese; anything else is left
 * alone, which keeps an English question with an accent in it English.
 */
const MARKED = /[ăâđêôơưĂÂĐÊÔƠƯ\u00E0-\u00E3\u00E8-\u00EA\u00EC-\u00ED\u00F2-\u00F5\u00F9-\u00FA\u00FD\u0129\u0169\u0168\u0128\u1EA0-\u1EF9]/g;
const DE = /[đĐ]/;

export function isVietnamese(text: string): boolean {
  const marked = text.match(MARKED)?.length ?? 0;
  return marked >= 3 || (marked >= 1 && DE.test(text));
}

/** The language an answer should be written in: the reader's pick, or the language they asked in. */
export function resolveLang(pref: LangPref | undefined, ...samples: (string | undefined)[]): Lang {
  if (pref === "en" || pref === "vi") return pref;
  return samples.some((s) => s && s.length > 12 && isVietnamese(s)) ? "vi" : "en";
}

/** What language the browser asks for. Only the first choice counts: vi, then English, then everything else. */
export function browserLang(): Lang {
  if (typeof navigator === "undefined") return "en";
  const tags = navigator.languages?.length ? navigator.languages : [navigator.language ?? ""];
  for (const tag of tags) {
    const first = tag.toLowerCase().split("-")[0];
    if (first === "vi") return "vi";
    if (first === "en") return "en";
  }
  return "en";
}

/**
 * The language the reader's own words are in: a pinned language, or the one the
 * machine is set to. Answers can follow the question without the reader having
 * to read Vietnamese buttons.
 */
export function chromeLang(pref: LangPref, browser: Lang): Lang {
  return pref === "en" || pref === "vi" ? pref : browser;
}
