"use client";

import { useState } from "react";
import Link from "next/link";
import {
  fmtWhen,
  SharedComments,
  SharedCredit,
  SharedNoteActions,
  SharedNoteBody,
  type SharedComment,
  type SharedNote,
} from "@/components/shared/SharedNote";
import { useLang } from "@/lib/store";
import { fill, t } from "@/lib/strings";

/**
 * The page's one client island.
 *
 * Everything above it — the note, its author, its date — is server-rendered, so a
 * stranger with JavaScript off still reads the note. Only what needs a session
 * (like, comment, take it down) runs here.
 */
export function Shell({
  note,
  comments,
  copies,
}: {
  note: SharedNote;
  comments: SharedComment[];
  /** Live notes that say they were copied from this one; drawn by the server. */
  copies: { slug: string; author: string; said: string }[];
}) {
  const lang = useLang();
  const [gone, setGone] = useState(false);
  const body = note.snapshot.question || note.snapshot.quote || note.title;

  return (
    <>
      <h1 className="mt-4 font-display text-[clamp(1.6rem,4.4vw,2.3rem)] leading-[1.1] text-ink">{body}</h1>
      <p className="mt-2 text-[13.5px] text-ink-3">
        {fill(t(lang, "sharedBy"), { name: note.author })}
        {" · "}
        {fmtWhen(note.createdAt, lang)}
      </p>
      <SharedCredit remix={note.remix} copies={copies} />

      <div className="mt-6">
        {gone ? (
          <p className="text-[14px] text-ink-3">{t(lang, "sharedGone")}</p>
        ) : (
          <>
            <SharedNoteBody note={note} />
            <div className="mt-5">
              <SharedNoteActions note={note} onGone={() => setGone(true)} />
            </div>
            <SharedComments slug={note.slug} initialCount={comments.length} />
          </>
        )}
      </div>

      <p className="mt-10 border-t border-rule pt-4 text-[13px] text-ink-3">
        <Link href={`/read/${note.articleId}`} className="underline decoration-rule-strong underline-offset-2 transition-colors hover:text-ink">
          {t(lang, "sharedOpenNote")}
        </Link>
        {" — "}
        {note.title}
      </p>
      <p className="mt-1.5 text-[12.5px] text-ink-4">{t(lang, "sharedReadOnly")}</p>
    </>
  );
}
