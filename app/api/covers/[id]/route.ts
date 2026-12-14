import { noDb, loadCover } from "@/lib/db";
import { claimedReader } from "@/lib/reader";

export const runtime = "nodejs";

/** A cover painted on another device, from the reader's account. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const off = noDb();
  if (off) return off;
  const reader = await claimedReader(_req);
  if (!reader) return Response.json({ error: "No reader identified." }, { status: 401 });
  const jpeg = await loadCover(reader, (await params).id);
  if (!jpeg) return Response.json({ error: "Not found." }, { status: 404 });
  return new Response(new Blob([jpeg as Uint8Array<ArrayBuffer>]), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=31536000, immutable" } });
}
