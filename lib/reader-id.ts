/**
 * The reader id itself: making one, reading the copies that need no IndexedDB.
 *
 * A leaf on purpose — no imports at all. The identity store (lib/identity.ts)
 * makes and keeps the id in IndexedDB, and lib/settings-db.ts needs to put the id
 * on the request it sends for a setting; if this file imported either one, those
 * two would import each other and one of them would read an uninitialised value.
 */

/** Read synchronously by the sync client and the boot script. */
export const READER_MIRROR = "gloss:reader";
/** The server's copy, so a page request with no header still has a name. */
export const READER_COOKIE = "gloss_reader";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isReaderId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** A v4 UUID: crypto's own where it exists, and a correct fallback for older browsers. */
export function newReaderId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = new Uint8Array(16);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** The id without waiting for IndexedDB: the mirror or the cookie. Null until the first visit has made one. */
export function readerIdNow(): string | null {
  try {
    const mirror = typeof localStorage !== "undefined" ? localStorage.getItem(READER_MIRROR) : null;
    if (isReaderId(mirror)) return mirror;
  } catch {}
  if (typeof document !== "undefined") {
    const hit = document.cookie.split("; ").find((c) => c.startsWith(`${READER_COOKIE}=`));
    const id = hit?.slice(READER_COOKIE.length + 1);
    if (isReaderId(id)) return id;
  }
  return null;
}

/** Both copies of an id this device has just made (or already had). */
export function rememberReaderId(id: string): void {
  try {
    localStorage.setItem(READER_MIRROR, id);
  } catch {}
  try {
    // Lax is enough: it only has to be sent with a page load, never with a cross-site post.
    document.cookie = `${READER_COOKIE}=${id}; Path=/; Max-Age=31536000; SameSite=Lax`;
  } catch {}
}
