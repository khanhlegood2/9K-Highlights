"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

let locks = 0;
let previousOverflow = "";

/** Native top-layer dialogs provide real background inertness and sequential
 * keyboard containment, rather than aria-modal alone. The caller owns open state
 * and any closing animation; unmounting restores the opener if it still exists.
 * No extra focus-trap runtime on the default route. */
export function Modal({ label, onClose, children, returnFocus }: { label: string; onClose: () => void; children: ReactNode; returnFocus?: HTMLElement | null }) {
  const ref = useRef<HTMLDialogElement>(null);
  // Capture before DOM insertion: mounting a lazy closed dialog can blur the
  // previously active control before layout effects run.
  const openerRef = useRef(returnFocus ?? (typeof document !== "undefined" && document.activeElement instanceof HTMLElement ? document.activeElement : null));
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = openerRef.current;
    if (locks++ === 0) {
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    dialog.showModal();
    // React autoFocus runs before showModal and may blur the opener while the
    // dialog is still closed. Apply explicit initial focus only after opening.
    dialog.querySelector<HTMLElement>("[data-modal-focus]")?.focus({ preventScroll: true });
    return () => {
      if (dialog.open) dialog.close();
      if (--locks === 0) document.body.style.overflow = previousOverflow;
      // Native restoration already handles the normal case. Do not steal focus
      // from a link's destination or another dialog during navigation.
      const shouldRestore = document.activeElement === document.body || dialog.contains(document.activeElement);
      // The top layer and React commit can still make background nodes inert
      // during layout cleanup. Wait until removal is complete (as focus-scope
      // implementations do), and never override a newly focused destination.
      setTimeout(() => {
        if (shouldRestore && opener?.isConnected && document.activeElement === document.body && !document.querySelector("dialog:modal")) opener.focus({ preventScroll: true });
      }, 0);
    };
  }, []);

  return <dialog ref={ref} className="modal-root" aria-label={label} onCancel={(event) => { event.preventDefault(); onClose(); }}>{children}</dialog>;
}
