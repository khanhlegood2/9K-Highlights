"use client";

import { ArrowRight, Link2, Loader2, Library as LibraryIcon, Plus } from "lucide-react";
import { CLASSICS, classicCover } from "@/lib/classics";
import { fill, t } from "@/lib/strings";
import { useLang } from "@/lib/store";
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
  const lang = useLang();
  const { done, total } = useClassics();
  const quiet = count >= QUIET_AT;

  if (quiet)
    return (
      <section className="starter is-quiet" aria-label={t(lang, "addToLibrary")}>
        <button type="button" className="starter-nudge" onClick={() => onAdd("classics")}>
          <LibraryIcon size={15} /> {t(lang, "classics")} <span className="starter-note">{done}/{total}</span>
        </button>
        <button type="button" className="starter-nudge" onClick={() => onAdd("links")}>
          <Link2 size={15} /> {t(lang, "pasteLinks")}
        </button>
        <button type="button" className="starter-nudge" onClick={() => onAdd("agent")}>
          <MarkStack size={15} /> {t(lang, "connectAgent")}
        </button>
        <button type="button" className="starter-nudge is-add" onClick={() => onAdd("links")}>
          <Plus size={15} /> {t(lang, "add")}
        </button>
      </section>
    );

  return (
    <section className="starter" aria-label={t(lang, "addToLibrary")}>
      <div className="starter-card is-classics">
        <div className="starter-fan" aria-hidden>
          {CLASSICS.slice(0, 5).map((c, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={c.key} src={classicCover(c)} alt="" style={{ ["--i" as string]: i }} />
          ))}
        </div>
        <div className="min-w-0">
          <p className="starter-title">{done ? fill(t(lang, "starterClassicsTitleDone"), { done, total }) : t(lang, "starterClassicsTitle")}</p>
          <p className="starter-body">{t(lang, "starterClassicsBody")}</p>
          <button type="button" onClick={() => onAdd("classics")} className="starter-btn">
            {done < total ? (
              <>
                {done ? fill(t(lang, "shelveMore"), { n: total - done }) : t(lang, "shelveThem")} <ArrowRight size={15} />
              </>
            ) : (
              <>
                {t(lang, "seeThem")} <ArrowRight size={15} />
              </>
            )}
          </button>
        </div>
      </div>
      <button type="button" className="starter-card" onClick={() => onAdd("links")}>
        <span className="starter-icon">
          <Link2 size={20} />
        </span>
        <span className="starter-title">{t(lang, "saveOwnLinks")}</span>
        <span className="starter-body">{t(lang, "saveOwnLinksBody")}</span>
      </button>
      <button type="button" className="starter-card" onClick={() => onAdd("agent")}>
        <span className="starter-icon is-agent">
          <MarkStack size={24} />
        </span>
        <span className="starter-title">{t(lang, "letAgent")}</span>
        <span className="starter-body">
          {t(lang, "letAgentBody")}
          {!signedIn && ` ${t(lang, "needsAccount")}`}
        </span>
      </button>
    </section>
  );
}
