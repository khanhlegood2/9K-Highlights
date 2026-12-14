/**
 * The chat client, server-side only. One OpenAI-compatible code path serves
 * two hosts, chosen by which key is in the environment:
 *
 *   OPENROUTER_API_KEY  free models (`:free`), the default
 *   TOGETHER_API_KEY    paid models, the original host
 *
 * OpenRouter wins when both are set: it is the free one, and the point of this
 * build is that answers cost nothing.
 *
 * Things learned the hard way, kept on purpose:
 * 1. A named User-Agent. Together's WAF has 403'd the default undici agent.
 * 2. stream_options.include_usage, so the cost receipt is real, not a guess.
 * 3. Errors come back as JSON: surface error.message, not the raw body.
 * 4. enable_thinking:false keeps reasoners from spending the budget thinking.
 *    Only sent to Together: OpenRouter rejects unknown top-level fields.
 * 5. A free model is rate limited per key. 429 means wait, not retry forever.
 */

import { FALLBACKS, MODELS, costFor, type ModelEntry, type ModelKey, type Provider, type StreamEvent, type Usage } from "./models";

export { MODELS, DEFAULT_MODEL, isModelKey, costFor, modelOf } from "./models";
export type { ModelKey, Provider, StreamEvent, Usage } from "./models";

export const APP_UA = "Game9K/0.1";
export const RESTING = "Free answers are resting right now. Add your own API key to keep going.";

/** A shared credential was refused before inference; never log the credential. */
export function sharedKeyDown(status: number, provider: Provider = "together"): boolean {
  if (![401, 402, 403].includes(status)) return false;
  console.error(`${provider} turned away the shared key (${status}).`);
  return true;
}

type Refusal = { text: string; refused: true; busy?: boolean; code?: "need_key"; reason?: "everyone" };
function refusal(status: number, body: string, provider: Provider, shared: boolean): Refusal {
  if (shared && sharedKeyDown(status, provider)) return { text: RESTING, refused: true, code: "need_key", reason: "everyone" };
  return { text: errorMessage(status, body, provider), refused: true, ...(status === 429 || status === 503 ? { busy: true } : {}) };
}

export const PROVIDERS: Record<Provider, { url: string; url_models: string; env: string; label: string }> = {
  openrouter: {
    url: "https://openrouter.ai/api/v1/chat/completions",
    url_models: "https://openrouter.ai/api/v1/models",
    env: "OPENROUTER_API_KEY",
    label: "OpenRouter",
  },
  together: {
    url: "https://api.together.xyz/v1/chat/completions",
    url_models: "https://api.together.xyz/v1/models",
    env: "TOGETHER_API_KEY",
    label: "Together",
  },
};

/** The shared key to answer with, and the host it belongs to. Null when neither is set. */
export function houseKey(): { key: string; provider: Provider } | null {
  const openrouter = process.env.OPENROUTER_API_KEY?.trim();
  if (openrouter) return { key: openrouter, provider: "openrouter" };
  const together = process.env.TOGETHER_API_KEY?.trim();
  if (together) return { key: together, provider: "together" };
  return null;
}

/** Is there a key to answer free readers with? The health check and the "add your key" nudge both ask. */
export const hasHouseKey = () => houseKey() !== null;

/**
 * A pasted key belongs to whichever provider is configured. A reader bring their
 * own key to the host the deployment answers from, so one field on the gate covers both.
 */
export function providerFor(key?: string | null): Provider {
  if (key?.trim().startsWith("sk-or-")) return "openrouter";
  return houseKey()?.provider ?? "openrouter";
}

/** The id to send to a host: OpenRouter's slug, or Together's. Null when the host cannot serve this model. */
function idFor(model: ModelEntry, provider: Provider): string | null {
  if (provider === "openrouter") return model.id;
  return model.togetherId ?? null;
}

/**
 * What to try, in order, for a question asked with `requested`. The asked-for
 * model first, then the other free models, so a retired or rate-limited slug
 * still produces an answer. A reader who pasted their own key gets only that key.
 */
export function planFor(requested: ModelKey, provider: Provider): ModelKey[] {
  const order = [requested, ...FALLBACKS.filter((k) => k !== requested)];
  // Together can only serve the models it has an id for.
  return provider === "together" ? order.filter((k) => Boolean((MODELS[k] as ModelEntry).togetherId)) : order;
}

