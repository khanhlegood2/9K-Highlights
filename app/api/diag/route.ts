import { streamChat } from "@/lib/ai";
import { buildMessages, type DocPayload } from "@/lib/prompts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Does the ask path actually produce words? Runs one real "explain" turn through
 * the same code the reader hits, and reports what came back: the first words,
 * the usage, and any error. Exists because a model can answer with an empty
 * reply and a receipt, which looks like a bug in the reader rather than the model.
 *
 * `/api/diag` renders this as a page; `/api/diag?json=1` returns JSON.
 * `?lang=vi` runs the same turn in Vietnamese, so the toggle is checkable too.
 * It never touches the database or a reader's key, and shows no secret.
 */
const DOC: DocPayload = {
  title: "Reading",
  author: "Henry David Thoreau",
  paras: [
    {
      n: 1,
      text: "With a little more deliberation in the choice of their pursuits, all men would perhaps become essentially students and observers, for certainly their nature and destiny are interesting to all alike.",
    },
    { n: 2, text: "Books must be read as deliberately and reservedly as they were written." },
  ],
};

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const asked = params.get("model") ?? "free";
  const lang = params.get("lang") === "vi" ? "vi" : "en";
  const started = Date.now();

  let content = "";
  let firstWords = "";
  let error = "";
  let model = "";
  let usage: unknown = null;
  let events = 0;

  for await (const ev of streamChat({
    messages: buildMessages(DOC, { action: "explain", quote: "With a little more deliberation in the choice of their pursuits", from: 1, to: 1 }, [], "short", undefined, false, lang),
    model: (asked as "free") ?? "free",
    maxTokens: 900,
  })) {
    events += 1;
    if (ev.type === "content") {
      content += ev.text;
      if (!firstWords && content.length >= 120) firstWords = content.slice(0, 120);
    } else if (ev.type === "meta") model = ev.model;
    else if (ev.type === "usage") usage = ev.usage;
    else if (ev.type === "error") error = ev.text;
  }

  const result = {
    ok: content.trim().length > 0,
    asked,
    lang,
    model,
    ms: Date.now() - started,
    chars: content.length,
    events,
    first: firstWords || content.slice(0, 120),
    usage,
    error: error || undefined,
  };

  if (new URL(req.url).searchParams.get("json") === "1") {
    return Response.json(result, { status: result.ok ? 200 : 503 });
  }
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return new Response(
    `<!doctype html><meta charset="utf-8"><title>Game9K diag</title>
<body style="font:14px/1.6 ui-monospace,monospace;max-width:56rem;margin:3rem auto;padding:0 1rem">
<h1 style="font-size:1.1rem">Ask path</h1>
<p style="font-size:1.05rem;color:${result.ok ? "#1a7f37" : "#cf222e"}">${result.ok ? "✓ wrote an answer" : "✗ wrote nothing"}</p>
<pre style="white-space:pre-wrap;background:#f6f3ec;padding:1rem;border-radius:8px">${esc(JSON.stringify(result, null, 2))}</pre>
<p><a href="/api/diag?model=${asked}&lang=${lang}&json=1">JSON</a> · <a href="/api/diag?lang=${lang === "vi" ? "en" : "vi"}">${lang === "vi" ? "same turn in English" : "cùng lượt đó bằng tiếng Việt"}</a></p>
</body>`,
    { status: 200, headers: { "content-type": "text/html; charset=utf-8" } }
  );
}
