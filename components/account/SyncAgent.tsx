"use client";

import { useAuth } from "@clerk/nextjs";
import { useEffect } from "react";
import { ensureReaderId } from "@/lib/identity";
import { useStore } from "@/lib/store";
import { startSync } from "@/lib/sync";

/**
 * Runs the shelf's sync, and makes sure the browser has a reader id before it can.
 *
 * The UUID exists from the first visit (lib/identity.ts), signed in or not: every
 * row is filed under it. What waits for the sign-in is the sync itself, exactly
 * as the rule says — a reader who has not signed in keeps their shelf in this
 * browser, and nothing they read is uploaded for them. The first sync after
 * signing in pushes all of it under that same id, and the account claims it
 * (lib/db.claimReader), so the shelf they had signed out is the shelf they have
 * signed in, on any device.
 */
export function SyncAgent() {
  const { isLoaded, isSignedIn, userId } = useAuth();
  useEffect(() => {
    if (!isLoaded) return;
    useStore.getState().hydrate();
    // The id is made now, whatever happens next: work done before signing in is
    // filed under it and goes up with the account's first sync.
    void ensureReaderId();
    if (!isSignedIn || !userId) return;
    let stop: (() => void) | null = null;
    let cancelled = false;
    void ensureReaderId().then((id) => {
      // Nothing to file rows under, or the page moved on: no sync rather than a stray one.
      if (cancelled || !id) return;
      stop = startSync(userId).stop;
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [isLoaded, isSignedIn, userId]);
  return null;
}
