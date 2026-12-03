/**
 * The cross-references, as one small file this reader can open a chapter against.
 *
 * Run: npm run xref
 *
 * Source: OpenBible.info's cross-references (CC-BY, https://www.openbible.info/labs/cross-references/),
 * reached through its pinned copy in trekhleb/bible-cross-references (MIT). One
 * row per citation, with a community vote count:
 *
 *   From Verse        To Verse                  Votes
 *   Gen.1.1           Rev.3.14                  47
 *   Gen.1.1           Rom.1.19-Rom.1.20         59
 *
 * Pulled apart and put back together here:
 *
 *   - **Verse → chapter.** A reader's page is a chapter, so a link that lands on
 *     the right chapter is a link that works. Every pair inside one chapter is
 *     dropped (a verse citing its own chapter is not a way anywhere), and the
 *     votes for each target chapter are summed: what matters is how strongly two
 *     chapters are connected, not which verses did the citing.
 *   - **Votes, not raw rows.** Below `MIN_VOTES` the list is mostly "also
 *     mentions"; above it, 331 KB covers all 1,189 chapters with 37,788 chapter
 *     links, 40 per chapter at most.
 *   - **Checked against the canon.** Every verse is looked up in the toc the
 *     scripture build wrote, so a citation to a chapter this Bible does not have
 *     (or a verse past the end of one) is dropped rather than turned into a link
 *     that 404s.
 *
 * Out (git-ignored, rebuilt by `npm run vercel:build`):
 *
 *   public/xref.json   { "version": 1, "minVotes": 5, "chapters": { "GEN.1": ["JHN.3", …] } }
 *
 * The key is `USFM.chapter`, the same pair `/read/<usfm>-<chapter>` is built from,
 * and the list is ordered by weight, strongest first.
 */

import { gunzipSync, inflateRawSync } from "node:zlib";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { get } from "node:https";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(root, "public/xref.json");
const TOC = join(root, "public/scripture/toc.json");

/** Pinned. A rebuild reads the same bytes until these are deliberately moved. */
const SOURCE = {
  repo: "trekhleb/bible-cross-references",
  sha: "23bf0908858c949e519abe7a4ce7f4492f5fb3ba",
  file: "data/raw/openbible-cross-references.zip",
  /** What the archive holds, and where it came from, for the note in the file. */
  origin: "openbible.info",
  url: "https://www.openbible.info/labs/cross-references/",
  licence: "CC-BY",
  dated: "2026-09-21",
};

/** A pair needs this many votes to count as a link a reader would take. */
const MIN_VOTES = Number(process.env.XREF_MIN_VOTES ?? 5);
/** At most this many links out of one chapter, strongest first. */
const PER_CHAPTER = Number(process.env.XREF_PER_CHAPTER ?? 40);

/**
 * The names OpenBible uses for the books, in its own spelling, against the USFM
 * codes this app builds links and ids from. Nothing here is derived: the source
 * says `Ps`, `Song` and `1Thess`, and a table is the only honest way to know it
 * means PSA, SNG and 1TH.
 */
const BOOK = {
  Gen: "GEN", Exod: "EXO", Lev: "LEV", Num: "NUM", Deut: "DEU", Josh: "JOS", Judg: "JDG", Ruth: "RUT",
  "1Sam": "1SA", "2Sam": "2SA", "1Kgs": "1KI", "2Kgs": "2KI", "1Chr": "1CH", "2Chr": "2CH", Ezra: "EZR",
  Neh: "NEH", Esth: "EST", Job: "JOB", Ps: "PSA", Prov: "PRO", Eccl: "ECC", Song: "SNG", Isa: "ISA",
  Jer: "JER", Lam: "LAM", Ezek: "EZK", Dan: "DAN", Hos: "HOS", Joel: "JOL", Amos: "AMO", Obad: "OBA",
  Jonah: "JON", Mic: "MIC", Nah: "NAM", Hab: "HAB", Zeph: "ZEP", Hag: "HAG", Zech: "ZEC", Mal: "MAL",
  Matt: "MAT", Mark: "MRK", Luke: "LUK", John: "JHN", Acts: "ACT", Rom: "ROM", "1Cor": "1CO",
  "2Cor": "2CO", Gal: "GAL", Eph: "EPH", Phil: "PHP", Col: "COL", "1Thess": "1TH", "2Thess": "2TH",
  "1Tim": "1TI", "2Tim": "2TI", Titus: "TIT", Phlm: "PHM", Heb: "HEB", Jas: "JAS", "1Pet": "1PE",
  "2Pet": "2PE", "1John": "1JN", "2John": "2JN", "3John": "3JN", Jude: "JUD", Rev: "REV",
};

