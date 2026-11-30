"use client";

/**
 * "Highlight this line" on a shared note.
 *
 * The note quoted a passage; pressing this marks the same passage on *this*
 * reader's shelf, at the place the words actually are, and takes them to it. The
 * mark is theirs from then on — it reviews, it exports, it can be published like any
 * other highlight.
 *
 * Two things it refuses to do, both on purpose:
 *
 * - It will not mark a guess. The quote is found in the shelf's copy of the text
 *   (`lib/locate.ts`); if it is not there, or is there in several places with
 *   nothing to choose between them, nothing is marked and the reader is told so.
 *   A highlight on the wrong sentence is worse than no highlight.
 * - It will not work without an account. A highlight lives on a shelf, and a shelf
 *   that is not signed in is a shelf on one device that the reader will lose. The
 *   reader is sent to sign in first, and comes back to this note with the line still
 *   waiting — `?highlight=` and the text's id survive the round trip.
 */

import { useUser, SignInButton } from "@clerk/nextjs";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Highlighter } from "lucide-react";
import { locate } from "@/lib/locate";
import { loadDoc, useStore } from "@/lib/store";
import { t } from "@/lib/strings";
import { useLang } from "@/lib/store";

/** Where the sign-in round trip brings the reader back to, with the line still chosen. */
export function backTo(slug: string): string {
  return `/p/${slug}?highlight=1`;
}

export function HighlightThis({ note }: { note: { slug: string; articleId: string; snapshot: { quote?: string } } }) {
  const lang = useLang();
  const router = useRouter();
  const { isSignedIn } = useUser();
  const [state, setState] = useState<"idle" | "busy" | "missing" | "gone">("idle");

  const go = useCallback(async () => {
    if (!isSignedIn || state === "busy") return;
    const quoted = note.snapshot.quote?.trim();
    if (!quoted) return setState("missing");

    setState("busy");
    // The text as this reader has it. A note can be shared about a text they have
    // not opened yet, and nothing here guesses at those words.
    const article = await loadDoc(note.articleId).catch(() => null);
    if (!article) {
      setState("gone");
      return;
    }
    const at = locate(article, quoted);
    if (!at) {
      setState("missing");
      return;
    }
    const made = useStore.getState().addHighlightFrom({
      articleId: note.articleId,
      blockId: at.blockId,
      quote: at.quote,
      start: at.start,
      end: at.end,
    });
    // Straight to the line: the text, with the mark the reader just made open.
    router.push(`/read/${note.articleId}?hl=${made.id}`);
  }, [isSignedIn, note.articleId, note.slug, note.snapshot.quote, router, state]);

  // Signing in from this page comes back to it with `?highlight=1`: the reader has
  // just proved who they are to mark a line they already chose, so the mark is made
  // without asking them to press the same button again.
  useEffect(() => {
    if (!isSignedIn) return;
    const params = new URLSearchParams(window.location.search);
    if (!params.has("highlight")) return;
    params.delete("highlight");
    window.history.replaceState(null, "", `${window.location.pathname}${params.size ? `?${params}` : ""}`);
    void go();
  }, [go, isSignedIn]);

  // No quote means nothing to mark: a note asked about the whole text, or a
  // highlight with the line stripped. The button would be a lie.
  if (!note.snapshot.quote?.trim()) return null;

  const label =
    state === "busy"
      ? t(lang, "sharedHighlightBusy")
      : state === "missing"
        ? t(lang, "sharedHighlightMissing")
        : state === "gone"
          ? t(lang, "sharedHighlightNoText")
          : t(lang, "sharedHighlight");

  const button = "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] transition-colors";

  if (!isSignedIn) {
    return (
      <SignInButton mode="modal" forceRedirectUrl={backTo(note.slug)}>
        <button type="button" data-tip={t(lang, "sharedHighlightNeedsAccount")} className={`${button} border-rule text-ink-2 hover:border-rule-strong hover:text-ink`}>
          <Highlighter size={14} strokeWidth={2} aria-hidden />
          {t(lang, "sharedHighlight")}
        </button>
      </SignInButton>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => void go()}
        disabled={state === "busy"}
        className={`${button} ${
          state === "idle"
            ? "border-rule text-ink-2 hover:border-rule-strong hover:text-ink"
            : "border-[var(--rubric-line)] text-rubric-text"
        } disabled:opacity-60`}
      >
        <Highlighter size={14} strokeWidth={2} aria-hidden />
        {label}
      </button>
      {(state === "missing" || state === "gone") && (
        <button
          type="button"
          onClick={() => router.push(`/read/${note.articleId}`)}
          className="text-[12px] text-ink-3 underline decoration-rule-strong underline-offset-2 transition-colors hover:text-ink"
        >
          {t(lang, "sharedOpenNote")}
        </button>
      )}
    </span>
  );
}
