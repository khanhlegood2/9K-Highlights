"use client";

import Link from "next/link";
import { useState, type ComponentProps } from "react";

/** Heavy sibling routes need not compete with the page being read on a phone.
 * Keep Next's navigation/cache semantics, but warm them on pointer, touch or
 * keyboard intent instead of merely because the global navigation is visible.
 * Pattern: installed Next.js prefetching guide, Hover-triggered prefetch. */
export function IntentLink({ onMouseEnter, onFocus, onTouchStart, ...props }: Omit<ComponentProps<typeof Link>, "prefetch">) {
  const [active, setActive] = useState(false);
  return <Link {...props} prefetch={active ? null : false}
    onMouseEnter={(event) => { onMouseEnter?.(event); if (!event.defaultPrevented) setActive(true); }}
    onFocus={(event) => { onFocus?.(event); if (!event.defaultPrevented) setActive(true); }}
    onTouchStart={(event) => { onTouchStart?.(event); if (!event.defaultPrevented) setActive(true); }}
  />;
}
