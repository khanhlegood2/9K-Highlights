export type KeyStatus = { house: boolean; free: { left: number; signedIn: boolean } | null };
const pending = new Map<string, { at: number; promise: Promise<KeyStatus | null> }>();

let activeAccount: string | undefined;

export function invalidateKeyStatus(account: string) { pending.delete(account); }

/** One status request for the header and dock, scoped to the current account.
 * Browser memory only (never CDN/server cache), short-lived and retryable. */
export function loadKeyStatus(account: string): Promise<KeyStatus | null> {
  if (activeAccount !== account) { pending.clear(); activeAccount = account; }
  const hit = pending.get(account);
  if (hit && Date.now() - hit.at < 30_000) return hit.promise;
  const promise = fetch("/api/key", { signal: AbortSignal.timeout(6000), cache: "no-store" })
    .then(async (r): Promise<KeyStatus | null> => r.ok ? await r.json() : null)
    .catch(() => null);
  pending.set(account, { at: Date.now(), promise });
  if (pending.size > 3) pending.delete(pending.keys().next().value!);
  void promise.then((value) => { if (!value && pending.get(account)?.promise === promise) pending.delete(account); });
  return promise;
}
