import type { Article } from "./article";

export type AccountTextResult =
  | { status: "ready"; article: Article }
  | { status: "missing" | "auth" | "error" | "cancelled" };

const record = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const optionalStrings = (value: Record<string, unknown>, keys: string[]) => keys.every(key => value[key] === undefined || typeof value[key] === "string");
const TYPES = new Set(["p", "h2", "h3", "quote", "li", "pre", "note", "figure", "table"]);

/** Check the shape consumed by the renderer before displaying/persisting an
 * account response. Wrong IDs must never replace the requested local text. */
export function isArticleFor(value: unknown, id: string): value is Article {
  if (!record(value) || value.id !== id || typeof value.title !== "string" || !Array.isArray(value.blocks)) return false;
  if (!optionalStrings(value, ["author", "published", "dek", "source", "sourceUrl", "image"])) return false;
  if (value.origin !== undefined && !["sample", "url", "paste", "file"].includes(value.origin as string)) return false;
  if (value.upgrade !== undefined && (!Array.isArray(value.upgrade) || !value.upgrade.every(n => Number.isInteger(n) && n > 0))) return false;
  if (value.addedAt !== undefined && (typeof value.addedAt !== "number" || !Number.isFinite(value.addedAt))) return false;
  const ids = new Set<string>();
  return value.blocks.every(block => {
    if (!record(block) || typeof block.id !== "string" || !block.id || ids.has(block.id) || !TYPES.has(block.type as string) || !Array.isArray(block.runs)) return false;
    ids.add(block.id);
    if (!optionalStrings(block, ["src", "alt", "video"])) return false;
    if (block.head !== undefined && typeof block.head !== "boolean") return false;
    if (block.page !== undefined && (!Number.isInteger(block.page) || (block.page as number) < 1)) return false;
    if (block.rows !== undefined && (!Array.isArray(block.rows) || !block.rows.every(row => Array.isArray(row) && row.every(cell => typeof cell === "string")))) return false;
    return block.runs.every(run => record(run) && typeof run.text === "string" && optionalStrings(run, ["href"]) && ["em", "strong", "code"].every(key => run[key] === undefined || typeof run[key] === "boolean"));
  });
}

/** Expected outcomes, not raw provider/HTML messages or a false "not found". */
export async function readArticleResponse(response: Response, id: string): Promise<AccountTextResult> {
  if (response.status === 401 || response.status === 403) return { status: "auth" };
  if (response.status === 404) return { status: "missing" };
  if (!response.ok) return { status: "error" };
  try {
    const body: unknown = await response.json();
    return record(body) && isArticleFor(body.doc, id) ? { status: "ready", article: body.doc } : { status: "error" };
  } catch { return { status: "error" }; }
}