/* ---------------------------- fetching a tarball ---------------------------- */

/**
 * Download, with one allowance for a machine that inspects TLS: if Node cannot
 * verify the leaf certificate but the system keeps a CA bundle, fetch the same URL
 * over node:https trusting that bundle. The same fallback `build-scripture.mjs`
 * carries, for the same reason.
 */
async function download(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url} -> ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  } catch (err) {
    const why = String(err?.cause?.code ?? err?.message ?? "");
    const bundle = ["/etc/ssl/certs/ca-certificates.crt", "/etc/pki/tls/certs/ca-bundle.crt"].find((p) => existsSync(p));
    if (!bundle || !/CERT|SIGNATURE|SSL|self.signed/i.test(why)) throw err;
    return await new Promise((resolve, reject) => {
      get(url, { ca: readFileSync(bundle) }, (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`${url} -> ${res.statusCode}`));
          return;
        }
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => resolve(Buffer.concat(chunks)));
        res.on("error", reject);
      }).on("error", reject);
    });
  }
}

/* ------------------------------- the archive ------------------------------- */

/**
 * The zip holds one file, `cross_references.txt`, and a zip is a directory at the
 * end of the file plus deflate blocks before it — small enough to walk by hand
 * (end-of-central-directory record, then each entry's local header). No
 * dependency, and the same spirit as the tarball walker in build-scripture.
 */
function readZipEntry(buf, wanted) {
  // Find the end-of-central-directory record: its signature, then the central
  // directory's offset and the number of entries.
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66_000); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("not a zip: no end-of-central-directory record");
  const count = buf.readUInt16LE(eocd + 10);
  let at = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(at) !== 0x02014b50) throw new Error("not a zip: bad central directory entry");
    const method = buf.readUInt16LE(at + 10);
    const compSize = buf.readUInt32LE(at + 20);
    const nameLen = buf.readUInt16LE(at + 28);
    const extraLen = buf.readUInt16LE(at + 30);
    const commentLen = buf.readUInt16LE(at + 32);
    const localAt = buf.readUInt32LE(at + 42);
    const name = buf.toString("utf8", at + 46, at + 46 + nameLen);
    at += 46 + nameLen + extraLen + commentLen;
    if (name !== wanted) continue;
    // The local header repeats the name and extra field, by its own lengths.
    const lNameLen = buf.readUInt16LE(localAt + 26);
    const lExtraLen = buf.readUInt16LE(localAt + 28);
    const start = localAt + 30 + lNameLen + lExtraLen;
    const block = buf.subarray(start, start + compSize);
    if (method === 0) return block;
    // Zip's method 8 is raw deflate: no zlib header, no checksum.
    if (method === 8) return inflateRawSync(block);
    throw new Error(`zip entry ${name}: method ${method} not handled`);
  }
  throw new Error(`zip has no ${wanted}`);
}

/* -------------------------------- the canon -------------------------------- */

const toc = JSON.parse(readFileSync(TOC, "utf8"));
const chapterCount = new Map(toc.books.map((b) => [b.usfm, b.chapters.length]));
const verseCount = new Map(toc.books.map((b) => [b.usfm, b.chapters]));

/**
 * `Gen.1.1` → { book: "GEN", chapter: 1 }, or null when this Bible has no such
 * verse. A range arrives as `Rom.1.19-Rom.1.20`; its start is the citation.
 */
function place(ref) {
  const start = ref.split("-")[0];
  const m = /^([1-3]?[A-Za-z]+)\.(\d+)\.(\d+)$/.exec(start);
  if (!m) return null;
  const book = BOOK[m[1]];
  const chapter = Number(m[2]);
  const verse = Number(m[3]);
  if (!book || !chapterCount.has(book)) return null;
  if (chapter < 1 || chapter > chapterCount.get(book)) return null;
  const verses = verseCount.get(book)[chapter - 1] ?? 0;
  if (verse < 1 || verse > verses) return null;
  return { book, chapter };
}

