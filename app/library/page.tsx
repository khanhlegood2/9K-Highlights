import { readScriptureToc as toc } from "@/lib/scripture-server";
import type { Metadata } from "next";
import { Library } from "@/components/library/Library";
import "./library.css";

export const metadata: Metadata = { title: "Library", alternates: { canonical: "/library" } };

/**
 * The canon, for the shelf: the same file /bible reads, so the 66 volumes are
 * on the shelf before the reader's own books have loaded from IndexedDB. A copy
 * of the app built without `npm run scripture` simply has no volumes to show.
 */

export default async function LibraryPage() {
  return <Library toc={await toc()} />;
}
