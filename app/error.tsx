"use client";

import Link from "next/link";
import { Game9KMark } from "@/components/brand/Game9K";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="main-content" tabIndex={-1} className="relative z-[1] grid min-h-dvh place-items-center px-6 text-center">
      <div className="rise">
        <Game9KMark className="mx-auto size-10 text-ink-4" />
        <h1 className="mt-6 font-display text-[clamp(2rem,5vw,3rem)] font-semibold leading-tight tracking-[-0.03em] text-ink">The page slipped.</h1>
        <p role="alert" className="mt-3 text-[15px] text-ink-3">Your notes are safe in this browser. Try again, or start from the library.</p>
        <div className="mt-8 flex justify-center gap-2">
          <button type="button" onClick={reset} className="inline-flex h-11 items-center rounded-full bg-ink px-6 text-[14px] font-medium text-bg transition-transform active:scale-[0.97]">
            Try again
          </button>
          <Link href="/library" className="inline-flex h-11 items-center rounded-full border border-rule px-6 text-[14px] font-medium text-ink-2 hover:border-rule-strong hover:text-ink">
            Library
          </Link>
        </div>
      </div>
    </main>
  );
}
