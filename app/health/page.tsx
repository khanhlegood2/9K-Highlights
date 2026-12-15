import type { Metadata } from "next";
import { db, schemaGaps } from "@/lib/db";
import { hasHouseKey, houseKey, probeModels, PROVIDERS } from "@/lib/ai";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Health", robots: { index: false, follow: false } };

/** The tables db/schema.sql creates. Reported so a half-migrated database is obvious. */
const TABLES = ["articles", "highlights", "glosses", "briefs", "progress", "free_usage", "covers", "agent_tokens"] as const;

type Check = { ok: boolean; detail?: string };

/**
 * The deploy's health as a plain page, for checking it from a browser or a phone.
 * `/api/health` serves the same report as JSON, for scripts and monitors.
 * No secret is ever shown, only whether it is set.
 */
export default async function Health({ searchParams }: { searchParams: Promise<{ probe?: string }> }) {
  const { probe } = await searchParams;
  const [probed, database] = await Promise.all([
    probe === "1" && hasHouseKey() ? probeModels() : Promise.resolve(null),
    checkDatabase(),
  ]);
  const checks: [string, Check][] = [
    ["database", database],
    ["clerk", clerkCheck()],
    ["answers", hasHouseKey() ? { ok: true, detail: `Free answers on ${PROVIDERS[houseKey()!.provider].label}.` } : { ok: false, detail: "Set OPENROUTER_API_KEY (free) or TOGETHER_API_KEY." }],
    ["together", env("TOGETHER_API_KEY") ? { ok: true, detail: "Covers, read-aloud and careful PDFs available." } : { ok: false, detail: "Not set: covers and read-aloud are off. Answers are unaffected." }],
    ["search", env("EXA_API_KEY") ? { ok: true } : { ok: false, detail: "Optional." }],
  ];
  // Everything but web search is needed for the app to work for a visitor with no key of their own.
  // database, clerk, answers: everything a visitor needs. Together only adds covers and read-aloud.
  const ready = checks.slice(0, 3).every(([, c]) => c.ok);

  return (
    <main id="main-content" tabIndex={-1} style={{ font: "15px/1.6 ui-monospace, monospace", maxWidth: "52rem", margin: "3rem auto", padding: "0 1rem" }}>
      <h1 style={{ fontSize: "1.2rem" }}>Game9K health</h1>
      <p style={{ fontSize: "1.1rem", color: ready ? "#1a7f37" : "#cf222e" }}>{ready ? "✓ ready" : "✗ not ready"}</p>
      <table cellPadding={6} style={{ borderCollapse: "collapse", width: "100%" }}>
        <tbody>
          {checks.map(([name, c]) => (
            <tr key={name}>
              <td>{name}</td>
              <td style={{ color: c.ok ? "#1a7f37" : "#cf222e", fontWeight: 600 }}>{c.ok ? "✓" : "✗"}</td>
              <td>{c.detail ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2 style={{ fontSize: "1rem", marginTop: "2rem" }}>Models</h2>
      {probed ? (
        <>
          <p style={{ color: "#666", fontSize: ".85rem" }}>
            One-token requests, spent on the shared key. Provider: {probed.provider ?? "none"}.
          </p>
          <table cellPadding={6} style={{ borderCollapse: "collapse", width: "100%" }}>
            <tbody>
              {[...probed.configured, ...probed.catalogFree].map((m) => (
                <tr key={m.id}>
                  <td>{m.id}</td>
                  <td style={{ color: m.ok ? "#1a7f37" : "#cf222e", fontWeight: 600 }}>{m.ok ? "✓" : "✗"}</td>
                  <td style={{ color: "#666", fontSize: ".8rem" }}>{m.error ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <p style={{ fontSize: ".9rem" }}>
          <a href="/health?probe=1">Test the models</a> — spends a few one-token requests, and names a
          working free model if one on the list has been retired.
        </p>
      )}
      <p style={{ color: "#666", fontSize: ".85rem" }}>
        No secret is shown, only whether it is set. <a href="/api/health">JSON</a>
      </p>
    </main>
  );
}

function env(key: string): boolean {
  return Boolean(process.env[key]?.trim());
}

/**
 * Clerk is set, and it is the right kind of set.
 *
 * A development instance's `pk_test_` key in a production deployment is worse
 * than an unset one: the app renders, then every session token it issues is
 * refused by the server, the recovery token cannot be minted, and the browser
 * console fills with failed `/tokens` calls. Reported as not ready so it cannot
 * stay invisible.
 */
function clerkCheck(): Check {
  const pk = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim() ?? "";
  const sk = process.env.CLERK_SECRET_KEY?.trim() ?? "";
  if (!pk || !sk) return { ok: false, detail: "Set NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY." };
  if (pk.startsWith("pk_test_") || sk.startsWith("sk_test_")) {
    return {
      ok: false,
      detail:
        "This is a development instance (pk_test_/sk_test_). Its sessions cannot be verified on a production URL: sign-in, sign-up and recovery will fail. Use the live keys from the same Clerk instance.",
    };
  }
  return { ok: true };
}

async function checkDatabase(): Promise<Check> {
  if (!process.env.DATABASE_URL) return { ok: false, detail: "DATABASE_URL is not set." };
  try {
    const rows = await db().query(
      "select table_name from information_schema.tables where table_schema = 'public' and table_name = any($1::text[])",
      [TABLES]
    );
    const found = rows.map((r) => String(r.table_name));
    const missing = TABLES.filter((t) => !found.includes(t));
    if (missing.length) return { ok: false, detail: `Connected, but missing tables: ${missing.join(", ")}.` };
    // A table that exists is not a table that can be written to; see lib/db.ts.
    const short = Object.entries(await schemaGaps());
    if (short.length) {
      return { ok: false, detail: `Missing columns: ${short.map(([t, cols]) => `${t}(${cols.join(", ")})`).join("; ")}. Run the build or \`npm run db:migrate\`.` };
    }
    return { ok: true, detail: `Connected. ${found.length} tables, every synced column present.` };
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : "The database did not answer." };
  }
}
