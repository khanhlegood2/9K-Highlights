"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { afterPaint } from "@/lib/schedule";

const Tooltips = dynamic(() => import("./Tooltips").then((m) => m.Tooltips), { ssr: false });
const SyncAgent = dynamic(() => import("@/components/account/SyncAgent").then((m) => m.SyncAgent), { ssr: false });

/** These services enhance a page that is already usable. Neither may hold its
 * first render hostage. Language/theme boot remains immediate in the layout. */
export function ClientRuntime() {
  const [ready, setReady] = useState(false);
  useEffect(() => afterPaint(() => setReady(true)), []);
  return ready ? <><Tooltips /><SyncAgent /></> : null;
}
