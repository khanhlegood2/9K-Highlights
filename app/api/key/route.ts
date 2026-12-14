import { allow, clientId } from "@/lib/ratelimit";
import { peekFree } from "@/lib/quota";
import { APP_UA, hasHouseKey, providerFor, PROVIDERS } from "@/lib/ai";

export const runtime = "nodejs";

/**
 * Validates a pasted key with a zero-cost model listing, against the host the key
 * belongs to: an OpenRouter key starts `sk-or-`, anything else is Together's.
 * The key is never stored or logged.
 */
export async function POST(req: Request) {
  // A few tries a minute is plenty for a person, and keeps the route from checking keys in bulk.
  if (!allow(`key:${clientId(req)}`, 10, 60_000)) return Response.json({ ok: false, busy: true }, { status: 429 });
  let body: { apiKey?: string } = {};
  try {
    body = await req.json();
  } catch {}
  const key = body.apiKey?.trim();
  if (!key) return Response.json({ ok: false });
  const provider = providerFor(key);
  try {
    const res = await fetch(PROVIDERS[provider].url_models, {
      headers: { Authorization: `Bearer ${key}`, "User-Agent": APP_UA },
      signal: AbortSignal.timeout(10_000),
    });
    return Response.json({ ok: res.ok, provider, ...(!res.ok && res.status !== 401 && res.status !== 403 ? { lost: true } : {}) });
  } catch {
    return Response.json({ ok: false, provider, lost: true });
  }
}

/** Whether there is a shared key, and how much of today's free allowance is left on it. */
export async function GET(req: Request) {
  const house = hasHouseKey();
  return Response.json({ house, free: house ? await peekFree(req) : null });
}
