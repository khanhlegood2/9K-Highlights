"use client";

/**
 * The reader's settings, kept in three places at once, in this order:
 *
 *   1. **IndexedDB**, synchronously with the write, so the choice is on the
 *      device before anything is asked of the network.
 *   2. **localStorage**, the same object, because the boot script in <head>
 *      reads it before React exists: that is what stops a theme or a language
 *      from flashing on a cold load.
 *   3. **The account**, immediately, when someone is signed in, so the language
 *      picked on a phone is the language the desktop reads in.
 *
 * Settings are small and belong to the reader, not to a text, so they travel as
 * one row (`id = "settings"`) through the same /api/sync route as the library.
 */

import { DEFAULT_SETTINGS, SETTINGS_KEY, type Settings } from "./settings";
import { readerIdNow } from "./reader-id";

const DB_NAME = "gloss";
const STORE = "settings";
const KEY = "settings";

let dbp: Promise<IDBDatabase> | null = null;

/** The store the reader's UUID lives in: made in lib/identity.ts, kept with everything else. */
export const IDENTITY_STORE = "identity";

/**
 * The app's one IndexedDB, at version 4: v1 held texts, v2 added original PDFs,
 * v3 added settings, v4 the reader's UUID — the anonymous id the shelf is filed
 * under before anyone signs in. Every opener asks for the same version, so
 * whichever page runs first performs the upgrade the others wait for.
 */
export function idb(): Promise<IDBDatabase> {
  dbp ??= new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("No IndexedDB in this browser."));
    const req = indexedDB.open(DB_NAME, 4);
    req.onupgradeneeded = () => {
      for (const name of ["docs", "files", STORE, IDENTITY_STORE])
        if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  dbp.catch(() => (dbp = null));
  return dbp;
}

/** IndexedDB, and nothing else: the durable copy on this device. */
export async function readStoredSettings(): Promise<Partial<Settings> | null> {
  try {
    const db = await idb();
    const found = await new Promise<Partial<Settings> | undefined>((resolve, reject) => {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).get(KEY);
      req.onsuccess = () => resolve(req.result as Partial<Settings> | undefined);
      req.onerror = () => reject(req.error);
    });
    return found ?? null;
  } catch {
    return null;
  }
}

/**
 * Write to IndexedDB and localStorage, and resolve once the device holds it.
 *
 * The IndexedDB write is started first; the localStorage mirror follows in the
 * same tick because it is what the boot script reads before React exists. Both
 * finish before this resolves, so the caller can push to the account afterwards
 * knowing the device already has the change.
 */
export async function storeSettings(settings: Settings): Promise<void> {
  const written = (async () => {
    try {
      const db = await idb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).put(settings, KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    } catch {
      // A private window with no IndexedDB still gets the localStorage copy.
    }
  })();
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {}
  await written;
}

/** What the boot script reads, for a load before IndexedDB can be asked. Synchronous on purpose. */
export function readMirror(): Partial<Settings> {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") as Partial<Settings>;
  } catch {
    return {};
  }
}

export const withDefaults = (s: Partial<Settings> | null | undefined): Settings => ({ ...DEFAULT_SETTINGS, ...(s ?? {}) });

/**
 * The row's id in the settings table. One row for the whole reader, since these
 * are preferences rather than things that can arrive one at a time.
 */
export const SETTINGS_ROW = "settings";

/* ---------- and the account ---------- */

/**
 * Whether this browser is signed in and syncing. Set by lib/sync.ts when the
 * account sync starts and stops, so a signed-out reader never calls the route:
 * their language is kept on the device under their UUID until they sign in.
 */
let syncing = false;
/**
 * Settings may only be pushed once the account's copy has been read. Otherwise a
 * new device, still holding the defaults, would push them up and wipe the
 * language the reader set on their phone.
 */
let ready = false;
/**
 * The reader has chosen something on this device since the last pull began. Their
 * choice is newer than any row that pull brings, so it is kept and pushed rather
 * than overwritten. Cleared when a pull starts, which is the one moment the
 * account's copy is known to be the freshest thing in hand.
 */
let localTouched = false;

export const settingsTouched = () => localTouched;

/**
 * A pull is starting. Anything the reader changes from now until it lands is
 * newer than the rows it brings, and is pushed instead of being pulled over.
 */
export function beginSettingsPull() {
  localTouched = false;
}
export const markSettingsTouched = () => {
  localTouched = true;
};
/** Where to read the live settings from. Wired by lib/store.ts, so this file never has to import it back. */
let source: (() => Settings) | null = null;
export function settingsSource(fn: () => Settings) {
  source = fn;
}
let inFlight: Promise<void> | null = null;
let again = false;

export function watchSettings(on: boolean) {
  syncing = on;
  if (!on) ready = false;
}

/** The account's settings have been read: from now on a local change may be pushed up. */
export function settingsPulled() {
  ready = true;
}

/**
 * Send the current settings to the account now.
 *
 * Every write calls this, which is what "save locally, then sync at once" means
 * here: IndexedDB holds the change before this runs, and this does not wait for
 * a timer. A write that lands while this is in flight is not lost — the loop
 * sends the latest copy once more before it finishes.
 */
export function pushSettings(): Promise<void> {
  if (!syncing || !ready || typeof fetch === "undefined") return Promise.resolve();
  if (inFlight) {
    again = true;
    return inFlight;
  }
  inFlight = (async () => {
    try {
      do {
        again = false;
        const data = source?.();
        if (!data) return;
        const reader = readerIdNow();
        const res = await fetch("/api/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(reader ? { "x-gloss-reader": reader } : {}) },
          body: JSON.stringify({
            changes: { settings: [{ id: SETTINGS_ROW, articleId: SETTINGS_ROW, data }] },
          }),
        });
        // Offline, signed out mid-flight, or the table is not there yet: the local
        // copies already hold the change and the next sync cycle pushes it.
        if (!res.ok) return;
      } while (again);
    } catch {
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}
