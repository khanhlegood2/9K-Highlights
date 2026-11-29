import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The tables db/schema.sql creates. Reported so a half-migrated database is obvious. */
const TABLES = ["articles", "highlights", "glosses", "briefs", "progress", "free_usage", "covers", "agent_tokens"] as const;

type Check = { ok: boolean; detail?: string; error?: string };

/**
 * Deployment health: which services are configured, and does the database answer?
 * Never returns a secret, only whether each one is set. Not behind Clerk (see
 * proxy.ts), so this is readable before the app itself can render.
 */
export async function GET() {
  const database = await checkDatabase();
  const services: Record<string, Check> = {
    database,
    clerk:
      process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY
        ? { ok: true }
        : { ok: false, error: "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY are not set; every page needs them." },
    together: process.env.TOGETHER_API_KEY
      ? { ok: true }
      : { ok: false, error: "TOGETHER_API_KEY is not set; readers can still answer with their own key." },
    search: process.env.EXA_API_KEY ? { ok: true } : { ok: false, error: "EXA_API_KEY is not set; optional." },
  };

  // Everything but web search is needed for the app to work at all.
  const ready = database.ok && services.clerk.ok && services.together.ok;
  return Response.json({ ready, services }, { status: ready ? 200 : 503 });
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
    return { ok: true, detail: `${found.length} tables present.` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "The database did not answer." };
  }
}
