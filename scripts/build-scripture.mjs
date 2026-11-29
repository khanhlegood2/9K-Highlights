/**
 * The Bible, as static files this reader can open a chapter of.
 *
 * Run: npm run scripture
 *
 * Three sources, all fetched at build time and pinned to a commit, so a deploy is
 * reproducible and the running app never waits on anyone:
 *
 *   vi1926  Bản Truyền Thống 1926 — public domain, 66 books, via tinwritescode/moingaymotdoan
 *   viovcb  Biblica® Open Vietnamese Contemporary Bible 2015 — CC BY-SA 4.0, via BibleAquifer
 *   enweb   World English Bible — public domain (CC0), via BibleAquifer
 *
 * Out (git-ignored, rebuilt by `npm run vercel:build`):
 *
 *   public/scripture/toc.json          the 66 books: names, chapter counts, verse counts
 *   public/scripture/<CODE>/index.json one book: names and chapter list
 *   public/scripture/<CODE>/<n>.json   one chapter: { vi1926: [...], viovcb: [...], enweb: [...] }
 *
 * A chapter file is arrays of verse strings, index 0 being verse 1, an empty string
 * where a translation has no such verse. Verse number is therefore the join key between
 * translations: block `jhn-3-16` is John 3:16 in every edition, which is what lets a
 * highlight in one language point at the other.
 */

import { gunzipSync } from "node:zlib";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { get } from "node:https";

const OUT = "public/scripture";

/** Pinned. A rebuild reads the same bytes until these are deliberately moved. */
const SOURCES = {
  vi1926: {
    repo: "tinwritescode/moingaymotdoan",
    sha: "680885bc7f5af26d5d053c8ec6881ccbef6279e4",
    file: (code) => `data/bible/${code}.json`,
    parse: (raw) => {
      const d = JSON.parse(raw.toString("utf8"));
      return d.chapters.map((verses) => verses.map((v) => v.replace(/\s+/g, " ").trim()));
    },
  },
  viovcb: {
    repo: "BibleAquifer/BiblicaOpenVietnameseContemporaryBible2015",
    sha: "b593bcd855c0e97c9b169fe626b217ac9c7e254e",
    file: (code, num) => `vie/json/${num}.content.json`,
    parse: (raw) => perVerse(raw),
  },
  enweb: {
    repo: "BibleAquifer/WorldEnglishBible",
    sha: "bcb8b3edfb302863c241e3d1d2062cf51042d694",
    file: (code, num) => `eng/json/${num}.content.json`,
    parse: (raw) => perVerse(raw),
  },
};

/**
 * The canon, in order: the code the source files use, its number as a string, the
 * USFM code (what a link, a citation and a URL are built from), and its names.
 */
