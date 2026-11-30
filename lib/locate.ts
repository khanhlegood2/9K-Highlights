/**
 * Where a shared note's quoted line sits in the text it came from.
 *
 * A published note carries the words it quoted, not the paragraph they were quoted
 * from: the shelf's anchor never leaves the reader who made it. So a stranger who
 * wants to highlight the same line on their own shelf has a string to find, and
 * finding it is this file's whole job.
 *
 * The rule it works under: a mark in the wrong place is worse than no mark at all.
 * A quote that matches nothing, or matches several places with nothing to choose
 * between them, resolves to nothing and the reader is told so. Guessing would put a
 * highlight on a sentence someone never meant.
 */

import { blockText, type Article, type Block } from "./article";

export type Located = {
  /** The block the quote starts in: the anchor's start block. */
  blockId: string;
  /** The quote in its block's own text, as it sits there (same words, same case). */
  quote: string;
  start: number;
  end: number;
  /** The paragraph number a reader sees, when the block has one. */
  n?: number;
};

/** Quote marks, ellipses and whitespace vary between the note and the text; the words do not. */
const fold = (s: string) =>
  s
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2013\u2014]/g, "–")
    .replace(/\u2026/g, "...")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

/** A quote pasted from a note may have had its outer quotation marks kept. */
const unwrap = (s: string) => s.replace(/^\s*["'\u201C\u2018]|["'\u201D\u2019]\s*$/g, "").trim();

/** How many blocks a quote may straddle before it is not "a line" any more. */
const MAX_BLOCKS = 6;

type Span = {
  /** The blocks' text as one string, folded: what a quote is searched for in. */
  text: string;
  /** For each folded character, where it sat in the unfolded text. */
  map: number[];
  /** Each block's id, and where its first character stands in the unfolded text. */
  blocks: { id: string; at: number }[];
  /** The unfolded text, which is what block offsets are measured against. */
  raw: string;
};

/**
 * The article's text as one string, remembering which block and offset every
 * character came from — so a quote that runs across two paragraphs still resolves
 * to the place it starts.
 */
function spansOf(blocks: Block[]): Span {
  let raw = "";
  const at: { id: string; at: number }[] = [];
  blocks.forEach((b) => {
    const t = blockText(b);
    if (!t.trim()) return;
    if (raw) raw += " ";
    at.push({ id: b.id, at: raw.length });
    raw += t;
  });
  const folded = foldWithIndex(raw);
  return { text: folded.text, map: folded.map, blocks: at, raw };
}

/**
 * The same folding as `fold`, but keeping a map from each folded character back to
 * its position in the original: only that can turn a match into an anchor.
 */
function foldWithIndex(s: string): { text: string; map: number[] } {
  let out = "";
  const map: number[] = [];
  const push = (ch: string, at: number) => {
    out += ch;
    map.push(at);
  };
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    const two = s.slice(i, i + 2);
    if (two === "\u2018" || two === "\u2019" || two === "\u201A" || two === "\u201B") {
      push("'", i);
      i += 1;
      continue;
    }
    if (two === "\u201C" || two === "\u201D" || two === "\u201E" || two === "\u201F") {
      push('"', i);
      i += 1;
      continue;
    }
    if (ch === "\u2026") {
      for (const c of "...") push(c, i);
      i += 1;
      continue;
    }
    if (/\s/.test(ch)) {
      // One space for any run of whitespace, pointing at the first of the run.
      if (out && out[out.length - 1] !== " ") push(" ", i);
      i += 1;
      continue;
    }
    push(ch.toLowerCase(), i);
    i += 1;
  }
  return { text: out, map };
}

/**
 * The quoted line, in the text.
 *
 * Tries the whole quote first. A quote that is not there whole is tried in pieces,
 * longest first — a note may quote a sentence that the page breaks with a heading,
 * or end a quote at a paragraph boundary the text does not have. Only a piece of
 * reasonable length is tried at all, and only one that lands in one place.
 */
export function locate(article: Article, quoted: string): Located | null {
  const wanted = fold(unwrap(quoted)).replace(/\.\.\.$/, "").trim();
  if (wanted.length < 8) return null;

  const blocks = article.blocks;
  const span = spansOf(blocks);
  const hay = span.text;

  const indexOfNth = (needle: string) => {
    const at: number[] = [];
    let from = 0;
    for (;;) {
      const k = hay.indexOf(needle, from);
      if (k < 0) break;
      at.push(k);
      from = k + 1;
      if (at.length > 8) break;
    }
    return at;
  };

  // Candidates, longest first: the quote whole, then its sentences, then a leading
  // run of words long enough not to be a coincidence.
  const pieces: string[] = [wanted];
  const sentences = wanted.split(/(?<=[.!?;:])\s+/).filter((s) => s.length >= 12);
  if (sentences.length > 1) pieces.push(...sentences.sort((a, b) => b.length - a.length));
  const words = wanted.split(" ");
  if (words.length > 12) pieces.push(words.slice(0, 12).join(" "));

  for (const piece of pieces) {
    if (piece.length < 12) continue;
    const hits = indexOfNth(piece);
    // Several placements with nothing to choose between them is the ambiguous case.
    if (hits.length !== 1) continue;
    const from = hits[0];
    const to = from + piece.length;

    // Which block does the match start in? The last block whose start is at or
    // before it — walking backwards, because blocks are in reading order.
    const owner = [...span.blocks].reverse().find((b) => b.at <= from);
    if (!owner) continue;
    // How many blocks the match crosses: more than a few is not one line.
    const crossed = span.blocks.filter((b) => b.at > from && b.at < to).length + 1;
    if (crossed > MAX_BLOCKS) continue;

    // Back out of the fold: offsets in the unfolded text, so the mark covers the
    // words as the page draws them rather than their lowercased twin.
    const startInBlock = span.map[from] - owner.at;
    const endRaw = span.map[to - 1] + 1;
    const block = blocks.find((b) => b.id === owner.id);
    if (!block) continue;
    // The end can only ever be inside the block the mark starts in: a quote that
    // runs over a paragraph break is marked to the end of the paragraph it began
    // in, never past the end of the text.
    const endInBlock = Math.min(blockText(block).length, endRaw - owner.at);
    const quote = blockText(block).slice(startInBlock, endInBlock);
    // The mark must land on words, and at the exact place the text has them.
    if (!quote.trim() || startInBlock < 0) continue;
    if (blockText(block).slice(startInBlock, startInBlock + quote.length) !== quote) continue;

    return { blockId: owner.id, quote, start: startInBlock, end: endInBlock };
  }
  return null;
}
