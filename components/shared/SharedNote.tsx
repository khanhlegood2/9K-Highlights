"use client";

/**
 * A published note, read by anyone — the public page and the reader's panel draw
 * the same thing, so a note looks the same on a link as it does in the margin.
 *
 * Nothing here reads the local shelf: a publication is a copy, and its words come
 * from the server. The only local knowledge is whether this browser has liked it.
 */

import { Show, SignInButton } from "@clerk/nextjs";
import { useCallback, useEffect, useState } from "react";
import { Heart, MessageSquare, Trash2 } from "lucide-react";
import { Answer, unmark } from "@/components/reader/Answer";
import { fill, t } from "@/lib/strings";
import { useLang } from "@/lib/store";

/** The shape the server sends; see Publication in lib/db.ts. */
export type SharedNote = {
  slug: string;
  kind: "gloss" | "highlight";
  articleId: string;
  title: string;
  author: string;
  snapshot: {
    quote?: string;
    question?: string;
    action?: string;
    at?: string;
    color?: string;
    text?: string;
    turns?: { role: string; content: string }[];
  };
  createdAt: string;
  mine: boolean;
  likes: number;
  liked: boolean;
  comments: number;
};

export type SharedComment = { id: string; author: string; body: string; createdAt: string; mine: boolean };

const READER_HEADER = "x-gloss-reader";

/** The device's shelf name, which is what a like is filed under. Absent, the like is not offered. */
function readerId(): string {
  try {
    return localStorage.getItem("gloss:reader") ?? "";
  } catch {
    return "";
  }
}

