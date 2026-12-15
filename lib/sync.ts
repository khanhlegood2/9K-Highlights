"use client";

/**
 * Account sync for signed-in readers. The browser stays the source of truth
 * while you read; this mirrors it to the account and back.
 *
 * - Push: what changed since the last push, found by comparing each entity's
 *   stable JSON with a baseline of what the server already has. Deletions are
 *   entities in the baseline that are gone locally, sent as tombstones.
 * - Pull: rows changed since the last pull, merged in with applyRemote. The
 *   baseline then records them, so they are not pushed straight back.
 * - Texts travel separately: pushed once with the shelf entry, fetched on
 *   another device only when it is opened there.
 *
 * The baseline lives in localStorage per user, so a second account on the
 * same browser starts fresh and receives what is on this device.
 *
 * While a page watches the shelf (the library), it also pulls every few
 * seconds, so what an agent saves arrives while you look.
 */

import { forgetDoc, loadDoc, saveDoc, useStore, type RemoteChanges } from "./store";
import { beginSettingsPull, pushSettings, SETTINGS_ROW, settingsPulled, settingsTouched, watchSettings } from "./settings-db";
import type { Article } from "./article";
import { forgetCover } from "./covers";
import { ensureReaderId } from "./identity";
import { readerIdNow } from "./reader-id";
import { readJson } from "./json";
import { readArticleResponse, type AccountTextResult } from "./article-response";

/**
 * Every request about this reader's shelf carries its reader id.
 *
 * The id is the anonymous UUID the device made on its first visit (lib/identity.ts);
 * the account, when there is one, is the claim on it. Sending it signed out as
 * well as signed in is the point: the shelf is filed under the UUID from the
 * first line highlighted, not from the first sign-in.
 */
const withReader = (headers: Record<string, string> = {}) => {
  const id = readerIdNow();
  return id ? { ...headers, "x-gloss-reader": id } : headers;
};
export const readerFetch = (url: string, init: RequestInit = {}) =>
  fetch(url, { ...init, headers: withReader((init.headers as Record<string, string>) ?? {}) });

const COLLECTIONS = ["articles", "highlights", "glosses", "briefs", "progress", "settings"] as const;
type Collection = (typeof COLLECTIONS)[number];

type Entity = { articleId: string; data: unknown; key: string };
type Snapshot = { entities: Record<Collection, Map<string, Entity>>; busy: Set<string> };
type Baseline = { since: string | null; seen: Record<Collection, Record<string, [key: string, articleId: string]>> };
type OutRow = { id: string; articleId: string; data: unknown; deleted?: boolean; doc?: Article };

/** Pushes are split to stay well under the 4.5MB request cap. */
const BATCH_BYTES = 1_500_000;
const MAX_BODY = 4_300_000;
/** Pulls overlap a little, so a write that landed while the last pull ran is not missed. Applying a row twice is harmless. */
const OVERLAP_MS = 30_000;

/** JSON with sorted keys, so the same object always compares equal, whatever order Postgres hands keys back in. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object")
    return `{${Object.keys(v)
      .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  return JSON.stringify(v) ?? "null";
}

function snapshot(): Snapshot {
  const st = useStore.getState();
  const entities = Object.fromEntries(COLLECTIONS.map((c) => [c, new Map<string, Entity>()])) as Snapshot["entities"];
  const busy = new Set<string>();
  const put = (c: Collection, id: string, articleId: string, data: unknown) => entities[c].set(id, { articleId, data, key: stable(data) });

  for (const item of st.library) put("articles", item.id, item.id, item);
  for (const [aid, list] of Object.entries(st.highlights)) for (const h of list) put("highlights", h.id, aid, h);
  for (const [aid, list] of Object.entries(st.glosses))
    for (const g of list) {
      // An answer still being written is left alone until it settles.
      if (g.turns.some((t) => t.streaming)) busy.add(`glosses:${g.id}`);
      else put("glosses", g.id, aid, g);
    }
  for (const [aid, b] of Object.entries(st.briefs)) {
    if (b.status === "ready") put("briefs", aid, aid, b);
    else busy.add(`briefs:${aid}`);
  }
  for (const [aid, p] of Object.entries(st.progress)) put("progress", aid, aid, p);
  // Preferences are one row, not per text: the reader's language and type follow them anywhere.
  put("settings", SETTINGS_ROW, SETTINGS_ROW, st.settings);
  return { entities, busy };
}

/** Pages that want arrivals as they happen, and how to tell the running sync. */
let watchers = 0;
let poke: (() => void) | null = null;
const WATCH_MS = 5000;

