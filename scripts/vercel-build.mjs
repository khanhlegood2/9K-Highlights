// Vercel build: apply db/schema.sql, then build Next.
//
// The tables a signed-in reader syncs into live in Postgres, and nothing else
// creates them on a fresh deploy. schema.sql is idempotent, so running it on
// every build is safe. Without a database configured (a preview with no Neon
// branch, say) the migration is skipped and the app still builds: everything
// except account sync works signed out.
//
// A failed migration fails the build on purpose. Vercel then keeps the last
// good deployment serving instead of replacing it with one whose tables are
// missing.

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";

const url = process.env.DATABASE_URL;

if (!url) {
  console.log("[build] DATABASE_URL is not set: skipping the schema migration.");
} else {
  const statements = readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8")
    .replace(/--.*$/gm, "")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);

  const sql = neon(url);
  for (const statement of statements) await sql.query(statement);

  const tables = await sql.query(
    "select table_name from information_schema.tables where table_schema = 'public' order by 1"
  );
  console.log(`[build] Applied ${statements.length} statements. Tables: ${tables.map((t) => t.table_name).join(", ")}`);
}

// The scripture files are generated, not committed: 17 MB of text that anyone can
// rebuild from three pinned commits. Without them /bible and /read/<book>-<n> have
// nothing to show, so this runs before Next and a failure fails the build.
const scripture = spawnSync("node", ["scripts/build-scripture.mjs"], { stdio: "inherit" });
if (scripture.status !== 0) {
  console.error("[build] Scripture generation failed. The chapter pages would be empty, so the build stops here.");
  process.exit(scripture.status ?? 1);
}

// The cross-references are generated too: 331 KB built from one pinned commit,
// and they are read against the toc the scripture build just wrote (a citation
// to a chapter this Bible does not have is dropped there). So this runs after
// scripture and before Next. A failure leaves the reader without links between
// chapters, which is a smaller fault than a deploy with none — it does not stop
// the build, but it says so loudly.
const xref = spawnSync("node", ["scripts/build-xref.mjs"], { stdio: "inherit" });
if (xref.status !== 0) {
  console.error("[build] Cross-reference generation failed: chapters will open without links between them.");
}

const build = spawnSync("npm", ["run", "build"], { stdio: "inherit" });
process.exit(build.status ?? 1);