export function fmtWhen(iso: string, lang: "en" | "vi"): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  // A public note is read by strangers in both languages, so the date is
  // spelled the way each language spells it rather than as a fixed format.
  return d.toLocaleDateString(lang === "vi" ? "vi-VN" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function SharedNoteBody({ note }: { note: SharedNote }) {
  const lang = useLang();
  const turns = note.snapshot.turns ?? [];
  const first = turns[0];
  return (
    <article className="text-ink">
      {note.snapshot.quote && (
        <p className="mb-3 border-l-2 border-[var(--rubric-line)] pl-3 font-serif text-[16px] leading-[1.5] text-ink-2">
          {unmark(note.snapshot.quote)}
        </p>
      )}
      {note.snapshot.question && <p className="mb-2 text-[15px] font-medium leading-snug text-ink">{note.snapshot.question}</p>}
      {note.snapshot.text && (
        <p className="mb-2 whitespace-pre-wrap font-serif text-[16.5px] leading-[1.55] text-ink">{unmark(note.snapshot.text)}</p>
      )}
      {first && (
        <div className="text-[16px] leading-[1.6]">
          <Answer text={first.content} streaming={false} />
        </div>
      )}
      {turns.slice(1).map((turn, i) =>
        turn.role === "user" ? (
          <p key={i} className="mt-3.5 border-t border-rule pt-3 text-[13.5px] font-medium leading-snug text-ink">
            {turn.content}
          </p>
        ) : (
          <div key={i} className="mt-1.5 text-[16px] leading-[1.6]">
            <Answer text={turn.content} streaming={false} />
          </div>
        )
      )}
      {!first && !note.snapshot.text && (
        <p className="text-[14px] text-ink-3">{t(lang, "sharedEmpty")}</p>
      )}
    </article>
  );
}

/** Like, comment count, and — for the owner — taking it down. */
export function SharedNoteActions({ note, onGone }: { note: SharedNote; onGone?: () => void }) {
  const lang = useLang();
  const [likes, setLikes] = useState(note.likes);
  const [liked, setLiked] = useState(note.liked);
  const [busy, setBusy] = useState(false);
  const [gone, setGone] = useState(false);

  const like = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    // Optimistic: a like is one tap and the count should move under the finger.
    setLiked((v) => !v);
    setLikes((n) => n + (liked ? -1 : 1));
    try {
      const res = await fetch(`/api/publications/${note.slug}`, {
        method: "POST",
        headers: { "content-type": "application/json", [READER_HEADER]: readerId() },
        body: JSON.stringify({ op: "like" }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error ?? "failed");
      setLiked(Boolean(body.liked));
      setLikes(Number(body.likes ?? 0));
    } catch {
      setLiked(liked);
      setLikes(note.likes);
    } finally {
      setBusy(false);
    }
  }, [busy, liked, note.likes, note.slug]);

  const unpublish = useCallback(async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/shared", {
        method: "POST",
        headers: { "content-type": "application/json", [READER_HEADER]: readerId() },
        body: JSON.stringify({ unpublish: note.slug }),
      });
      if (res.ok) {
        setGone(true);
        onGone?.();
      }
    } finally {
      setBusy(false);
    }
  }, [note.slug, onGone]);

  if (gone) return <p className="text-[13px] text-ink-3">{t(lang, "sharedGone")}</p>;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Show when="signed-in">
        <button
          type="button"
          onClick={like}
          aria-pressed={liked}
          aria-label={t(lang, liked ? "sharedUnlike" : "sharedLike")}
          className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] transition-colors ${
            liked ? "border-[var(--rubric-line)] text-rubric-text" : "border-rule text-ink-2 hover:border-rule-strong hover:text-ink"
          }`}
        >
          <Heart size={14} strokeWidth={2} fill={liked ? "currentColor" : "none"} aria-hidden />
          {likes > 0 ? likes : t(lang, "sharedLike")}
        </button>
      </Show>
      <Show when="signed-out">
        <SignInButton mode="modal">
          <button type="button" className="inline-flex h-8 items-center gap-1.5 rounded-full border border-rule px-3 text-[12.5px] text-ink-2 transition-colors hover:border-rule-strong hover:text-ink">
            <Heart size={14} strokeWidth={2} aria-hidden />
            {likes > 0 ? likes : t(lang, "sharedLike")}
          </button>
        </SignInButton>
      </Show>
      {note.comments > 0 && (
        <span className="inline-flex h-8 items-center gap-1.5 px-2 text-[12.5px] text-ink-3">
          <MessageSquare size={14} strokeWidth={2} aria-hidden />
          {note.comments}
        </span>
      )}
      {note.mine && (
        <button
          type="button"
          onClick={unpublish}
          disabled={busy}
          className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] text-ink-3 transition-colors hover:text-rubric-text disabled:opacity-50"
        >
          <Trash2 size={13} strokeWidth={2} aria-hidden />
          {t(lang, "sharedUnpublish")}
        </button>
      )}
    </div>
  );
}

/**
 * The comments under a note: read by anyone, written by a signed-in reader.
 *
 * Loaded on demand — most readers read a note and leave, and a public page should
 * not pay for a query nobody looked at.
 */
export function SharedComments({ slug, initialCount }: { slug: string; initialCount: number }) {
  const lang = useLang();
  const [open, setOpen] = useState(false);
  const [comments, setComments] = useState<SharedComment[] | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/publications/${slug}`, { headers: { [READER_HEADER]: readerId() } });
      const body = await res.json();
      setComments(Array.isArray(body.comments) ? body.comments : []);
    } catch {
      setComments([]);
    }
  }, [slug]);

  useEffect(() => {
    if (open && comments === null) void load();
  }, [open, comments, load]);

  const send = useCallback(async () => {
    const text = draft.trim();
    if (!text || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/publications/${slug}`, {
        method: "POST",
        headers: { "content-type": "application/json", [READER_HEADER]: readerId() },
        body: JSON.stringify({ op: "comment", body: text }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error ?? "failed");
      setComments((c) => [...(c ?? []), body.comment]);
      setDraft("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [busy, draft, slug]);

  return (
    <section className="mt-4 border-t border-rule pt-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-2 transition-colors hover:text-ink"
      >
        <MessageSquare size={14} strokeWidth={2} aria-hidden />
        {open ? t(lang, "sharedHideComments") : fill(t(lang, "sharedComments"), { n: comments?.length ?? initialCount })}
      </button>

      {open && (
        <div className="mt-2.5">
          {comments === null ? (
            <p className="text-[13px] text-ink-3">{t(lang, "sharedLoading")}</p>
          ) : comments.length === 0 ? (
            <p className="text-[13px] text-ink-3">{t(lang, "sharedNoComments")}</p>
          ) : (
            <ul className="space-y-2.5">
              {comments.map((c) => (
                <li key={c.id} className="text-[14px] leading-[1.5]">
                  <p className="text-[12px] text-ink-3">
                    <span className="font-medium text-ink-2">{c.author}</span>
                    {" · "}
                    {fmtWhen(c.createdAt, lang)}
                  </p>
                  <p className="mt-0.5 whitespace-pre-wrap text-ink">{c.body}</p>
                </li>
              ))}
            </ul>
          )}

          <Show when="signed-in">
            <div className="mt-3 flex items-start gap-2">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={t(lang, "sharedCommentPlaceholder")}
                rows={2}
                maxLength={2000}
                className="min-w-0 flex-1 resize-none rounded-[10px] border border-rule bg-bg px-2.5 py-1.5 font-sans text-[14px] leading-[1.5] text-ink outline-none placeholder:text-ink-4 focus-visible:border-rule-strong"
              />
              <button
                type="button"
                onClick={send}
                disabled={busy || !draft.trim()}
                className="h-8 shrink-0 rounded-full bg-ink px-3.5 text-[12.5px] font-medium text-bg transition-transform active:scale-[0.97] disabled:opacity-40"
              >
                {t(lang, "sharedSend")}
              </button>
            </div>
            {error && <p className="mt-1.5 text-[12.5px] text-rubric-text">{error}</p>}
          </Show>
          <Show when="signed-out">
            <p className="mt-2.5 text-[13px] text-ink-3">
              <SignInButton mode="modal">
                <button type="button" className="underline decoration-rule-strong underline-offset-2 transition-colors hover:text-ink">
                  {t(lang, "sharedSignInToComment")}
                </button>
              </SignInButton>
            </p>
          </Show>
        </div>
      )}
    </section>
  );
}