export type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };
export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; content: string; tool_call_id: string };

type Chunk = {
  choices?: {
    delta?: {
      content?: string | null;
      /** DeepSeek-style hosts use this. */
      reasoning_content?: string;
      /** OpenRouter uses this; can be a string or a list of detail parts. */
      reasoning?: string | { type?: string; text?: string }[];
      tool_calls?: { index: number; id?: string; function?: { name?: string; arguments?: string } }[];
    };
  }[];
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    prompt_tokens_details?: { cached_tokens?: number };
  };
};

function errorMessage(status: number, body: string, provider: Provider): string {
  const name = PROVIDERS[provider].label;
  let msg = body.slice(0, 280);
  try {
    const j = JSON.parse(body) as { error?: { message?: string } | string; message?: string };
    if (typeof j.error === "string") msg = j.error;
    else if (j.error?.message) msg = j.error.message;
    else if (j.message) msg = j.message;
  } catch {
    /* not JSON */
  }
  if (status === 401 || status === 403) return `${name} rejected that API key. Check it and try again.`;
  if (status === 429) return `${name} is rate limiting this key. Wait a moment, or pick another free model.`;
  if (status === 402) return `${name} says this key is out of credit. Free models should not be.`;
  return `${name} API ${status}: ${msg}`;
}

/** A failure worth trying the next model for: the slug is gone, the key is rate limited, or the host is down. */
const retriable = (status: number) => status === 429 || status === 404 || status === 403 || status >= 500;

export async function* streamChat(req: {
  messages: ChatMessage[];
  model: ModelKey;
  apiKey?: string;
  maxTokens?: number;
  temperature?: number;
  signal?: AbortSignal;
  /** Tools the model may call; a call ends the stream with a "tool" event instead of an answer. */
  tools?: readonly unknown[];
  /** "none" sends the tools (a conversation that already used one needs them) but asks for an answer. */
  toolChoice?: "auto" | "none";
}): AsyncGenerator<StreamEvent> {
  const own = req.apiKey?.trim();
  const house = houseKey();
  const provider: Provider = own ? providerFor(own) : house?.provider ?? "openrouter";
  const apiKey = own || house?.key;
  if (!apiKey) {
    yield { type: "error", text: "No API key. Set OPENROUTER_API_KEY (free) or TOGETHER_API_KEY, or add your own key." };
    return;
  }

  // A reader's own key is used exactly as asked. On the house key, a free model
  // that will not answer steps down to the next one instead of failing the answer.
  const plan = own ? [req.model] : planFor(req.model, provider);
  let lastError: StreamEvent | null = null;

  for (const key of plan) {
    const model: ModelEntry = MODELS[key];
    const id = idFor(model, provider);
    if (!id) {
      lastError = { type: "error", text: `${model.label} is only on OpenRouter. Set OPENROUTER_API_KEY to use it.` };
      continue;
    }

    let res: Response;
    try {
      res = await fetch(PROVIDERS[provider].url, {
        method: "POST",
        signal: req.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
          "User-Agent": APP_UA,
          // OpenRouter attributes traffic with these; harmless elsewhere.
          ...(provider === "openrouter" ? { "HTTP-Referer": "https://game9k.vercel.app", "X-Title": "Game9K" } : {}),
        },
        body: JSON.stringify({
          model: id,
          stream: true,
          stream_options: { include_usage: true },
          temperature: req.temperature ?? 0.4,
          max_tokens: req.maxTokens ?? 900,
          ...(provider === "together"
            ? { chat_template_kwargs: { enable_thinking: false } }
            : // A reasoning model spends max_tokens thinking and answers with nothing.
              // Turning reasoning off is what makes a free reasoner usable here.
              { reasoning: { enabled: false }, include_reasoning: false }),
          messages: req.messages,
          ...(req.tools ? { tools: req.tools, tool_choice: req.toolChoice ?? "auto" } : {}),
        }),
      });
    } catch (e) {
      if (req.signal?.aborted) return;
      lastError = { type: "error", text: `Could not reach ${PROVIDERS[provider].label}: ${String(e)}`, refused: true };
      continue;
    }

    if (!res.ok || !res.body) {
      lastError = { type: "error", ...refusal(res.status, await res.text().catch(() => ""), provider, !own) };
      if (retriable(res.status) && key !== plan[plan.length - 1]) continue;
      yield lastError;
      return;
    }

    // The model answered: announce which one, since a fallback may differ from what was asked for.
    yield { type: "meta", model: model.label };
    const outcome = { empty: false };
    yield* readStream(res, key, model, outcome, req.signal);
    // Nothing written on the house key: the next model is a better answer than an empty card.
    if (outcome.empty && !own && key !== plan[plan.length - 1]) {
      lastError = { type: "error", text: `${model.label} wrote nothing; trying another free model.` };
      continue;
    }
    return;
  }

  yield lastError ?? { type: "error", text: "No model answered." };
}

