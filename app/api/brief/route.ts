import { briefTask, systemFor, type DocPayload } from "@/lib/prompts";
import { completeJSON, DEFAULT_MODEL, hasHouseKey, isModelKey } from "@/lib/ai";
import { undash, type BriefData } from "@/lib/article";
import { chargeFree, checkFree, estimateUsd, NEED_KEY_EN, NEED_KEY_VI, needKey } from "@/lib/quota";
import type { Lang } from "@/lib/lang";
import { MODELS } from "@/lib/models";

export const runtime = "nodejs";
export const maxDuration = 120;

/**
 * A summary that fails has to fail in JSON.
 *
 * The app reads this route's answer with `res.json()`. An exception escaping the
 * handler becomes a platform HTML error page, which the app then reports as
 * "Connection lost: SyntaxError: Unexpected token '<'" — a message about parsing,
 * for a fault that has nothing to do with parsing, and one that hides the reason.
 */
export async function POST(req: Request) {
  try {
    return await summarise(req);
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : "The summary did not finish." },
      { status: 500 }
    );
  }
}

async function summarise(req: Request) {
  let body: { apiKey?: string; model?: string; doc?: DocPayload; lang?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Body must be JSON." }, { status: 400 });
  }
  const doc = body.doc;
  if (!doc?.title || !Array.isArray(doc.paras) || doc.paras.length === 0) {
    return Response.json({ error: "doc is required." }, { status: 400 });
  }

  const lang: Lang = body.lang === "vi" ? "vi" : "en";
  const apiKey = body.apiKey?.trim() || undefined;
  // A gloss of the whole text spends from the same free allowance.
  let free: Awaited<ReturnType<typeof checkFree>> | null = null;
  if (!apiKey) {
    if (!hasHouseKey()) return needKey(null, undefined, lang === "vi" ? NEED_KEY_VI : NEED_KEY_EN);
    free = await checkFree(req);
    if (!free.ok) return needKey(free, undefined, lang === "vi" ? NEED_KEY_VI : NEED_KEY_EN);
  }

  const model = isModelKey(body.model) ? body.model : DEFAULT_MODEL;
  const result = await completeJSON<BriefData>({
    model,
    apiKey,
    signal: req.signal,
    // Thinking first: checking a text's headline figures against its own tables is arithmetic, and without it the
    // model repeats the abstract. About 10 s instead of 3 on a 14k-token paper, and half a cent more. The thinking
    // spends from max_tokens (up to 7k on that paper), so the budget is generous.
    thinking: true,
    maxTokens: 16000,
    messages: [
      { role: "system", content: systemFor(doc) },
      { role: "user", content: briefTask(lang) },
    ],
  });
  if (free) {
    const chars = doc.paras.reduce((a, p) => a + (p.text?.length ?? 0), 0);
    await chargeFree(free.subject, result.ok ? result.usage.costUsd : result.refused ? 0 : estimateUsd(chars, MODELS[model].inPerM));
  }
  if (!result.ok && result.code && free) return needKey({ ...free, ok: false, reason: "everyone" });
  if (!result.ok) return Response.json({ error: result.error }, { status: 502 });

  // Keep only well-formed, in-range items so the UI never links to nothing.
  const valid = new Set(doc.paras.map((p) => p.n));
  const d = result.data;
  // The shared system prompt asks glosses to ==mark== their answer; a brief has no use for it.
  const clean = (t: string) => undash(t).replace(/==/g, "");
  const cited = (list: unknown, max: number) =>
    (Array.isArray(list) ? (list as { text?: unknown; cite?: unknown }[]) : [])
      .filter((c): c is { text: string; cite?: unknown } => Boolean(c) && typeof c.text === "string" && c.text.trim().length > 0)
      .map((c) => ({ text: clean(c.text), cite: valid.has(Number(c.cite)) ? Number(c.cite) : 0 }))
      .slice(0, max);
  const brief: BriefData = {
    gist: clean(String(d.gist ?? "")),
    claims: cited(d.claims, 6),
    caveats: cited(d.caveats, 4),
    sections: (Array.isArray(d.sections) ? d.sections : [])
      .filter((s) => s && typeof s.title === "string" && valid.has(Number(s.start)))
      .map((s) => ({ title: clean(s.title), start: Number(s.start) }))
      .sort((a, b) => a.start - b.start)
      .slice(0, 10),
  };
  return Response.json({ brief, usage: result.usage, model }, { headers: free ? { "X-Free-Left": free.left.toFixed(3) } : undefined });
}
