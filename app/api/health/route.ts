import { db, schemaGaps } from "@/lib/db";
import { hasHouseKey, houseKey, probeModels, PROVIDERS } from "@/lib/ai";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The tables db/schema.sql creates. Reported so a half-migrated database is obvious. */
const TABLES = ["readers", "articles", "highlights", "glosses", "briefs", "progress", "settings", "free_usage", "covers", "agent_tokens"] as const;

type Check = { ok: boolean; detail?: string; error?: string };

/**
 * Deployment health: which services are configured, and does the database answer?
 * Never returns a secret, only whether each one is set. Not behind Clerk (see
 * proxy.ts), so this is readable before the app itself can render.
 *
 * JSON for scripts (`curl ... | jq`), a plain page when opened in a browser.
 */
export async function GET(req: Request) {
  const probe = new URL(req.url).searchParams.get("probe") === "1" && hasHouseKey() ? await probeModels() : null;
  const database = await checkDatabase();
  const services: Record<string, Check> = {
    database,
    clerk:
      process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY
        ? { ok: true }
        : { ok: false, error: "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY are not set; every page needs them." },
    answers: hasHouseKey()
      ? { ok: true, detail: `Free answers on ${PROVIDERS[houseKey()!.provider].label}.` }
      : { ok: false, error: "Set OPENROUTER_API_KEY (free) or TOGETHER_API_KEY; readers can still answer with their own key." },
    // Pictures, voice and careful PDFs are Together-only: OpenRouter has no image or TTS models.
    together: process.env.TOGETHER_API_KEY
      ? { ok: true, detail: "Covers, read-aloud and careful PDFs available." }
      : { ok: false, error: "Not set: covers and read-aloud are off. Answers are unaffected." },
    search: process.env.EXA_API_KEY ? { ok: true } : { ok: false, error: "EXA_API_KEY is not set; optional." },
    // Reported but not required: a failed card costs a preview picture, not an answer.
    cards: await checkCards(),
  };

  // Everything but web search is needed for the app to work at all.
  // Answers are what a visitor needs. Together only adds covers and read-aloud.
  const ready = database.ok && services.clerk.ok && services.answers.ok;
  if ((req.headers.get("accept") ?? "").includes("text/html")) {
    // 200 for the page: the verdict is in the body, and a browser should still
    // show the table rather than an error screen. JSON keeps 503 for monitors.
    return new Response(page(ready, services), { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  }
  return Response.json({ ready, services, ...(probe ? { models: probe } : {}) }, { status: ready ? 200 : 503 });
}

/** The same report as a page, for opening in a browser instead of piping to jq. */
function page(ready: boolean, services: Record<string, Check>): string {
  const rows = Object.entries(services)
    .map(([name, s]) => {
      const mark = s.ok ? "✓" : "✗";
      const colour = s.ok ? "#1a7f37" : "#cf222e";
      return `<tr><td>${name}</td><td style="color:${colour};font-weight:600">${mark}</td><td>${s.detail ?? s.error ?? ""}</td></tr>`;
    })
    .join("");
  return `<!doctype html><meta charset="utf-8"><title>Game9K health</title>
<body style="font:15px ui-monospace,monospace;max-width:52rem;margin:3rem auto;padding:0 1rem;line-height:1.6">
<h1 style="font-size:1.2rem">Game9K health</h1>
<p style="font-size:1.1rem">${ready ? "✓ ready" : "✗ not ready"}</p>
<table cellpadding="6" style="border-collapse:collapse;width:100%">${rows}</table>
<p style="color:#666;font-size:.85rem">No secret is shown, only whether it is set. <a href="/api/health">JSON</a></p>
</body>`;
}

/**
 * Do the shared notes' own social cards still draw, in this deployment?
 *
 * The card is a PNG made at request time by satori and a wasm renderer, from bytes
 * read off the filesystem — three things that can break in a serverless bundle
 * while every page around them keeps rendering. It is checked here, next to the
 * database, because a broken card is invisible in a browser and only shows up as a
 * grey rectangle in someone's chat.
 *
 * It draws a fixed note rather than a real one: the check must not depend on there
 * being a live publication, and running the same picture every time is what makes
 * "did it draw?" a fair question. The bytes are counted, never returned.
 */
async function checkCards(): Promise<Check> {
  try {
    const { default: OpengraphImage, size } = await import("@/app/p/[slug]/opengraph-image");
    const res = await OpengraphImage({ params: Promise.resolve({ slug: "__health__" }) });
    // An unknown slug is answered by the drawing itself (see the route: it draws a
    // stand-in rather than a 404), so a non-image here means the renderer failed.
    if (!(res instanceof Response)) return { ok: false, error: "The card route did not answer with an image." };
    const bytes = (await res.arrayBuffer()).byteLength;
    if (!res.ok || bytes < 1000) {
      return { ok: false, error: `The card route answered ${res.status} with ${bytes} bytes.` };
    }
    return { ok: true, detail: `${size.width}×${size.height} PNG, ${Math.round(bytes / 1024)} KB, drawn on request.` };
  } catch (e) {
    // The message, not the stack: enough to see which half failed (fonts, wasm,
    // the renderer) without turning the health page into a log.
    return { ok: false, error: e instanceof Error ? `${e.name}: ${e.message}`.slice(0, 300) : "The card renderer failed." };
  }
}

async function checkDatabase(): Promise<Check> {
  if (!process.env.DATABASE_URL) return { ok: false, error: "DATABASE_URL is not set." };
  try {
    const rows = await db().query(
      "select table_name from information_schema.tables where table_schema = 'public' and table_name = any($1::text[])",
      [TABLES]
    );
    const found = rows.map((r) => String(r.table_name));
    const missing = TABLES.filter((t) => !found.includes(t));
    if (missing.length) return { ok: false, detail: "Connected.", error: `Missing tables: ${missing.join(", ")}. Run the build (or \`npm run db:migrate\`).` };
    // A table that exists is not a table that can be written to: columns added to
    // db/schema.sql later never reach a database created before them.
    const gaps = await schemaGaps();
    const short = Object.entries(gaps);
    if (short.length) {
      return {
        ok: false,
        detail: `${found.length} tables present.`,
        error: `Missing columns: ${short.map(([t, cols]) => `${t}(${cols.join(", ")})`).join("; ")}. Run the build (or \`npm run db:migrate\`).`,
      };
    }
    return { ok: true, detail: `${found.length} tables, every synced column present.` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "The database did not answer." };
  }
}
