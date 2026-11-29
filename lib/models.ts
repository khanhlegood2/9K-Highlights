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
 * rate limited per key, not billed. Several upstreams publish the same model
 * under different slugs, so each entry lists the ones to try in order; the
 * first that answers is used and the rest are not tried.
 *
 * `togetherId` is kept for the paid host, so a deployment with TOGETHER_API_KEY
 * still works. Older answers and settings may name a key that has since been
 * dropped; anything that looks a model up goes through modelOf(), which falls
 * back to the default.
 */
export const MODELS = {
  free: {
    id: "deepseek/deepseek-chat-v3.1:free",
    label: "DeepSeek V3.1 (free)",
    short: "Quick",
    blurb: "Free. Answers in about a second. Best for most questions.",
    togetherId: "deepseek-ai/DeepSeek-V3.1",
    free: true,
    inPerM: 0,
    cachedPerM: 0,
    outPerM: 0,
  },
  mistral: {
    id: "mistralai/mistral-small-3.2-24b-instruct:free",
    label: "Mistral Small 3.2 (free)",
    short: "Mistral",
    blurb: "Free. A different voice, useful when the first answer misses.",
    free: true,
    inPerM: 0,
    cachedPerM: 0,
    outPerM: 0,
  },
  llama: {
    id: "meta-llama/llama-3.3-70b-instruct:free",
    label: "Llama 3.3 70B (free)",
    short: "Llama",
    blurb: "Free. Larger, slower, steadier on long passages.",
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
export const FALLBACKS: readonly ModelKey[] = ["free", "llama", "mistral"] as const;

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
  | { type: "error"; text: string };
