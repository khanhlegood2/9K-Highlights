import { noDb, articleDoc } from "@/lib/db";
import { claimedReader } from "@/lib/reader";

export const runtime = "nodejs";

/** One imported text from the reader's account, for a device that has the shelf entry but not the text. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const off = noDb();
  if (off) return off;
  const reader = await claimedReader(_req);
  if (!reader) return Response.json({ error: "No reader identified." }, { status: 401 });
  const doc = await articleDoc(reader, (await params).id);
  if (!doc) return Response.json({ error: "Not found." }, { status: 404 });
  return Response.json({ doc });
}
