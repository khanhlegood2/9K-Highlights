"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Article } from "./article";
import { isArticleFor } from "./article-response";
import { loadDoc, useStore } from "./store";
import { fetchText } from "./sync";

type State = { id: string; seed: Article | null; article: Article | null; status: "loading" | "ready" | "missing" | "auth" | "error" };

/** Local content first; an account transition may recover a previously failed
 * lookup. Every lookup owns its cancellation, and state is pinned to its route. */
export function useReaderArticle(id: string, initial: Article | null, account: string | null) {
  const [state, setState] = useState<State>({ id, seed: initial, article: initial, status: initial ? "ready" : "loading" });
  const [attempt, setAttempt] = useState(0);
  const controller = useRef<AbortController | null>(null);
  const hydrate = useStore(s => s.hydrate);

  useEffect(() => {
    hydrate();
    const request = new AbortController();
    controller.current = request;
    const commit = (next: State) => {
      if (request.signal.aborted) return;
      setState(previous => {
        // Account initialization must not blank available local reading content.
        if (previous.id === id && previous.seed === initial && previous.article && next.status !== "ready") return previous;
        return next;
      });
    };
    if (initial) commit({ id, seed: initial, article: initial, status: "ready" });
    else {
      commit({ id, seed: null, article: null, status: "loading" });
      void (async () => {
        try {
          const local = await loadDoc(id);
          if (request.signal.aborted) return;
          if (isArticleFor(local, id)) {
            commit({ id, seed: null, article: local, status: "ready" });
            return;
          }
          const result = await fetchText(id, request.signal);
          if (result.status === "cancelled") return;
          commit({ id, seed: null, article: result.status === "ready" ? result.article : null, status: result.status });
        } catch {
          commit({ id, seed: null, article: null, status: "error" });
        }
      })();
    }
    return () => {
      request.abort();
      if (controller.current === request) controller.current = null;
    };
  }, [id, initial, account, attempt, hydrate]);

  const retry = useCallback(() => {
    controller.current?.abort();
    setState({ id, seed: initial, article: initial, status: initial ? "ready" : "loading" });
    setAttempt(n => n + 1);
  }, [id, initial]);

  const replace = useCallback((article: Article) => {
    // A new local/careful reading supersedes an older account lookup.
    controller.current?.abort();
    setState({ id, seed: initial, article, status: "ready" });
  }, [id, initial]);

  // Never show the previous route/translation while the effect catches up.
  const current = state.id === id && state.seed === initial ? state : { article: initial, status: initial ? "ready" as const : "loading" as const };
  return { article: current.article, status: current.status, retry, replace };
}