const BOOKS = [
  ["GEN", "01", "GEN", "Sáng-thế Ký", "Genesis", "St"],
  ["EXO", "02", "EXO", "Xuất Ê-díp-tô Ký", "Exodus", "Xh"],
  ["LEV", "03", "LEV", "Lê-vi Ký", "Leviticus", "Lv"],
  ["NUM", "04", "NUM", "Dân-số Ký", "Numbers", "Ds"],
  ["DEU", "05", "DEU", "Phục-truyền Luật-lệ Ký", "Deuteronomy", "Pl"],
  ["JOS", "06", "JOS", "Giô-suê", "Joshua", "Gs"],
  ["JDG", "07", "JDG", "Các Quan Xét", "Judges", "Tl"],
  ["RUT", "08", "RUT", "Ru-tơ", "Ruth", "R"],
  ["1SA", "09", "1SA", "1 Sa-mu-ên", "1 Samuel", "1Sm"],
  ["2SA", "10", "2SA", "2 Sa-mu-ên", "2 Samuel", "2Sm"],
  ["1KI", "11", "1KI", "1 Các Vua", "1 Kings", "1V"],
  ["2KI", "12", "2KI", "2 Các Vua", "2 Kings", "2V"],
  ["1CH", "13", "1CH", "1 Sử-ký", "1 Chronicles", "1Sb"],
  ["2CH", "14", "2CH", "2 Sử-ký", "2 Chronicles", "2Sb"],
  ["EZR", "15", "EZR", "E-xơ-ra", "Ezra", "Er"],
  ["NEH", "16", "NEH", "Nê-hê-mi", "Nehemiah", "Nkm"],
  ["EST", "17", "EST", "Ê-xơ-tê", "Esther", "Et"],
  ["JOB", "18", "JOB", "Gióp", "Job", "G"],
  ["PSA", "19", "PSA", "Thi-thiên", "Psalms", "Tv"],
  ["PRO", "20", "PRO", "Châm-ngôn", "Proverbs", "Cn"],
  ["ECC", "21", "ECC", "Truyền-đạo", "Ecclesiastes", "Gv"],
  ["SOL", "22", "SNG", "Nhã-ca", "Song of Solomon", "Dc"],
  ["ISA", "23", "ISA", "Ê-sai", "Isaiah", "Is"],
  ["JER", "24", "JER", "Giê-rê-mi", "Jeremiah", "Gr"],
  ["LAM", "25", "LAM", "Ca-thương", "Lamentations", "Ac"],
  ["EZE", "26", "EZK", "Ê-xê-chi-ên", "Ezekiel", "Ed"],
  ["DAN", "27", "DAN", "Đa-ni-ên", "Daniel", "Dn"],
  ["HOS", "28", "HOS", "Ô-sê", "Hosea", "Hs"],
  ["JOE", "29", "JOL", "Giô-ên", "Joel", "Ge"],
  ["AMO", "30", "AMO", "A-mốt", "Amos", "Am"],
  ["OBA", "31", "OBA", "Áp-đia", "Obadiah", "Ov"],
  ["JON", "32", "JON", "Giô-na", "Jonah", "Gn"],
  ["MIC", "33", "MIC", "Mi-chê", "Micah", "Mk"],
  ["NAH", "34", "NAM", "Na-hum", "Nahum", "Nk"],
  ["HAB", "35", "HAB", "Ha-ba-cúc", "Habakkuk", "Hb"],
  ["ZEP", "36", "ZEP", "Sô-phô-ni", "Zephaniah", "Sp"],
  ["HAG", "37", "HAG", "A-ghê", "Haggai", "Ag"],
  ["ZEC", "38", "ZEC", "Xa-cha-ri", "Zechariah", "Dcr"],
  ["MAL", "39", "MAL", "Ma-la-chi", "Malachi", "Ml"],
  ["MAT", "40", "MAT", "Ma-thi-ơ", "Matthew", "Mt"],
  ["MAR", "41", "MRK", "Mác", "Mark", "Mc"],
  ["LUK", "42", "LUK", "Lu-ca", "Luke", "Lc"],
  ["JOH", "43", "JHN", "Giăng", "John", "Ga"],
  ["ACT", "44", "ACT", "Công-vụ các Sứ-đồ", "Acts", "Cv"],
  ["ROM", "45", "ROM", "Rô-ma", "Romans", "Rm"],
  ["1CO", "46", "1CO", "1 Cô-rinh-tô", "1 Corinthians", "1Cr"],
  ["2CO", "47", "2CO", "2 Cô-rinh-tô", "2 Corinthians", "2Cr"],
  ["GAL", "48", "GAL", "Ga-la-ti", "Galatians", "Gl"],
  ["EPH", "49", "EPH", "Ê-phê-sô", "Ephesians", "Ep"],
  ["PHI", "50", "PHP", "Phi-líp", "Philippians", "Plp"],
  ["COL", "51", "COL", "Cô-lô-se", "Colossians", "Cl"],
  ["1TH", "52", "1TH", "1 Tê-sa-lô-ni-ca", "1 Thessalonians", "1Tx"],
  ["2TH", "53", "2TH", "2 Tê-sa-lô-ni-ca", "2 Thessalonians", "2Tx"],
  ["1TI", "54", "1TI", "1 Ti-mô-thê", "1 Timothy", "1Tm"],
  ["2TI", "55", "2TI", "2 Ti-mô-thê", "2 Timothy", "2Tm"],
  ["TIT", "56", "TIT", "Tít", "Titus", "Tt"],
  ["PHM", "57", "PHM", "Phi-lê-môn", "Philemon", "Plm"],
  ["HEB", "58", "HEB", "Hê-bơ-rơ", "Hebrews", "Dt"],
  ["JAM", "59", "JAS", "Gia-cơ", "James", "Gc"],
  ["1PE", "60", "1PE", "1 Phi-e-rơ", "1 Peter", "1Pr"],
  ["2PE", "61", "2PE", "2 Phi-e-rơ", "2 Peter", "2Pr"],
  ["1JO", "62", "1JN", "1 Giăng", "1 John", "1Ga"],
  ["2JO", "63", "2JN", "2 Giăng", "2 John", "2Ga"],
  ["3JO", "64", "3JN", "3 Giăng", "3 John", "3Ga"],
  ["JUD", "65", "JUD", "Giu-đe", "Jude", "Gđ"],
  ["REV", "66", "REV", "Khải-huyền", "Revelation", "Kh"],
];

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** Aquifer ships one record per verse with a little HTML in it; keep the words. */
function perVerse(raw) {
  const verses = JSON.parse(raw.toString("utf8"));
  const chapters = [];
  for (const v of verses) {
    const m = /^(?:.+?)\s+(\d+):(\d+)$/.exec(String(v.title ?? "").trim());
    if (!m) continue;
    const ch = Number(m[1]);
    const vs = Number(m[2]);
    const text = String(v.content ?? "")
      .replace(/<sup>\d+<\/sup>/g, "")
      .replace(/<[^>]+>/g, "")
      .replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (all, e) =>
        e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENTITIES[e] ?? all
      )
      .replace(/\s+/g, " ")
      .trim();
    if (!chapters[ch - 1]) chapters[ch - 1] = [];
    chapters[ch - 1][vs - 1] = text;
  }
  // A translation that leaves a verse out leaves a hole; call it empty, not undefined.
  return chapters.map((c) => Array.from(c ?? [], (x) => x ?? ""));
}

/* ---------------------------- fetching a tarball ---------------------------- */

