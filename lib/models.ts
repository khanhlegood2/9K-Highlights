/**
 * The model allow-list and wire types. Safe to import on the client: no keys,
 * no fetches. lib/ai.ts does the network side.
 *
 * Two providers can serve the same allow-list, and which one answers depends on
 * which key is set in the environment:
 *
 *   OpenRouter  (free)  OPENROUTER_API_KEY   — models suffixed ":free" cost nothing
 *   Together    (paid)  TOGETHER_API_KEY     — the original host
 *
 * A model's `id` is the OpenRouter id; `togetherId` is the same model on
 * Together. A model with no `togetherId` can only be answered by OpenRouter.
 * OpenRouter wins when both keys are set, because it is the free one.
 */

export type Provider = "openrouter" | "together";

/** How an answer is billed. Free models are $0 a token, so the daily allowance never runs out. */
export type Pricing = { inPerM: number; cachedPerM: number; outPerM: number };

export type ModelEntry = {
  id: string;
  togetherId?: string;
  label: string;
  short: string;
  blurb: string;
  /** OpenRouter ids for the same model: which upstream can serve it to this key. */
  free: boolean;
} & Pricing;

/**
 * The allow-list. Route and UI both read it.
 *
 * The free entries are OpenRouter's `:free` variants: they cost nothing and are
 * rate limited per key, not billed. Which of them still answer cannot be read
 * from the catalog: on 2026-11-29 every retired slug (deepseek-chat-v3.1,
 * llama-3.3-70b, mistral-small-3.2) was still listed at a price of 0 and
 * returned 404 "unavailable for free". The three below were measured answering,
 * with tool calling, by /health?probe=1.
 *
 * `togetherId` is kept for the paid host, so a deployment with TOGETHER_API_KEY
 * still works. Older answers and settings may name a key that has since been
 * dropped; anything that looks a model up goes through modelOf(), which falls
 * back to the default.
 */
export const MODELS = {
  free: {
    id: "nvidia/nemotron-3.5-lightning:free",
    label: "Nemotron 3.5 Lightning (free)",
    short: "Quick",
    blurb: "Free. Fast, and holds a whole article in its context.",
    togetherId: "nvidia/nemotron-3.5-lightning",
    free: true,
    inPerM: 0,
    cachedPerM: 0,
    outPerM: 0,
  },
  super: {
    id: "nvidia/nemotron-3.5-super-vl:free",
    label: "Nemotron 3.5 Super (free)",
    short: "Super",
    blurb: "Free. Larger and steadier on long passages.",
    togetherId: "nvidia/nemotron-3.5-super-vl",
    free: true,
    inPerM: 0,
    cachedPerM: 0,
    outPerM: 0,
  },
  flint: {
    id: "recursive/flint-v1.0:free",
    label: "Flint (free)",
    short: "Flint",
    blurb: "Free. A third voice, useful when the first two miss.",
    free: true,
    inPerM: 0,
    cachedPerM: 0,
    outPerM: 0,
  },
} as const satisfies Record<string, ModelEntry>;

export type ModelKey = keyof typeof MODELS;
export const DEFAULT_MODEL: ModelKey = "free";

/**
 * The order to try when a model will not answer. Free models are rate limited
 * per key and an upstream can retire one without notice, so a 429 or a "no
 * endpoints" on the first is not the end of the answer: the next free model is
 * tried, and only when all of them fail does a Together key (if there is one)
 * answer instead. Without this, one retired slug means every question fails.
 */
export const FALLBACKS: readonly ModelKey[] = ["free", "super", "flint"] as const;

export function isModelKey(v: unknown): v is ModelKey {
  return typeof v === "string" && v in MODELS;
}

/** A model key that is still on the list: a saved id from an older build becomes the default. */
export const modelOf = (v: unknown): ModelKey => (isModelKey(v) ? v : DEFAULT_MODEL);

export type Usage = {
  promptTokens: number;
  cachedTokens: number;
  completionTokens: number;
  costUsd: number;
};

/** Dollars for a run. Cached prompt tokens bill at the cached rate. Free models are 0. */
export function costFor(key: ModelKey, prompt: number, cached: number, completion: number): number {
  const m: ModelEntry = MODELS[key];
  const fresh = Math.max(0, prompt - cached);
  return (fresh * m.inPerM + cached * m.cachedPerM + completion * m.outPerM) / 1_000_000;
}

/** A web result an answer can cite as [n]. */
export type Source = { n: number; title: string; url: string; site: string; date?: string };

export type StreamEvent =
  | { type: "meta"; model: string }
  | { type: "searching" }
  /** The model asked for a tool (web search); the route runs it and asks again. Never sent to the browser. */
  | { type: "tool"; id: string; name: string; args: string }
  /** Drop what was written so far: a line before a tool call ("I'll look that up") that the real answer replaces. */
  | { type: "reset" }
  | { type: "sources"; sources: Source[] }
  | { type: "content"; text: string }
  | { type: "usage"; usage: Usage }
  | { type: "done" }
  /**
   * `busy`: Together asked to slow down (429, 503); asking again after a rest is the cure.
   * `refused`: it turned the request away before reading it, so it cost nothing.
   * `code` and `reason`: the shared key is the trouble, and the reader's own gets them going (lib/key-need.ts).
   */
  | { type: "error"; text: string; busy?: boolean; refused?: boolean; code?: "need_key"; reason?: "everyone" };
