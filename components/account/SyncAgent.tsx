"use client";

import { useAuth } from "@clerk/nextjs";
import { useEffect } from "react";
import { ensureReaderId } from "@/lib/identity";
import { useStore } from "@/lib/store";
import { startSync } from "@/lib/sync";

/**
 * Runs the shelf's sync. Renders nothing.
 *
 * It used to wait for a sign-in, which meant an unclaimed reader had no shelf in
 * the account at all until the day they signed in. Now the browser makes its
 * reader id on the first visit (lib/identity.ts) and syncs under it straight
 * away; signing in does not restart from nothing, it claims that same id
 * (lib/db.claimReader), so the two halves meet on one shelf.
 *
 * A sign-in or sign-out changes `userId`, which restarts the sync with the
 * account's rows on top of the anonymous ones.
 */
export function SyncAgent() {
  const { isLoaded, isSignedIn, userId } = useAuth();
  useEffect(() => {
    if (!isLoaded) return;
    useStore.getState().hydrate();
    let stop: (() => void) | null = null;
    let cancelled = false;
    void ensureReaderId().then((id) => {
      // Nothing to file rows under, or the page moved on: no sync rather than a stray one.
      if (cancelled || !id) return;
      stop = startSync(isSignedIn && userId ? userId : "anon").stop;
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [isLoaded, isSignedIn, userId]);
  return null;
}
