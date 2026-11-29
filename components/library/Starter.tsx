"use client";

import { ArrowRight, Link2, Loader2, Library as LibraryIcon, Plus } from "lucide-react";
import { CLASSICS, classicCover } from "@/lib/classics";
import { useClassics } from "./classics-progress";
import type { AddTab } from "./AddPanel";
import { MarkStack } from "./AgentMarks";

/** Where the big cards give way to a quiet row: about a shelf's width of texts. */
const QUIET_AT = 6;

/**
 * Three ways to fill the shelf: a dozen classics in one click, links of your own,
 * or an agent that shelves for you.
 *
 * It used to disappear once six texts were on the shelf, which meant a reader who
 * shelved the classics never saw it again. It is always here now — big cards
 * while the shelf is nearly empty, one quiet row of three afterwards.
 */
export function Starter({ count, signedIn, onAdd }: { count: number; signedIn: boolean; onAdd: (tab: AddTab) => void }) {
  const { done, total } = useClassics();
  const quiet = count >= QUIET_AT;

  if (quiet)
    return (
      <section className="starter is-quiet" aria-label="Add to your library">
        <button type="button" className="starter-nudge" onClick={() => onAdd("classics")}>
          <LibraryIcon size={15} /> Classics <span className="starter-note">{done}/{total}</span>
        </button>
        <button type="button" className="starter-nudge" onClick={() => onAdd("links")}>
          <Link2 size={15} /> Paste links
        </button>
        <button type="button" className="starter-nudge" onClick={() => onAdd("agent")}>
          <MarkStack size={15} /> Connect an agent
        </button>
        <button type="button" className="starter-nudge is-add" onClick={() => onAdd("links")}>
          <Plus size={15} /> Add
        </button>
      </section>
    );

  return (
    <section className="starter" aria-label="Fill your library">
      <div className="starter-card is-classics">
        <div className="starter-fan" aria-hidden>
          {CLASSICS.slice(0, 5).map((c, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={c.key} src={classicCover(c)} alt="" style={{ ["--i" as string]: i }} />
          ))}
        </div>
        <div className="min-w-0">
          <p className="starter-title">{done ? `${done} of ${total} classics on your shelf` : "Start with a few classics"}</p>
          <p className="starter-body">A dozen essays people keep coming back to: Hamming, Feynman, Orwell, Graham, Wallace and more.</p>
          <button type="button" onClick={() => onAdd("classics")} className="starter-btn">
            {done < total ? (
              <>
                Shelve {done ? `${total - done} more` : "them"} <ArrowRight size={15} />
              </>
            ) : (
              <>See them <ArrowRight size={15} /></>
            )}
          </button>
        </div>
      </div>
      <button type="button" className="starter-card" onClick={() => onAdd("links")}>
        <span className="starter-icon">
          <Link2 size={20} />
        </span>
        <span className="starter-title">Save your own links</span>
        <span className="starter-body">Paste one or many. Game9K reads each one in and sorts it onto a topic.</span>
      </button>
      <button type="button" className="starter-card" onClick={() => onAdd("agent")}>
        <span className="starter-icon is-agent">
          <MarkStack size={24} />
        </span>
        <span className="starter-title">Let your agent shelve for you</span>
        <span className="starter-body">
          Give Grok Bot, Claude or ChatGPT your library, and ask it to save the good articles from your bookmarks.{!signedIn && " Needs an account."}
        </span>
      </button>
    </section>
  );
}
