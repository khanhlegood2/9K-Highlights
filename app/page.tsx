import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { headers } from "next/headers";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Landing } from "@/components/landing/Landing";
import type { ScriptureToc } from "@/lib/scripture";

export const metadata: Metadata = { title: "Game9K", alternates: { canonical: "/" } };

/**
 * The verse the landing shows before anyone has opened a chapter: read from the
 * generated corpus at build time, so it arrives with the page rather than after it.
 * A copy built without `npm run scripture` simply has no band.
 */
async function scripture() {
  const at = (...p: string[]) => join(process.cwd(), "public/scripture", ...p);
  try {
    const [toc, chapter] = (await Promise.all([
      readFile(at("toc.json"), "utf8"),
      readFile(at("JOH", "3.json"), "utf8"),
    ])) as [string, string];
    const text = JSON.parse(chapter) as Partial<Record<"vi1926" | "viovcb" | "enweb", string[]>>;
    if (!text.vi1926?.[15] || !text.enweb?.[15]) return { toc: JSON.parse(toc) as ScriptureToc, text: null };
    return { toc: JSON.parse(toc) as ScriptureToc, text: { vi1926: text.vi1926[15], viovcb: text.viovcb?.[15] ?? text.vi1926[15], enweb: text.enweb[15] } };
  } catch {
    return { toc: null, text: null };
  }
}

export default async function Home() {
  const [{ userId }, word, asked] = await Promise.all([auth().catch(() => ({ userId: null })), scripture(), headers()]);
  // This app is read in Vietnamese first, so the verse and its label arrive in the
  // language the browser asked for rather than in English and then swapping.
  const defaultLang: "vi" | "en" = (asked.get("accept-language") ?? "").trim().toLowerCase().startsWith("vi") ? "vi" : "en";
  return <Landing signedIn={Boolean(userId)} toc={word.toc} verse={word.text} defaultLang={defaultLang} />;
}
