"use client";

import type { ReactNode } from "react";
import { useLang } from "@/lib/store";

/**
 * The landing's top: what Game9K does, in one line, and the place to start.
 * "any line" is marked the way a reader marks: the wash, then the pen under it.
 */
export function Hero({ children }: { children: ReactNode }) {
  const vi = useLang() === "vi";
  return (
    <section className="mx-auto flex w-full max-w-[980px] flex-col items-center px-6 text-center sm:px-10">
      <h1 className="hero-title font-display text-ink">
        <span className="block">
          {vi ? "Tô sáng " : "Highlight "}
          <span className="hero-mark">{vi ? "mọi dòng" : "any line"}</span>
          {vi ? "." : "."}
        </span>
        <span className="block">{vi ? "Hỏi chúng tôi bất cứ điều gì." : "Ask us anything."}</span>
      </h1>
      {children}
    </section>
  );
}
