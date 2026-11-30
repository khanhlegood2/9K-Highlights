"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLang } from "@/lib/store";
import { t } from "@/lib/strings";
import type { Article } from "@/lib/article";
import { anchorToRange } from "@/lib/anchor";
import { usePublicNote, useShareMarks, type ShareMark } from "@/lib/share-markers";
import { SharedNoteActions, SharedNoteBody, fmtWhen, type SharedNote } from "@/components/shared/SharedNote";

/**
 * The far column: what other readers highlighted, level with the lines they
 * highlighted.
 *
 * It is a column of its own rather than a second kind of card in the margin,
 * because the two answer different questions — the margin is what *I* asked
 * about this page, this is what *someone else* noticed on it. A reader should be
 * able to tell them apart without reading either: different rule, different
 * ink, a name on the card.
 *
 * Placement works the way the margin's does: each card is measured, put level
 * with the top of its passage, then pushed down past the card above it so no
 * two ever sit on each other. Cards are drawn only when their passage is within
 * a screen or so of the viewport, and stop moving once placed, so a page with
 * many of them does not re-measure the whole column on every scroll.
 */

const GAP = 26;
/**
 * How far outside the viewport a passage is still measured.
 *
 * A column runs the length of the page, and a reader may open it at the sixth
 * paragraph as easily as the twenty-eighth. Placing only what is near the
 * fold would leave the lower cards blank until they were scrolled past, so the
 * whole column is laid out; the window is generous rather than tight for that
 * reason, and the work happens once per page, not once per frame.
 */
const WINDOW = 20000;
/** Room at the top of the column for its label. */
const HEAD = 26;

type Placed = { top: number; anchorY: number };