/* ---------------------------------- build ---------------------------------- */

if (!existsSync(TOC)) {
  console.error("[xref] public/scripture/toc.json is missing: run `npm run scripture` first.");
  process.exit(1);
}

const url = `https://codeload.github.com/${SOURCE.repo}/tar.gz/${SOURCE.sha}`;
console.log(`[xref] fetching ${SOURCE.repo}@${SOURCE.sha.slice(0, 7)}…`);
const tar = gunzipSync(await download(url));

// The archive is 40 MB and mostly screenshots: read only the one zip entry.
const wanted = `${SOURCE.repo.split("/")[1]}-${SOURCE.sha}/${SOURCE.file}`;
let entry = null;
{
  const field = (at, len) => tar.toString("utf8", at, at + len).replace(/\0.*$/, "");
  let longPath = null;
  for (let at = 0; at + 512 <= tar.length; ) {
    const size = parseInt(field(at + 124, 12).trim(), 8) || 0;
    const type = field(at + 156, 1);
    const body = tar.subarray(at + 512, at + 512 + size);
    if (type === "L") longPath = body.toString("utf8").replace(/\0.*$/, "");
    else if (type === "x") {
      const m = /(?:^|\n)\d+ path=([^\n]+)/.exec(body.toString("utf8"));
      if (m) longPath = m[1];
    } else if (type === "0" || type === "7") {
      const prefix = field(at + 345, 155);
      const name = longPath ?? (prefix ? `${prefix}/${field(at, 100)}` : field(at, 100));
      longPath = null;
      if (name.endsWith(SOURCE.file)) {
        entry = body;
        break;
      }
    }
    at += 512 + Math.ceil(size / 512) * 512;
  }
}
if (!entry) throw new Error(`${SOURCE.repo}: no ${SOURCE.file} in the tarball`);

const text = readZipEntry(entry, "cross_references.txt").toString("utf8");
const lines = text.split("\n");
const header = lines[0];
if (!/^From Verse\tTo Verse\tVotes/.test(header)) throw new Error(`unexpected header: ${header.slice(0, 80)}`);

/** chapter key → target chapter key → summed votes. */
const graph = new Map();
let rows = 0;
let kept = 0;
let dropped = { offCanon: 0, sameChapter: 0, lowVotes: 0 };

for (let i = 1; i < lines.length; i++) {
  const line = lines[i];
  if (!line) continue;
  const cells = line.split("\t");
  if (cells.length < 3) continue;
  rows++;
  const votes = Number(cells[2]);
  if (!Number.isFinite(votes)) continue;
  if (votes < MIN_VOTES) {
    dropped.lowVotes++;
    continue;
  }
  const from = place(cells[0]);
  const to = place(cells[1]);
  if (!from || !to) {
    dropped.offCanon++;
    continue;
  }
  // A verse citing its own chapter is not a way anywhere.
  if (from.book === to.book && from.chapter === to.chapter) {
    dropped.sameChapter++;
    continue;
  }
  kept++;
  const k = `${from.book}.${from.chapter}`;
  const t = `${to.book}.${to.chapter}`;
  let row = graph.get(k);
  if (!row) graph.set(k, (row = new Map()));
  row.set(t, (row.get(t) ?? 0) + votes);
}

const chapters = {};
let edges = 0;
for (const k of [...graph.keys()].sort()) {
  const row = graph.get(k);
  const top = [...row.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, PER_CHAPTER);
  chapters[k] = top.map(([t]) => t);
  edges += top.length;
}

const payload = {
  version: 1,
  source: { name: "OpenBible.info cross-references", url: SOURCE.url, licence: SOURCE.licence, dated: SOURCE.dated },
  minVotes: MIN_VOTES,
  perChapter: PER_CHAPTER,
  chapters,
};

mkdirSync(dirname(OUT), { recursive: true });
const json = JSON.stringify(payload);
writeFileSync(OUT, json);

const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
console.log(`[xref] ${rows} rows read, ${kept} kept (${dropped.lowVotes} under ${MIN_VOTES} votes, ${dropped.offCanon} off-canon, ${dropped.sameChapter} within one chapter)`);
console.log(`[xref] ${Object.keys(chapters).length} chapters, ${edges} links, ${kb(json.length)} -> public/xref.json`);