/** Parse one OpenAI-compatible SSE stream into events. */
async function* readStream(
  res: Response,
  key: ModelKey,
  model: ModelEntry,
  /** Set when the model wrote nothing, so the caller can try the next one. */
  outcome: { empty: boolean },
  signal?: AbortSignal
): AsyncGenerator<StreamEvent> {
  if (!res.body) {
    yield { type: "error", text: "The model sent no body." };
    return;
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let sawContent = false;
  let sawReasoning = false;
  // A tool call arrives in pieces, by index: its id and name once, its arguments in fragments.
  const calls: { id: string; name: string; args: string }[] = [];

  const finish = (): StreamEvent => {
    if (calls[0]?.name) return { type: "tool", id: calls[0].id || "call_0", name: calls[0].name, args: calls[0].args };
    if (sawContent) return { type: "done" };
    // Nothing written is a failure, not an empty note: the reader would otherwise
    // see a card with a receipt and no words, and no way to tell why.
    outcome.empty = true;
    return {
      type: "error",
      text: sawReasoning
        ? `${model.label} spent its budget thinking and never wrote the answer.`
        : `${model.label} returned an empty answer.`,
    };
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";

    for (const frame of frames) {
      const line = frame.trim();
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (payload === "[DONE]") {
        yield finish();
        return;
      }
      let chunk: Chunk;
      try {
        chunk = JSON.parse(payload);
      } catch {
        continue;
      }
      const delta = chunk.choices?.[0]?.delta;
      if (delta?.reasoning_content || delta?.reasoning) sawReasoning = true;
      for (const tc of delta?.tool_calls ?? []) {
        const c = (calls[tc.index] ??= { id: "", name: "", args: "" });
        if (tc.id) c.id = tc.id;
        if (tc.function?.name) c.name += tc.function.name;
        if (tc.function?.arguments) c.args += tc.function.arguments;
      }
      if (delta?.content) {
        sawContent = true;
        yield { type: "content", text: delta.content };
      }
      if (chunk.usage && typeof chunk.usage.completion_tokens === "number") {
        const pt = chunk.usage.prompt_tokens ?? 0;
        const cached = chunk.usage.prompt_tokens_details?.cached_tokens ?? 0;
        const ct = chunk.usage.completion_tokens ?? 0;
        yield {
          type: "usage",
          usage: { promptTokens: pt, cachedTokens: cached, completionTokens: ct, costUsd: costFor(key, pt, cached, ct) },
        };
      }
    }
  }
  yield finish();
}

/* ---------- proving the models answer ---------- */

export type Probe = { id: string; ok: boolean; error?: string };

/**
 * One-token completion against a model id. Only /api/health?probe=1 calls this:
 * it spends a request, but it is the only way to know a free slug is still
 * being served rather than merely listed.
 */
async function tryModel(id: string, key: string, provider: Provider): Promise<Probe> {
  try {
    const res = await fetch(PROVIDERS[provider].url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
        "User-Agent": APP_UA,
        ...(provider === "openrouter" ? { "HTTP-Referer": "https://game9k.vercel.app", "X-Title": "Game9K" } : {}),
      },
      body: JSON.stringify({ model: id, max_tokens: 1, messages: [{ role: "user", content: "hi" }] }),
      signal: AbortSignal.timeout(25_000),
    });
    if (res.ok) return { id, ok: true };
    return { id, ok: false, error: `${res.status} ${(await res.text().catch(() => "")).slice(0, 160)}` };
  } catch (e) {
    return { id, ok: false, error: String(e).slice(0, 160) };
  }
}

