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

import { Show, useUser } from "@clerk/nextjs";
import { useCallback, useEffect, useRef, useState } from "react";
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
export function ShareSwitch({
  gloss,
  title,
  slug,
  onShared,
}: {
  gloss: Gloss;
  /** The text's title: the public page names the text it came from, so it needs the real one. */
  title: string;
  slug: string | null;
  onShared: (slug: string | null) => void;
}) {
  const lang = useLang();
  const { user } = useUser();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isPublic = Boolean(slug);
  // The name the note is published under: the account's own, as Clerk knows it.
  const author =
    [user?.fullName, user?.firstName, user?.username].find((v) => v && v.trim())?.trim().slice(0, 60) ||
    "A Game9K reader";

  /**
   * What publishing sends: the note as it now reads, and — when it is already
   * public — the link it was published at, so an edit updates that page instead of
   * leaving it showing words the reader has since replaced.
   */
  const noteBody = useCallback(
    (at: string | null) => ({
      kind: "gloss" as const,
      sourceId: gloss.id,
      articleId: gloss.articleId,
      title,
      // A copied note stays a copy when it is published: the original is credited
      // here, once, and the page keeps saying whose words these were even if the
      // original is later taken down.
      ...(gloss.from ? { remixOf: gloss.from.slug, remixAuthor: gloss.from.author } : null),
      // No name: the server takes it from the account on a first publish, and keeps
      // the name already on the note when the note is only being kept in step.
      note: {
        quote: gloss.anchor?.quote,
        question: gloss.question,
        action: gloss.action,
        at: gloss.at,
        turns: gloss.turns.map((tt) => ({ role: tt.role, content: tt.content })).filter((tt) => tt.content),
      },
    }),
    [author, gloss, title]
  );

  // An open note that is already public keeps its page in step with its own words.
  //
  // Only when the words actually change, and only when this component is mounted by
  // an open note (it is drawn in a card's footer, and a card is a different component
  // once it is open). Otherwise the footer appearing — a first publish, a card opened
  // — would find the note unchanged and still send a write, and the send for the
  // *first* publish would overtake the one that creates the link.
  const lastSent = useRef<string | null>(null);
  useEffect(() => {
    if (!slug) return;
    // Only words keep a page in step. `remixOf`/`remixAuthor` describe where the
    // note came from, and they do not change by editing it: sending them here would
    // re-send a copy's attribution on every open of a published remix.
    const body = noteBody(slug);
    const stamp = JSON.stringify(body);
    if (lastSent.current === null) {
      lastSent.current = stamp;
      return;
    }
    if (lastSent.current === stamp) return;
    lastSent.current = stamp;
    void fetch("/api/shared", {
      method: "POST",
      headers: { "content-type": "application/json", [READER_HEADER]: readerId() },
      body: JSON.stringify(body),
    }).catch(() => {});
  }, [noteBody, slug]);

  const toggle = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/shared", {
        method: "POST",
        headers: { "content-type": "application/json", [READER_HEADER]: readerId() },
        body: JSON.stringify(isPublic ? { unpublish: slug } : noteBody(null)),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error ?? "failed");
      lastSent.current = null;
      onShared(isPublic ? null : String(body.slug));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [busy, isPublic, noteBody, onShared, slug]);

  // The publisher's own device can take its note down whether or not the session
  // still reads as signed in here: the note was published from this shelf, and the
  // server checks that against the reader id, not only the account.
  if (isPublic) {
    // It reads "Public" and pressing it makes the note private, so it says both:
    // the state in the label, the consequence on hover and to a screen reader.
    return (
      <button
        type="button"
        aria-pressed
        aria-label={`${t(lang, "sharedPublished")} — ${t(lang, "sharedUnpublish")}`}
        data-tip={t(lang, "sharedPublishedTip")}
        onClick={(e) => {
          e.stopPropagation();
          void toggle();
        }}
        disabled={busy}
        className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11.5px] text-rubric-text transition-colors hover:bg-sunk disabled:opacity-50"
      >
        <Globe size={13} />
        {busy ? t(lang, "sharedPublishBusy") : t(lang, "sharedPublished")}
        <span className="ml-0.5 text-[10.5px] text-ink-4">{`· ${t(lang, "sharedUnpublish")}`}</span>
        {error && (
          <span role="alert" className="ml-1 text-[11px]">
            {error}
          </span>
        )}
      </button>
    );
  }

  return (
    <Show when="signed-in">
      <button
        type="button"
        aria-pressed={false}
        aria-label={t(lang, "sharedPublish")}
        data-tip={t(lang, "sharedPublishTip")}
        onClick={(e) => {
          e.stopPropagation();
          void toggle();
        }}
        disabled={busy}
        className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11.5px] text-ink-3 transition-colors hover:bg-sunk hover:text-ink disabled:opacity-50"
      >
        <Lock size={12} />
        {busy ? t(lang, "sharedPublishBusy") : t(lang, "sharedPublish")}
      </button>
      {error && (
        <span role="alert" className="ml-1 text-[11px] text-rubric-text">
          {error}
        </span>
      )}
    </Show>
  );
}
