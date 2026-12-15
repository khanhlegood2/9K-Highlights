"use client";

import { FileQuestion, RefreshCw } from "lucide-react";
import { IntentLink } from "@/components/ui/IntentLink";
import { TopBar } from "@/components/ui/TopBar";
import { useLang } from "@/lib/store";
import { t } from "@/lib/strings";

/** Loading, absence and a failed lookup are different states. Navigation and
 * settings remain available; errors never echo raw account/server responses. */
export function ReaderRecovery({ status, retry }: { status: "loading" | "missing" | "auth" | "error"; retry: () => void }) {
  const lang = useLang();
  const loading = status === "loading";
  const title = loading ? "readerLoading" : status === "missing" ? "readerMissing" : status === "auth" ? "readerAccess" : "readerLoadError";
  const detail = loading ? "readerLoadingDetail" : status === "missing" ? "readerMissingDetail" : status === "auth" ? "readerAccessDetail" : "readerLoadErrorDetail";
  return (
    <>
      <TopBar />
      <main id="main-content" tabIndex={-1} aria-busy={loading} aria-labelledby="reader-recovery-title" className="relative z-[1] mx-auto flex min-h-[calc(100dvh-var(--topbar-h))] max-w-[40rem] flex-col justify-center px-5 pb-12 pt-6">
        <div className="rounded-[20px] border border-rule bg-raised p-5 sm:p-8">
          <FileQuestion size={28} className="text-ink-3" aria-hidden />
          <h1 id="reader-recovery-title" className="mt-4 font-display text-[clamp(1.65rem,5vw,2.25rem)] leading-tight text-ink">{t(lang, title)}</h1>
          <p role={status === "error" ? "alert" : loading ? "status" : undefined} className="mt-3 text-[15px] leading-relaxed text-ink-2">{t(lang, detail)}</p>
          {loading ? (
            <div className="mt-6 space-y-3" aria-hidden>
              {[100, 92, 72].map(width => <div key={width} className="shimmer h-3 rounded-full" style={{ width: `${width}%` }} />)}
            </div>
          ) : (
            <button type="button" onClick={retry} className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-ink px-5 py-2.5 text-[14px] font-medium text-bg">
              <RefreshCw size={15} aria-hidden />{t(lang, "tryAgain")}
            </button>
          )}
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[14px] text-ink-2">
            <IntentLink href="/library" className="inline-flex min-h-11 items-center underline decoration-rule-strong underline-offset-4">{t(lang, "readerBackLibrary")}</IntentLink>
            <IntentLink href="/bible" className="inline-flex min-h-11 items-center underline decoration-rule-strong underline-offset-4">{t(lang, "headerScripture")}</IntentLink>
          </div>
        </div>
      </main>
    </>
  );
}