/**
 * Try the models this build would use, then a few the catalog advertises at
 * price 0, so a retired slug shows up as a 404 with a working replacement named
 * beside it instead of surfacing as a broken answer.
 */
export async function probeModels(): Promise<{ provider: Provider | null; configured: Probe[]; catalogFree: Probe[] }> {
  const house = houseKey();
  if (!house) return { provider: null, configured: [], catalogFree: [] };

  const configured: Probe[] = [];
  for (const k of FALLBACKS) {
    const id = idFor(MODELS[k] as ModelEntry, house.provider);
    if (id) configured.push(await tryModel(id, house.key, house.provider));
  }

  const catalogFree: Probe[] = [];
  if (house.provider === "openrouter" && !configured.some((c) => c.ok)) {
    try {
      const res = await fetch(PROVIDERS.openrouter.url_models, {
        headers: { Authorization: `Bearer ${house.key}`, "User-Agent": APP_UA },
        signal: AbortSignal.timeout(25_000),
      });
      const j = (await res.json()) as { data?: { id: string; pricing?: { prompt?: string } }[] };
      const free = (j.data ?? [])
        .filter((m) => m.pricing && Number(m.pricing.prompt) === 0)
        .slice(0, 6)
        .map((m) => m.id);
      for (const id of free) catalogFree.push(await tryModel(id, house.key, house.provider));
    } catch {
      /* the catalog is best effort */
    }
  }
  return { provider: house.provider, configured, catalogFree };
}

/** Non-streaming JSON completion, for structured output like the brief. */
export async function completeJSON<T>(req: {
  messages: ChatMessage[];
  model: ModelKey;
  apiKey?: string;
  maxTokens?: number;
  signal?: AbortSignal;
  /** Let the model reason before it answers, for checking a text against itself. Its thinking spends from maxTokens. */
  thinking?: boolean;
}): Promise<{ ok: true; data: T; usage: Usage } | { ok: false; error: string; refused?: boolean; busy?: boolean; code?: "need_key" }> {
  const model: ModelEntry = MODELS[req.model];
  const own = req.apiKey?.trim();
  const house = houseKey();
  const provider: Provider = own ? providerFor(own) : house?.provider ?? "openrouter";
  const apiKey = own || house?.key;
  if (!apiKey) return { ok: false, error: "No API key. Set OPENROUTER_API_KEY (free) or TOGETHER_API_KEY, or add your own key." };

  const id = idFor(model, provider);
  if (!id) return { ok: false, error: `${model.label} is only on OpenRouter. Set OPENROUTER_API_KEY to use it.` };

  let res: Response;
  try {
    res = await fetch(PROVIDERS[provider].url, {
      method: "POST",
      signal: req.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "User-Agent": APP_UA,
        ...(provider === "openrouter" ? { "HTTP-Referer": "https://game9k.vercel.app", "X-Title": "Game9K" } : {}),
      },
      body: JSON.stringify({
        model: id,
        temperature: 0.3,
        max_tokens: req.maxTokens ?? 1400,
        ...(provider === "together" ? { chat_template_kwargs: { enable_thinking: Boolean(req.thinking) } } : {}),
        response_format: { type: "json_object" },
        messages: req.messages,
      }),
    });
  } catch (e) {
    return { ok: false, error: `Could not reach ${PROVIDERS[provider].label}: ${String(e)}`, refused: !req.signal?.aborted };
  }
  const body = await res.text();
  if (!res.ok) {
    const { text, ...flags } = refusal(res.status, body, provider, !own);
    return { ok: false, error: text, ...flags };
  }

  try {
    const j = JSON.parse(body) as {
      choices?: { message?: { content?: string } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } };
    };
    const raw = j.choices?.[0]?.message?.content ?? "";
    const jsonText = raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1);
    const data = JSON.parse(jsonText) as T;
    const pt = j.usage?.prompt_tokens ?? 0;
    const cached = j.usage?.prompt_tokens_details?.cached_tokens ?? 0;
    const ct = j.usage?.completion_tokens ?? 0;
    return { ok: true, data, usage: { promptTokens: pt, cachedTokens: cached, completionTokens: ct, costUsd: costFor(req.model, pt, cached, ct) } };
  } catch {
    return { ok: false, error: "The model returned something that was not valid JSON. Try again." };
  }
}
