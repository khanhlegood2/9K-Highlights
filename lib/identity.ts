"use client";

/**
 * The reader's shelf has a name before the reader has one.
 *
 * On the first visit the browser makes a UUID — its reader id — and keeps it in
 * IndexedDB, the same database the texts and the settings live in. That id is
 * what every row is filed under: highlights, notes, the shelf, progress, the
 * language. Signing in does not throw it away; the account claims it
 * (lib/db.claimReader), so the four hours of reading done before signing in is
 * the shelf found after signing in, and the same shelf on another device once
 * that device signs in to the same account.
 *
 * Where the id lives, and why:
 *
 *   1. **IndexedDB** (`gloss` › `identity`, key `reader`) is the source of truth.
 *      It is the durable, larger store, and it is read in the same transaction
 *      that creates the id, so two tabs opening at once cannot make two ids.
 *   2. **localStorage** is a mirror, read synchronously by the sync client and by
 *      the boot script; a browser that refuses IndexedDB still gets a stable id
 *      for as long as it keeps that mirror.
 *   3. **A cookie** (`gloss_reader`, one year) is what lets the *server* name the
 *      same reader on a request that carries no header, such as the first paint
 *      of a page. It is not a credential: nothing is trusted from it that a claim
 *      does not allow (lib/reader.ts).
 *
 * A device that cannot store anything gets no id rather than a new one on every
 * page: an id that changes would scatter one reader's work across shelves that
 * can never be joined.
 */

import { IDENTITY_STORE, idb } from "./settings-db";
import { isReaderId, newReaderId, readerIdNow, rememberReaderId } from "./reader-id";
const STORE = IDENTITY_STORE;
const KEY = "reader";

// The id's own pieces are a leaf module (lib/reader-id.ts) so lib/settings-db.ts can
// put the id on its request without the two files importing each other.
export { isReaderId, newReaderId, READER_COOKIE, READER_MIRROR, readerIdNow } from "./reader-id";

/**
 * The id in IndexedDB, without making one. Used by the test harness and by
 * anything that wants to know whether this browser has a shelf name yet.
 */
export async function storedReaderId(): Promise<string | null> {
  try {
    const db = await idb();
    if (!db.objectStoreNames.contains(STORE)) return null;
    return await new Promise<string | null>((resolve) => {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).get(KEY);
      req.onsuccess = () => resolve(isReaderId(req.result) ? req.result : null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

/** One claim per page: the id is made once, and every caller waits on the same promise. */
let claimed: Promise<string | null> | null = null;

/**
 * This browser's reader id, made on first call and kept from then on.
 *
 * The read and the write happen in one read-write transaction, so two tabs
 * opening at the same moment agree on one id instead of each writing its own.
 * Resolves null only when the browser will not store anything at all.
 */
export function ensureReaderId(): Promise<string | null> {
  claimed ??= (async () => {
    const known = readerIdNow();
    if (known) return known;
    try {
      const db = await idb();
      const id = await new Promise<string | null>((resolve) => {
        const tx = db.transaction(STORE, "readwrite");
        const store = tx.objectStore(STORE);
        const get = store.get(KEY);
        let made: string | null = null;
        get.onsuccess = () => {
          const found = get.result;
          if (isReaderId(found)) made = found;
          else {
            made = newReaderId();
            store.put(made, KEY);
          }
        };
        tx.oncomplete = () => resolve(made);
        tx.onerror = () => resolve(null);
        tx.onabort = () => resolve(null);
      });
      if (!id) return null;
      rememberReaderId(id);
      return id;
    } catch {
      return null;
    }
  })();
  return claimed;
}

