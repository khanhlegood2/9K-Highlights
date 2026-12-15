import type { Metadata } from "next";
import { Suspense } from "react";
import { readChapterText, readScriptureToc } from "@/lib/scripture-server";
import { ScriptureBand } from "@/components/landing/ScriptureBand";
import { Landing } from "@/components/landing/Landing";

export const metadata: Metadata = { title: "Game9K", alternates: { canonical: "/" } };

/** The input and headline never wait for auth, request headers, or the corpus.
 * The verse streams independently. Account state already comes from useAuth(). */
async function HomeScripture() {
  const [toc, text] = await Promise.all([readScriptureToc(), readChapterText("JOH", 3)]);
  if (!toc || !text?.vi1926?.[15] || !text.enweb?.[15]) return null;
  return <ScriptureBand toc={toc} text={{ vi1926: text.vi1926[15], viovcb: text.viovcb?.[15] ?? text.vi1926[15], enweb: text.enweb[15] }} />;
}

export default function Home() {
  return <Landing scripture={<Suspense fallback={<div className="scripture-pending" aria-busy="true" aria-label="Loading scripture" />}><HomeScripture /></Suspense>} />;
}
