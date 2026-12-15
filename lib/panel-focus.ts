"use client";

import { useLayoutEffect, type RefObject } from "react";

/** Non-modal panels remain tab-navigable with the page. Move focus into the
 * newly opened panel, then restore only if closing did not intentionally move
 * it elsewhere (a passage, another control, or a new route). Modals use <dialog>. */
export function usePanelFocus(ref: RefObject<HTMLElement | null>, open = true) {
  useLayoutEffect(() => {
    const panel = ref.current;
    if (!open || !panel) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const first = [...panel.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled):not([type="hidden"]), textarea:not(:disabled), select:not(:disabled), [tabindex="0"]')]
      .find(el => el.getClientRects().length > 0);
    (first ?? panel).focus({ preventScroll: true });
    return () => {
      if (opener?.isConnected && (document.activeElement === document.body || panel.contains(document.activeElement))) opener.focus({ preventScroll: true });
    };
  }, [ref, open]);
}
