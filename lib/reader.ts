/**
 * Who is asking, on the server.
 *
 * The reader id is a UUID the device made on its first visit, before the app knew
 * whether anyone would sign in (lib/identity.ts). It travels in a header, because
 * it is not a secret and not a session: it is the name of a shelf. The account, if
 * there is one, comes from Clerk.
 *
 * Signing in does not replace the UUID. The account claims it (lib/db.claimReader),
 * so the work a reader did signed out is the work they find signed in, on the same
 * device. A second account sending the same UUID is refused: the first claim wins.
 */

import { auth } from "@clerk/nextjs/server";
import { claimReader, type Reader } from "./db";

export const READER_HEADER = "x-gloss-reader";

/** A UUID, and nothing else: this string becomes a primary key. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const isReaderId = (v: string) => UUID.test(v);

/**
 * The account behind this request, or none.
 *
 * Clerk is optional — proxy.ts skips it entirely when it has no secret key — and
 * auth() throws rather than returning null when its middleware did not run. A
 * deployment without Clerk, a preview, a request the middleware passed over: all
 * of those mean "no account", not "this request failed". Treating them as
 * failures turned a text held by the browser that asked for it into a 500.
 */
async function account(): Promise<string | null> {
  try {
    const { userId } = await auth();
    return userId ?? null;
  } catch {
    return null;
  }
}

/**
 * The reader behind this request, or null when it brought neither a UUID nor an
 * account. A device that has not made its UUID yet is not "everyone": it gets
 * nothing rather than somebody else's rows.
 */
export async function readerFrom(req: Request): Promise<Reader | null> {
  const userId = await account();
  const raw = req.headers.get(READER_HEADER)?.trim() ?? "";
  const readerId = isReaderId(raw) ? raw : userId ?? "";
  if (!readerId) return null;
  return { readerId, userId: userId ?? null };
}

/**
 * The reader behind this request, with the account's claim made first.
 *
 * Returns null when the UUID belongs to another account: that request must not be
 * served, or a copied UUID would read a shelf it does not own.
 */
export async function claimedReader(req: Request): Promise<Reader | null> {
  const reader = await readerFrom(req);
  if (!reader) return null;
  if (!(await claimReader(reader))) return null;
  return reader;
}
