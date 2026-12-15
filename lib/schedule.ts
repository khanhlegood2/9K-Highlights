/** Best-effort work starts after a paint, never ahead of the page's useful content.
 * Every caller owns cleanup; no task may update an unmounted page. */
export function afterPaint(work: () => void, timeout = 1200): () => void {
  let cancelled = false;
  let idle: number | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let second = 0;
  const run = () => { if (!cancelled) work(); };
  const first = requestAnimationFrame(() => {
    second = requestAnimationFrame(() => {
      if ("requestIdleCallback" in window) idle = window.requestIdleCallback(run, { timeout });
      else timer = setTimeout(run, 32);
    });
  });
  return () => {
    cancelled = true;
    cancelAnimationFrame(first);
    cancelAnimationFrame(second);
    if (idle !== undefined) window.cancelIdleCallback(idle);
    if (timer !== undefined) clearTimeout(timer);
  };
}
