import { peekFree } from "@/lib/quota";
import { APP_UA, hasHouseKey, providerFor, PROVIDERS } from "@/lib/ai";

export const runtime = "nodejs";

/**
 * Validates a pasted key with a zero-cost model listing, against the host the key
 * belongs to: an OpenRouter key starts `sk-or-`, anything else is Together's.
 * The key is never stored or logged.
 */
export async function POST(req: Request) {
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
    return Response.json({ ok: res.ok, provider });
  } catch {
    return Response.json({ ok: false, provider });
  }
}

/** Whether there is a shared key, and how much of today's free allowance is left on it. */
export async function GET(req: Request) {
  const house = hasHouseKey();
  return Response.json({ house, free: house ? await peekFree(req) : null });
}
