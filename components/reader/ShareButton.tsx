"use client";

/**
 * The Public / Private switch on one note.
 *
 * Public means what it says: anyone with the link reads the note, with the
 * reader's name and the date on it, signed in or not. Private means only the
 * reader's own devices — the state every note is in until this is pressed.
 *
 * Only the reader's own shelf is read to answer "is this note already public?".
 * The switch needs an account to turn on: publishing is a public statement with a
 * name attached, and an anonymous shelf has no name to attach.
 */

import { Show } from "@clerk/nextjs";
import { useCallback, useEffect, useState } from "react";
import { Globe, Lock } from "lucide-react";
import { t } from "@/lib/strings";
import { useLang, type Gloss } from "@/lib/store";

const READER_HEADER = "x-gloss-reader";

function readerId(): string {
  try {
    return localStorage.getItem("gloss:reader") ?? "";
  } catch {
    return "";
  }
}

type Shared = { slug: string; kind: "gloss" | "highlight"; sourceId: string; articleId: string };

export function useShared(articleId: string) {
  const [shared, setShared] = useState<Shared[] | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/shared", { headers: { [READER_HEADER]: readerId() } });
      if (!res.ok) return setShared([]);
      const body = await res.json();
      setShared(Array.isArray(body.notes) ? body.notes : []);
    } catch {
      setShared([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, articleId]);

  return { shared, reload: load };
}

/**
 * The switch for one gloss. Renders nothing when the reader is signed out — the
 * note is simply private, which needs no explanation in the margin. The reader
 * meets the sign-in nudge where sharing would be, in the note's footer.
 */
export function ShareSwitch({ gloss, slug, onShared }: { gloss: Gloss; slug: string | null; onShared: (slug: string | null) => void }) {
  const lang = useLang();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isPublic = Boolean(slug);

  const toggle = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/shared", {
        method: "POST",
        headers: { "content-type": "application/json", [READER_HEADER]: readerId() },
        body: JSON.stringify(
          isPublic
            ? { unpublish: slug }
            : {
                kind: "gloss",
                sourceId: gloss.id,
                articleId: gloss.articleId,
                // The text's title is not on the gloss; the reader's own question
                // stands in for it until the reader names the note, and the page
                // links back to the text either way.
                title: gloss.anchor?.quote?.slice(0, 90) || gloss.question?.slice(0, 90) || "A note",
                author: authorName(),
                note: {
                  quote: gloss.anchor?.quote,
                  question: gloss.question,
                  action: gloss.action,
                  at: gloss.at,
                  turns: gloss.turns.map((tt) => ({ role: tt.role, content: tt.content })).filter((tt) => tt.content),
                },
              }
        ),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error ?? "failed");
      onShared(isPublic ? null : String(body.slug));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [busy, gloss, isPublic, onShared, slug]);

  return (
    <Show when="signed-in">
      <button
        type="button"
        aria-pressed={isPublic}
        aria-label={isPublic ? t(lang, "sharedPublished") : t(lang, "sharedPublish")}
        data-tip={isPublic ? t(lang, "sharedPublishedTip") : t(lang, "sharedPublishTip")}
        onClick={(e) => {
          e.stopPropagation();
          void toggle();
        }}
        disabled={busy}
        className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11.5px] transition-colors disabled:opacity-50 ${
          isPublic ? "text-rubric-text hover:bg-sunk" : "text-ink-3 hover:bg-sunk hover:text-ink"
        }`}
      >
        {isPublic ? <Globe size={13} /> : <Lock size={12} />}
        {busy ? t(lang, "sharedPublishBusy") : isPublic ? t(lang, "sharedPublished") : t(lang, "sharedPublish")}
      </button>
      {error && (
        <span role="alert" className="ml-1 text-[11px] text-rubric-text">
          {error}
        </span>
      )}
    </Show>
  );
}

/** The name to credit. Clerk puts it on the session; the header data attribute is set by Clerk's UserButton. */
function authorName(): string {
  return document?.querySelector?.("[data-clerk-user-name]")?.textContent?.trim() || "A Game9K reader";
}