/**
 * Download, with one allowance for a machine that inspects TLS: if Node cannot
 * verify the leaf certificate but the system keeps a CA bundle, fetch the same URL
 * over node:https trusting that bundle. On Vercel the first attempt works and none
 * of this runs.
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

/**
 * One request per source instead of one per book: codeload sends a whole repo as a
 * tar.gz, and a tar of small files is simple enough to walk by hand (512-byte
 * headers, size in octal at 124, padded to a block). No dependency, no shell.
 */
async function fetchRepo(repo, sha) {
  const tar = gunzipSync(await download(`https://codeload.github.com/${repo}/tar.gz/${sha}`));
  const files = new Map();
  const field = (at, len) => tar.toString("utf8", at, at + len).replace(/\0.*$/, "");
  /** A long path arrives ahead of its file, as a pax record or a GNU long name. */
  let longPath = null;
  for (let at = 0; at + 512 <= tar.length; ) {
    const size = parseInt(field(at + 124, 12).trim(), 8) || 0;
    const type = field(at + 156, 1);
    const body = tar.subarray(at + 512, at + 512 + size);
    if (type === "L") {
      longPath = body.toString("utf8").replace(/\0.*$/, "");
    } else if (type === "x") {
      const m = /(?:^|\n)\d+ path=([^\n]+)/.exec(body.toString("utf8"));
      if (m) longPath = m[1];
    } else if (type === "0" || type === "7") {
      // A path over 100 bytes is split into a prefix and a name; put it back together.
      const prefix = field(at + 345, 155);
      const name = longPath ?? (prefix ? `${prefix}/${field(at, 100)}` : field(at, 100));
      longPath = null;
      // The tarball prefixes everything with "<repo>-<sha>/"; the path after it is the repo's own.
      if (size && name) files.set(name.slice(name.indexOf("/") + 1), body);
    }
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return files;
}

/* --------------------------------- writing --------------------------------- */

const args = new Set(process.argv.slice(2));
const only = args.has("--only-nt") ? BOOKS.filter(([, n]) => Number(n) >= 40) : BOOKS;

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

console.log("fetching three sources…");
const repos = {};
for (const [key, s] of Object.entries(SOURCES)) {
  const files = await fetchRepo(s.repo, s.sha);
  repos[key] = files;
  if (!files.size) throw new Error(`${s.repo}: empty tarball`);
  console.log(`  ${key}: ${files.size} files from ${s.repo}@${s.sha.slice(0, 7)}`);
}

const toc = { books: [], verses: { vi1926: 0, viovcb: 0, enweb: 0 } };
const gaps = [];
let bytes = 0;

for (const [code, num, usfm, vi, en, abbr] of only) {
  const book = { code, usfm, num: Number(num), vi, en, abbr, chapters: [], verses: { vi1926: 0, viovcb: 0, enweb: 0 } };
  const texts = {};
  for (const [key, s] of Object.entries(SOURCES)) {
    const raw = repos[key].get(s.file(code, num));
    if (!raw) throw new Error(`${s.repo}: no ${s.file(code, num)}`);
    texts[key] = s.parse(raw);
  }

  const count = Math.max(...Object.values(texts).map((c) => c.length));
  const dir = join(OUT, code);
  mkdirSync(dir, { recursive: true });

  for (let ch = 1; ch <= count; ch++) {
    const out = {};
    let longest = 0;
    for (const key of Object.keys(SOURCES)) {
      const verses = texts[key][ch - 1] ?? [];
      // Trim trailing holes so the file holds nothing but verses.
      let last = verses.length;
      while (last > 0 && !verses[last - 1]) last--;
      out[key] = verses.slice(0, last);
      longest = Math.max(longest, last);
      book.verses[key] += out[key].filter(Boolean).length;
      // Holes inside a chapter make paragraph numbers drift from verse numbers; count them.
      const holes = out[key].slice(0, longest).filter((x) => !x).length;
      if (holes && key !== "viovcb") gaps.push(`${code} ${ch}: ${key} missing ${holes}`);
    }
    book.chapters.push(longest);
    const json = JSON.stringify(out);
    bytes += json.length;
    writeFileSync(join(dir, `${ch}.json`), json);
  }

  writeFileSync(join(dir, "index.json"), JSON.stringify(book));
  toc.books.push(book);
  for (const key of Object.keys(SOURCES)) toc.verses[key] += book.verses[key];
}

writeFileSync(join(OUT, "toc.json"), JSON.stringify(toc));
const mb = (n) => `${(n / 1024 / 1024).toFixed(2)} MB`;
console.log(`\nwrote ${toc.books.length} books, ${toc.books.reduce((a, b) => a + b.chapters.length, 0)} chapters, ${mb(bytes)} of chapter text`);
console.log(`verses: ${JSON.stringify(toc.verses)}`);
console.log(`toc.json ${mb(JSON.stringify(toc).length)}`);
if (gaps.length) {
  console.log(`\n${gaps.length} chapters where a verse number is missing (paragraph numbers drift there):`);
  for (const g of gaps.slice(0, 12)) console.log("  " + g);
}