export function ReadersColumn({
  article,
  marks,
  articleEl,
}: {
  article: Article;
  marks: ShareMark[];
  articleEl: HTMLElement | null;
}) {
  const lang = useLang();
  const colRef = useRef<HTMLDivElement>(null);
  const cards = useRef(new Map<string, HTMLElement>());
  const [placed, setPlaced] = useState<Record<string, Placed>>({});
  const [height, setHeight] = useState(0);
  // Which note is open, whole, and where its card is: the panel is drawn in the
  // column, level with the card that opened it, the way the margin expands a
  // note in place. One at a time — two open notes on one page is a comparison
  // nobody asked for.
  const [open, setOpen] = useState<{ slug: string; note: SharedNote | null; room: number } | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const loadNote = usePublicNote();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const raf = useRef(0);
  // Cards already in their place: from then on they move smoothly with the page,
  // and one that scrolls into view appears beside its line rather than sliding.
  const settled = useRef(new Set<string>());

  const compute = useCallback(() => {
    const col = colRef.current;
    if (!col) return;
    const base = col.getBoundingClientRect().top;
    const vh = window.innerHeight;

    // Where each mark wants to be, and the height of the tick beside its line.
    const want: { id: string; desired: number; h: number; anchorY: number }[] = [];
    for (const m of marks) {
      const el = cards.current.get(m.slug);
      const r = anchorToRange({ start: { b: m.anchor.blockId, o: m.anchor.start }, end: { b: m.anchor.blockId, o: m.anchor.end } });
      const rects = r?.getClientRects();
      const line = rects && rects.length ? rects[0] : null;
      // A passage off screen (or a card not drawn yet) is left where it is.
      const anchorY = line ? line.top - base : (placed[m.slug]?.anchorY ?? -1);
      // Within a screen or so of the viewport: far enough that a card is already
      // placed when it scrolls in, near enough that a long page is not measured
      // end to end on every frame.
      if (!line || !(line.bottom - base > -WINDOW && line.top - base < vh + WINDOW)) continue;
      // Below the column's own head, so a card never sits under its label.
      const desired = Math.max(HEAD, anchorY - 8);
      want.push({ id: m.slug, desired, h: el?.offsetHeight ?? 54, anchorY });
    }
    // Reading order is the order they arrive in, so a card never has to move up
    // past one above it: each is pushed down only as far as the last one ends.
    want.sort((a, b) => a.desired - b.desired);
    const next: Record<string, Placed> = { ...placed };
    let floor = -Infinity;
    for (const w of want) {
      const top = Math.max(w.desired, floor);
      next[w.id] = { top, anchorY: w.anchorY };
      floor = top + w.h + GAP;
    }
    let h = 0;
    for (const p of Object.values(next)) h = Math.max(h, p.top);
    const changed =
      Object.keys(next).length !== Object.keys(placed).length ||
      Object.entries(next).some(([k, v]) => !placed[k] || Math.abs(placed[k].top - v.top) > 0.5 || Math.abs(placed[k].anchorY - v.anchorY) > 0.5);
    if (changed) {
      for (const k of Object.keys(next)) settled.current.add(k);
      setPlaced(next);
      setHeight(h);
    }
  }, [marks, placed]);

  // The panel gets the room between its card and the bottom of the window, and
  // nothing more, so it never runs off the screen: the note is read where it
  // opens, beside the line it belongs to, not by scrolling the page away. It is
  // measured in the layout pass and again on scroll and resize, since the card
  // moves with the words.
  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      const el = cards.current.get(open.slug);
      if (!el) return;
      // The composer floats over the page's foot; the note stops above it.
      const composer = document.querySelector(".composer");
      const foot = composer ? Math.min(window.innerHeight, composer.getBoundingClientRect().top - 8) : window.innerHeight;
      const room = Math.max(200, Math.round(foot - el.getBoundingClientRect().bottom - 20));
      setOpen((cur) => (cur && Math.abs(cur.room - room) > 1 ? { ...cur, room } : cur));
    };
    measure();
    // Focus goes into the note, so a keyboard or screen-reader user is where the
    // new text is; closing it puts them back on the card that opened it.
    panelRef.current?.focus({ preventScroll: true });
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [open?.slug]);

  const closeNote = useCallback(() => {
    const from = open?.slug;
    setOpen(null);
    if (from) cards.current.get(from)?.querySelector("button")?.focus({ preventScroll: true });
  }, [open?.slug]);

  const openNote = useCallback(
    async (m: ShareMark) => {
      if (open?.slug === m.slug) {
        closeNote();
        return;
      }
      setOpen({ slug: m.slug, note: null, room: 0 });
      setLoading(m.slug);
      const body = (await loadNote(m.slug)) as { note?: SharedNote } | null;
      setLoading(null);
      setOpen((cur) => (cur?.slug === m.slug ? { ...cur, note: body?.note ?? null } : cur));
    },
    [open?.slug, loadNote, closeNote]
  );

  // Escape closes it, the way Escape closes the margin's own note.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeNote();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, closeNote]);

  const schedule = useCallback(() => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(compute);
  }, [compute]);

  useLayoutEffect(() => {
    compute();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marks, articleEl]);

  useEffect(() => {
    const ro = new ResizeObserver(schedule);
    for (const el of cards.current.values()) ro.observe(el);
    window.addEventListener("resize", schedule);
    // The column is as long as the page, so new lines coming into the window is
    // the scroll event, not a resize: it is checked at most once a frame.
    window.addEventListener("scroll", schedule, { passive: true });
    document.fonts?.ready.then(schedule).catch(() => {});
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule);
      cancelAnimationFrame(raf.current);
    };
  }, [schedule]);

  if (!marks.length)
    return (
      <div className="pr-empty" aria-hidden>
        <p className="pr-empty-kicker">{t(lang, "readers")}</p>
        <p className="pr-empty-note">{t(lang, "readersEmpty")}</p>
      </div>
    );

  return (
    <div ref={colRef} className="pr-col" style={{ minHeight: Math.max(1, height + 40) }} aria-label={t(lang, "readers")}>
      <p className="pr-head">
        {t(lang, "readers")} <span className="pr-head-n">{marks.length}</span>
      </p>
      {marks.map((m) => {
        const p = placed[m.slug];
        return (
          <div
            key={m.slug}
            ref={(el) => {
              if (el) cards.current.set(m.slug, el);
              else cards.current.delete(m.slug);
            }}
            className={`pr-mark${open?.slug === m.slug ? " is-open" : ""}`}
            style={{
              transform: `translateY(${Math.round(p?.top ?? 0)}px)`,
              visibility: p ? undefined : "hidden",
              transition: settled.current.has(m.slug) ? undefined : "none",
            }}
          >
            <button
              type="button"
              className={`pr-card${open?.slug === m.slug ? " is-open" : ""}`}
              aria-expanded={open?.slug === m.slug}
              aria-label={`${m.author || t(lang, "readers")}: ${m.line || m.anchor.quote}`}
              onClick={() => void openNote(m)}
            >
              <span className="pr-tick" aria-hidden />
              <span className="pr-body">
                <span className="pr-who">{m.author || t(lang, "readers")}</span>
                {m.line && <span className="pr-line">{m.line}</span>}
                <span className="pr-quote">{m.saidIn ?? m.anchor.quote}</span>
                {m.elsewhere && <span className="pr-other">{t(lang, "readersInOtherEdition")}</span>}
              </span>
            </button>

            {open?.slug === m.slug && (
              <div ref={panelRef} tabIndex={-1} className="pr-panel" role="dialog" aria-label={t(lang, "readers")} style={{ ["--panel-room" as string]: `${open.room || 360}px` }}>
                <div className="pr-panel-head">
                  <span className="pr-panel-who">{m.author || t(lang, "readers")}</span>
                  <button type="button" className="pr-panel-x" aria-label={t(lang, "collapse")} onClick={closeNote}>
                    &times;
                  </button>
                </div>
                {(m.when || m.n !== undefined) && (
                  <p className="pr-panel-meta">
                    {m.when && <span>{fmtWhen(m.when, lang)}</span>}
                    {m.n !== undefined && <span>{`\u00b6${m.n}`}</span>}
                  </p>
                )}
                {open.note ? (
                  <>
                    <div className="pr-panel-body">
                      <SharedNoteBody note={open.note} />
                    </div>
                    <div className="pr-panel-actions">
                      <SharedNoteActions note={open.note} onGone={closeNote} />
                    </div>
                  </>
                ) : (
                  <p className="pr-panel-wait">{loading === m.slug ? t(lang, "readersLoading") : t(lang, "readersGone")}</p>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/**
 * The passages other readers highlighted, drawn under the text on the page.
 *
 * Drawn as ranges rather than as marks inside each paragraph so the reader's own
 * highlights keep every pixel of the ink they have: these are a wash under the
 * words, never on top of the reader's colour.
 */
export function ReadersUnderlay({ marks, articleEl }: { marks: ShareMark[]; articleEl: HTMLElement | null }) {
  const [rects, setRects] = useState<{ id: string; top: number; left: number; width: number; height: number }[]>([]);
  const raf = useRef(0);

  const compute = useCallback(() => {
    if (!articleEl || !marks.length) {
      setRects([]);
      return;
    }
    const base = articleEl.getBoundingClientRect().top;
    const out: { id: string; top: number; left: number; width: number; height: number }[] = [];
    const origin = articleEl.getBoundingClientRect();
    for (const m of marks) {
      const r = anchorToRange({
        start: { b: m.anchor.blockId, o: m.anchor.start },
        end: { b: m.anchor.blockId, o: m.anchor.end },
      });
      const list = r?.getClientRects();
      if (!list) continue;
      let i = 0;
      for (const line of list) {
        if (!line.width) continue;
        out.push({ id: `${m.slug}:${i++}`, top: line.top - base, left: line.left - origin.left, width: line.width, height: line.height });
      }
    }
    setRects(out);
  }, [articleEl, marks]);

  const schedule = useCallback(() => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(compute);
  }, [compute]);

  useLayoutEffect(() => {
    compute();
  }, [compute]);

  useEffect(() => {
    const ro = new ResizeObserver(schedule);
    if (articleEl) ro.observe(articleEl);
    window.addEventListener("resize", schedule);
    document.fonts?.ready.then(schedule).catch(() => {});
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(raf.current);
    };
  }, [articleEl, schedule]);

  if (!rects.length) return null;
  return (
    <div className="pr-under" aria-hidden>
      {rects.map((r) => (
        <span key={r.id} className="pr-wash" style={{ top: r.top, left: r.left, width: r.width, height: r.height }} />
      ))}
    </div>
  );
}