/** Pull now and every few seconds while the returned stop hasn't been called. */
export function watchShelf(): () => void {
  watchers++;
  poke?.();
  return () => {
    watchers--;
  };
}

const emptyBaseline = (): Baseline => ({ since: null, seen: Object.fromEntries(COLLECTIONS.map((c) => [c, {}])) as Baseline["seen"] });

export function startSync(userId: string) {
  // Before the first request: the device's reader id, made now if this is the first visit.
  void ensureReaderId();
  // The baseline is per account *and* per device id: the same UUID on two accounts
  // must not make one account's push look like the other's.
  const storeKey = `gloss:sync:${userId}:${readerIdNow() ?? "anon"}`;
  let base: Baseline = emptyBaseline();
  try {
    const raw = localStorage.getItem(storeKey);
    if (raw) base = { ...emptyBaseline(), ...JSON.parse(raw) };
  } catch {}
  const save = () => {
    try {
      localStorage.setItem(storeKey, JSON.stringify(base));
    } catch {}
  };

  let stopped = false;
  // One operation at a time: a pull never lands in the middle of a push.
  let chain: Promise<unknown> = Promise.resolve();
  const serial = (fn: () => Promise<void>) => (chain = chain.then(() => (stopped ? undefined : fn())).catch(() => {}));

  async function push() {
    const { entities, busy } = snapshot();
    const rows: { c: Collection; row: OutRow; key: string | null; size: number }[] = [];
    for (const c of COLLECTIONS) {
      const seen = base.seen[c];
      for (const [id, e] of entities[c]) {
        if (seen[id]?.[0] === e.key) continue;
        const row: OutRow = { id, articleId: e.articleId, data: e.data };
        // A text goes up with its first shelf entry, and again when it is replaced (its rev changes).
        // Samples ship with the app.
        if (c === "articles" && (e.data as { origin?: string }).origin !== "sample") {
          const doc = await loadDoc(id);
          if (doc) row.doc = doc;
        }
        rows.push({ c, row, key: e.key, size: JSON.stringify(row).length });
      }
      for (const [id, [, articleId]] of Object.entries(seen)) {
        if (entities[c].has(id) || busy.has(`${c}:${id}`)) continue;
        rows.push({ c, row: { id, articleId, data: {}, deleted: true }, key: null, size: id.length + articleId.length + 64 });
      }
    }
    if (!rows.length) return;

    // Too big for one request even alone: send the shelf entry without the text.
    for (const r of rows) {
      if (r.size > MAX_BODY && r.row.doc) {
        delete r.row.doc;
        r.size = JSON.stringify(r.row).length;
      }
    }

    let batch: typeof rows = [];
    let bytes = 0;
    const flush = async () => {
      if (!batch.length) return;
      const changes: Partial<Record<Collection, OutRow[]>> = {};
      for (const r of batch) (changes[r.c] ??= []).push(r.row);
      const res = await readerFetch("/api/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ changes }) });
      if (await noAccounts(res)) stopped = true;
      if (!res.ok) throw new Error(`push ${res.status}`);
      for (const r of batch) {
        if (r.key === null) delete base.seen[r.c][r.row.id];
        else base.seen[r.c][r.row.id] = [r.key, r.row.articleId];
      }
      save();
      batch = [];
      bytes = 0;
    };
    for (const r of rows) {
      if (bytes + r.size > BATCH_BYTES) await flush();
      batch.push(r);
      bytes += r.size;
    }
    await flush();
  }

  async function pull() {
    const q = base.since ? `?since=${encodeURIComponent(new Date(Date.parse(base.since) - OVERLAP_MS).toISOString())}` : "";
    const res = await readerFetch(`/api/sync${q}`);
    // A failed pull is not an empty account. `applyRemote` treats every row it is
    // told about as gone from the shelf, so a response that arrived without rows —
    // a 500 with an HTML body, say — must stop here rather than be read as "the
    // reader has no books". Nothing is applied, and the shelf that is on screen
    // stays on screen until the server can answer.
    if (await noAccounts(res)) stopped = true;
    if (!res.ok) throw new Error(`pull ${res.status}`);
    const body = await readJson<{ now: string; changes: RemoteChanges }>(res);
    if (!body.changes || typeof body.changes !== "object") throw new Error(body.error ?? "pull had no changes");
    const { now, changes } = body;

    // A text replaced on another device: drop this device's copy so it is fetched fresh on open.
    for (const r of changes.articles ?? []) {
      const before = base.seen.articles[r.id];
      if (!r.deleted && r.data && before && (r.data as { rev?: number }).rev !== undefined && stable(r.data) !== before[0]) void forgetDoc(r.id);
      // Removed on another device: its painted cover goes from this one too.
      if (r.deleted) void forgetCover(r.id);
    }
    useStore.getState().applyRemote(changes);

    // Record what was pulled as what the server has, read back through the same snapshot as a push.
    const { entities } = snapshot();
    for (const c of COLLECTIONS) {
      for (const r of changes[c] ?? []) {
        const e = entities[c].get(r.id);
        if (r.deleted) delete base.seen[c][r.id];
        else if (e) base.seen[c][r.id] = [e.key, e.articleId];
      }
    }
    base.since = now;
    save();
  }

  const sync = () => serial(async () => {
    beginSettingsPull();
    await pull();
    // The account's settings are now in memory: a local change may be pushed from here on.
    settingsPulled();
    // Chosen on this device before the account's copy arrived: that choice is newer
    // than the row just read, so it goes up now rather than being pulled over.
    if (settingsTouched()) await pushSettings();
    await push();
  });

  let timer: ReturnType<typeof setTimeout> | null = null;
  const unsubscribe = useStore.subscribe((st, prev) => {
    if (!st.hydrated) return;
    // Settings are pushed by the write that changes them (lib/store.ts: IndexedDB,
    // then the account), and a change that arrived from another device is already
    // there. Nothing to debounce here.
    if (st.settings !== prev.settings) return;
    if (st.library === prev.library && st.highlights === prev.highlights && st.glosses === prev.glosses && st.briefs === prev.briefs && st.progress === prev.progress) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => serial(push), 2000);
  });

  let lastPull = 0;
  const pullIfStale = (ms: number) => {
    if (document.visibilityState === "hidden" || Date.now() - lastPull < ms) return;
    lastPull = Date.now();
    sync();
  };
  const onVisible = () => {
    if (document.visibilityState === "hidden") serial(push);
    else pullIfStale(watchers ? WATCH_MS : 20_000);
  };
  document.addEventListener("visibilitychange", onVisible);
  const ticker = setInterval(() => watchers && pullIfStale(WATCH_MS - 1000), WATCH_MS);
  poke = () => pullIfStale(3000);

  // From here on, every settings write is pushed immediately, not on the next cycle.
  watchSettings(true);

  lastPull = Date.now();
  sync();

  return {
    stop() {
      stopped = true;
      watchSettings(false);
      unsubscribe();
      if (timer) clearTimeout(timer);
      clearInterval(ticker);
      poke = null;
      document.removeEventListener("visibilitychange", onVisible);
    },
  };
}

/** Fetch an account copy without conflating permission/not-found/outage.
 * No private response cache. Check cancellation before saving a response from
 * an abandoned lookup; a valid copy can render even if local saving fails. */
export async function fetchText(id: string, signal: AbortSignal): Promise<AccountTextResult> {
  if (signal.aborted) return { status: "cancelled" };
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, 10_000);
  try {
    const response = await readerFetch(`/api/articles/${encodeURIComponent(id)}`, { signal: controller.signal, cache: "no-store" });
    const result = await readArticleResponse(response, id);
    if (signal.aborted) return { status: "cancelled" };
    if (controller.signal.aborted) return { status: "error" };
    if (result.status === "ready") await saveDoc(result.article);
    return signal.aborted ? { status: "cancelled" } : result;
  } catch {
    return { status: signal.aborted ? "cancelled" : "error" };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
}

/** The server has no database (a local run), so there is nothing to sync with: not a passing outage, which also answers 503. */
async function noAccounts(res: Response): Promise<boolean> {
  if (res.status !== 503) return false;
  try {
    return ((await res.clone().json()) as { code?: string }).code === "no_db";
  } catch {
    return false;
  }
}
