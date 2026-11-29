import type { Metadata } from "next";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Library } from "@/components/library/Library";
import type { ScriptureToc } from "@/lib/scripture";
import "./library.css";

export const metadata: Metadata = { title: "Library", alternates: { canonical: "/library" } };

/**
 * The canon, for the shelf: the same file /bible reads, so the 66 volumes are
 * on the shelf before the reader's own books have loaded from IndexedDB. A copy
 * of the app built without `npm run scripture` simply has no volumes to show.
 */
async function toc(): Promise<ScriptureToc | null> {
  try {
    return JSON.parse(await readFile(join(process.cwd(), "public/scripture/toc.json"), "utf8")) as ScriptureToc;
  } catch {
    return null;
  }
}

export default async function LibraryPage() {
  return <Library toc={await toc()} />;
}
