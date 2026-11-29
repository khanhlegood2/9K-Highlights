/**
 * The picture a shared note shows in a chat: the note's own words, set in the
 * site's two faces, on the site's paper.
 *
 * Kept apart from the route that serves it so the words can be checked without a
 * canvas, and so the one rule that matters — never invent what a note says — is
 * written down in one place: everything on the card is taken from the publication
 * the reader linked to, cut to fit, and nothing is added.
 */

/** The subset of a publication the card needs; see Publication in lib/db.ts. */
export type CardNote = {
  title: string;
  author: string;
  createdAt: string;
  snapshot: {
    quote?: string;
    question?: string;
    text?: string;
    turns?: { role: string; content: string }[];
  };
};

const unmark = (s: string) => s.replace(/==/g, "").replace(/\s+/g, " ").trim();

/** A card is a picture, not a page: it holds a line or two, cut at a word. */
export function clip(s: string, n: number): string {
  const flat = s.trim();
  if (flat.length <= n) return flat;
  const cut = flat.slice(0, n);
  const at = cut.lastIndexOf(" ");
  return `${(at > n * 0.6 ? cut.slice(0, at) : cut).replace(/[,;:.\u2014-]$/, "")}…`;
}

/**
 * The line the note is *about* — the question asked of the text, or the passage
 * quoted, or the note's own words. This is what the card sets large.
 */
export function claimOf(note: CardNote): string {
  const q = note.snapshot.question?.trim();
  if (q) return unmark(q);
  const quote = note.snapshot.quote?.trim();
  if (quote) return unmark(quote);
  const text = note.snapshot.text?.trim();
  if (text) return unmark(text);
  return note.title;
}

/**
 * One line of the answer, standing for the whole of it: the marked key answer if
 * the answer marked one, otherwise its first sentence. Citations and Markdown go —
 * a citation marker is meaningless outside the reader, and a picture cannot
 * follow a link.
 */
export function replyOf(note: CardNote): string {
  const first = note.snapshot.turns?.find((t) => t.role === "assistant" && t.content?.trim());
  if (!first) return "";
  const raw = first.content;
  const marked = raw.match(/==([^=]{8,}?)==/)?.[1];
  const src = marked ?? raw.split(/\n+/).find((l) => l.trim()) ?? "";
  const clean = unmark(
    src
      .replace(/^\s*([-*•]|\d+[.)])\s+/gm, "")
      .replace(/\s*\[\s*¶?\s*\d+\s*\]/g, "")
      .replace(/\*\*|__|`|>|#/g, "")
      // Dropping a citation leaves the space it sat in: "thực tại ." reads as a typo.
      .replace(/\s+([.,;:!?…])/g, "$1")
  );
  const sentence = clean.split(/(?<=[.!?…])\s+/)[0] ?? clean;
  return clip(sentence.length > 20 ? sentence : clean, 130);
}

/** The date the way the public page spells it, in English: a card is read signed out. */
export function cardDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

/** "12" → "on Genesis 1"; long titles keep their first clause so the chip stays a chip. */
export function textLabel(title: string): string {
  const first = title.split(/\s+[—–]\s+|:\s+/)[0].trim() || title.trim();
  return clip(first, 34);
}
