import { secret } from "encore.dev/config";
import { withPromptCache } from "./storybook/prompt-cache";

const openRouterApiKey = secret("OpenRouterAPIKey");

export const DEFAULT_OPENROUTER_STORY_MODEL = "moonshotai/kimi-k2.6";
export const OPENROUTER_CHAT_COMPLETIONS_URL = "https://openrouter.ai/api/v1/chat/completions";

type OpenRouterPricing = {
  inputCostPer1M: number;
  outputCostPer1M: number;
};

// Verified against the live OpenRouter /api/v1/models catalog on 2026-07-09.
// Several entries had drifted significantly from OpenRouter's actual current
// pricing (e.g. kimi-k2.6 output was hardcoded at $0.45/1M vs the real
// $3.41/1M — a 7.6x understatement that skewed every cost comparison and
// model recommendation made from tracked story costs).
//
// This table is now only a FALLBACK. Every call requests `usage: {include:true}`
// and the provider-reported `usage.cost` (see extractOpenRouterCostUSD) is what
// the cost ledger records — that number is authoritative and already accounts
// for promotions, provider routing and cache discounts. The table is used only
// when a response omits the cost field. Re-verify periodically anyway; a stale
// fallback silently distorts any run where the field is missing.
const OPENROUTER_MODEL_PRICING: Record<string, OpenRouterPricing> = {
  "moonshotai/kimi-k2.6": { inputCostPer1M: 0.65, outputCostPer1M: 3.41 },
  "~moonshotai/kimi-latest": { inputCostPer1M: 0.65, outputCostPer1M: 3.41 },
  "aion-labs/aion-3.0-mini": { inputCostPer1M: 0.7, outputCostPer1M: 1.4 },
  "moonshotai/kimi-k2.5": { inputCostPer1M: 0.375, outputCostPer1M: 2.025 },
  "aion-labs/aion-3.0": { inputCostPer1M: 3.0, outputCostPer1M: 6.0 },
  "minimax/minimax-m2.7": { inputCostPer1M: 0.24, outputCostPer1M: 0.96 },
  "qwen/qwen3.6-flash": { inputCostPer1M: 0.1875, outputCostPer1M: 1.125 },
  "x-ai/grok-4.3": { inputCostPer1M: 1.25, outputCostPer1M: 2.5 },
  "openrouter/owl-alpha": { inputCostPer1M: 0, outputCostPer1M: 0 },
  "x-ai/grok-4.5": { inputCostPer1M: 2.0, outputCostPer1M: 6.0 },
  "google/gemini-3.5-flash": { inputCostPer1M: 1.5, outputCostPer1M: 9.0 },
  "google/gemini-3.6-flash": { inputCostPer1M: 1.5, outputCostPer1M: 7.5 },
  "google/gemini-3.5-flash-lite": { inputCostPer1M: 0.3, outputCostPer1M: 2.5 },
  "google/gemini-3.1-flash-lite": { inputCostPer1M: 0.25, outputCostPer1M: 1.5 },
  "google/gemini-3.1-flash-lite-preview": { inputCostPer1M: 0.25, outputCostPer1M: 1.5 },
  "~google/gemini-pro-latest": { inputCostPer1M: 2.0, outputCostPer1M: 12.0 },
  "~google/gemini-flash-latest": { inputCostPer1M: 1.5, outputCostPer1M: 9.0 },
  "~anthropic/claude-sonnet-latest": { inputCostPer1M: 2.0, outputCostPer1M: 10.0 },
  "~openai/gpt-mini-latest": { inputCostPer1M: 0.75, outputCostPer1M: 4.5 },
  "openai/gpt-5.4-mini": { inputCostPer1M: 0.75, outputCostPer1M: 4.5 },
  "~openai/gpt-5.4-mini": { inputCostPer1M: 0.75, outputCostPer1M: 4.5 },
  "openai/gpt-5.4-nano": { inputCostPer1M: 0.2, outputCostPer1M: 1.25 },
  "~openai/gpt-5.4-nano": { inputCostPer1M: 0.2, outputCostPer1M: 1.25 },
  "deepseek/deepseek-v4-pro": { inputCostPer1M: 0.435, outputCostPer1M: 0.87 },
  "deepseek/deepseek-v4-flash": { inputCostPer1M: 0.09, outputCostPer1M: 0.18 },
  "qwen/qwen3.6-max-preview": { inputCostPer1M: 1.04, outputCostPer1M: 6.24 },
  "qwen/qwen3.7-max": { inputCostPer1M: 1.25, outputCostPer1M: 3.75 },
  "qwen/qwen3.7-plus": { inputCostPer1M: 0.32, outputCostPer1M: 1.28 },
  "minimax/minimax-m3": { inputCostPer1M: 0.3, outputCostPer1M: 1.2 },
  "z-ai/glm-5.2": { inputCostPer1M: 0.65, outputCostPer1M: 2.04 },
  "z-ai/glm-5.3": { inputCostPer1M: 1.4, outputCostPer1M: 4.4 },
  "z-ai/glm-5.3-flash": { inputCostPer1M: 0.15, outputCostPer1M: 0.5 },
  "qwen/qwen3.8-flash": { inputCostPer1M: 0.15, outputCostPer1M: 0.47 },
  "qwen/qwen3.8-max-0902": { inputCostPer1M: 2.0, outputCostPer1M: 6.0 },
  "deepseek/deepseek-v4.1-flash": { inputCostPer1M: 0.02, outputCostPer1M: 0.6 },
  "xiaomi/mimo-v2.6-pro": { inputCostPer1M: 0.43, outputCostPer1M: 0.87 },
  // List price after the 2026-07-31 cut (was $1.00/$6.00). OpenRouter is
  // additionally running a temporary 50% promo on top of this, i.e. real spend
  // is currently ~$0.10/$0.60 — deliberately NOT encoded here: the promo
  // expires without notice and would then understate every cost by 2x. The
  // promo price is captured automatically via the reported usage.cost.
  "openai/gpt-5.6-luna": { inputCostPer1M: 0.2, outputCostPer1M: 1.2 },
  // GPT-6 Luna, released 2026-09-22. List price from the live OpenRouter
  // catalog on 2026-09-25 — half of gpt-5.6-luna. Pro is the same model with
  // reasoning.mode=pro, at the same token price.
  "openai/gpt-6-luna": { inputCostPer1M: 0.1, outputCostPer1M: 0.5 },
  // Haiku 5.5's standard rate for requests up to 100k input tokens (2026-10-28).
  "anthropic/claude-haiku-5.5": { inputCostPer1M: 0.1, outputCostPer1M: 0.5 },
  // Default critic of the Bilderbuch-Modus (storybook-v2). Catalog 2026-09-25.
  "anthropic/claude-sonnet-5": { inputCostPer1M: 2.0, outputCostPer1M: 10.0 },
  // Default critic of the Bilderbuch-Modus since 2026-09-28. Catalog price.
  "google/gemini-3.8-flash": { inputCostPer1M: 0.75, outputCostPer1M: 3.75 },
  "moonshotai/kimi-k3": { inputCostPer1M: 3.0, outputCostPer1M: 15.0 },
  "aion-labs/aion-3.5": { inputCostPer1M: 3.0, outputCostPer1M: 6.0 },
  "aion-labs/aion-3.5-mini": { inputCostPer1M: 0.7, outputCostPer1M: 1.4 },
  "openai/gpt-6-sol": { inputCostPer1M: 2.0, outputCostPer1M: 10.0 },
  "openai/gpt-6-sol-pro": { inputCostPer1M: 2.0, outputCostPer1M: 10.0 },
  "openai/gpt-6.1-sol": { inputCostPer1M: 2.0, outputCostPer1M: 10.0 },
  "openai/gpt-6.1-sol-pro": { inputCostPer1M: 2.0, outputCostPer1M: 10.0 },
  // Writer of the Figurenwelt since 2026-12-04. Catalog 2026-12-04; no flex endpoint on OpenRouter yet.
  "openai/gpt-6.2-sol": { inputCostPer1M: 2.0, outputCostPer1M: 10.0 },
  "openai/gpt-6.2-sol-pro": { inputCostPer1M: 2.0, outputCostPer1M: 10.0 },
  "anthropic/claude-sonnet-5.5": { inputCostPer1M: 2.0, outputCostPer1M: 10.0 },
  "openai/gpt-6-luna-pro": { inputCostPer1M: 0.1, outputCostPer1M: 0.5 },
  "openai/gpt-5.6-terra": { inputCostPer1M: 2.5, outputCostPer1M: 15.0 },
};

export interface OpenRouterChatCompletionResult {
  data: any;
  request: any;
  model: string;
}

/**
 * Identifies OpenRouter's spend-cap response without exposing its raw payload
 * (which can contain the API-key management URL) to an end user.
 */
export function isOpenRouterCreditLimitError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error || "");
  return (
    /^OpenRouter API error 402:/i.test(message) &&
    /(more credits|fewer max_tokens|can only afford|monthly limit)/i.test(message)
  );
}

type OpenRouterReasoningOptions = {
  effort?: "none" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max";
  max_tokens?: number;
  exclude?: boolean;
  enabled?: boolean;
};

export type OpenRouterTool = {
  type: "function";
  function: {
    name: string;
    description?: string;
    parameters: Record<string, unknown>;
  };
};

export function normalizeOpenRouterModel(model?: string | null): string {
  const normalized = String(model || "").trim();
  return normalized.length > 0 ? normalized : DEFAULT_OPENROUTER_STORY_MODEL;
}

export function isOpenRouterModelId(model?: string | null): boolean {
  const normalized = String(model || "").trim();
  return normalized.includes("/") || normalized.startsWith("~");
}

export function getOpenRouterModelPricing(model?: string | null, promptTokens?: number): OpenRouterPricing {
  const normalized = normalizeOpenRouterModel(model);
  // The entire request is billed at the long-context rate above 100k input tokens.
  if (normalized === "anthropic/claude-haiku-5.5" && (promptTokens ?? 0) > 100_000) {
    return { inputCostPer1M: 0.5, outputCostPer1M: 2.5 };
  }
  return OPENROUTER_MODEL_PRICING[normalized] || {
    inputCostPer1M: 0.75,
    outputCostPer1M: 3.5,
  };
}

/**
 * Provider-reported cost of a single OpenRouter chat completion, in USD.
 *
 * Returned only when the request asked for usage accounting (`usage.include`).
 * This is the authoritative number — it reflects the price actually charged,
 * including promotions and whichever upstream provider OpenRouter routed to,
 * so it is preferred over OPENROUTER_MODEL_PRICING wherever both are available.
 *
 * Returns undefined when the field is absent (older responses, streaming edge
 * cases, provider gaps) so callers can fall back to the price table rather than
 * booking a bogus $0.
 */
export function extractOpenRouterCostUSD(data: any): number | undefined {
  const cost = Number(data?.usage?.cost);
  if (!Number.isFinite(cost) || cost < 0) return undefined;
  return cost;
}

/**
 * Splits the reported cost across input/output proportionally to the table's
 * price ratio. OpenRouter reports one total, but the cost ledger tracks input
 * and output separately; without a split the per-stage input/output columns
 * would read 0 while the totals were correct.
 */
export function splitOpenRouterCostUSD(
  totalCostUSD: number,
  model: string,
  promptTokens: number,
  completionTokens: number,
): { inputCostUSD: number; outputCostUSD: number } {
  const pricing = getOpenRouterModelPricing(model, promptTokens);
  const inputWeight = Math.max(0, promptTokens) * pricing.inputCostPer1M;
  const outputWeight = Math.max(0, completionTokens) * pricing.outputCostPer1M;
  const totalWeight = inputWeight + outputWeight;
  if (totalWeight <= 0) {
    return { inputCostUSD: round6(totalCostUSD), outputCostUSD: 0 };
  }
  const inputCostUSD = round6((totalCostUSD * inputWeight) / totalWeight);
  return {
    inputCostUSD,
    outputCostUSD: round6(totalCostUSD - inputCostUSD),
  };
}

function round6(value: number): number {
  return Number(value.toFixed(6));
}

export function resolveOpenRouterApiKey(): string | null {
  const fromEnv =
    process.env.ENCORE_SECRET_OPENROUTERAPIKEY ||
    process.env.OPENROUTER_API_KEY ||
    process.env.OpenRouterAPIKey;

  if (fromEnv && fromEnv.trim().length > 0) {
    return fromEnv.trim();
  }

  try {
    const key = openRouterApiKey();
    if (key && key.trim().length > 0) {
      return key.trim();
    }
  } catch {
    // Secret may not exist in local/dev environments. The caller throws a clearer error.
  }

  return null;
}

export function isOpenRouterConfigured(): boolean {
  return Boolean(resolveOpenRouterApiKey());
}

export async function callOpenRouterChatCompletion(input: {
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  model: string;
  responseFormat?: "json_object" | "text";
  maxTokens?: number;
  temperature?: number;
  seed?: number;
  signal?: AbortSignal;
  reasoning?: OpenRouterReasoningOptions | false;
  includeReasoning?: boolean;
  tools?: readonly OpenRouterTool[];
  toolChoice?: "auto" | "none" | "required";
  /**
   * Optional: attach images to the FINAL user message for vision-capable
   * models (Gemini, GPT-4V, Claude 3, etc.). When set, the last user
   * message is upgraded to the multimodal content-parts shape per
   * OpenAI / OpenRouter spec.
   */
  imageInputs?: string[];
  /**
   * "flex": half price, about twice as slow and refusable under load (probe 2026-10-16:
   * Sol, Luna and Gemini 3.8 Flash all served on flex). Billing follows the tier that served.
   */
  serviceTier?: "flex";
  /** The pipeline stage, which decides what of the prompt is cached (./storybook/prompt-cache.ts). */
  cacheStage?: string;
}): Promise<OpenRouterChatCompletionResult> {
  const apiKey = resolveOpenRouterApiKey();
  if (!apiKey) {
    throw new Error(
      "OpenRouter API key not configured. Set OPENROUTER_API_KEY or ENCORE_SECRET_OPENROUTERAPIKEY."
    );
  }

  const model = normalizeOpenRouterModel(input.model);

  // Multimodal upgrade: if imageInputs are present, rewrite the last user
  // message as content-parts array. Other messages stay as plain strings.
  let outgoingMessages: any[] = input.messages;
  if (input.imageInputs && input.imageInputs.length > 0) {
    outgoingMessages = input.messages.map((m, idx) => {
      const isLastUser = idx === input.messages.length - 1 && m.role === "user";
      if (!isLastUser) return m;
      const parts: any[] = [{ type: "text", text: m.content }];
      for (const url of input.imageInputs!) {
        parts.push({ type: "image_url", image_url: { url } });
      }
      return { role: m.role, content: parts };
    });
  }

  const payload: any = {
    model,
    messages: outgoingMessages,
    max_tokens: input.maxTokens ?? 2000,
    // Ask OpenRouter to report what the call actually cost. Without this the
    // response carries token counts only and every cost figure has to be
    // re-derived from the hardcoded price table above — which silently drifts
    // whenever OpenRouter changes prices or runs a promotion.
    usage: { include: true },
  };

  if (input.responseFormat === "json_object") {
    payload.response_format = { type: "json_object" };
  }

  if (input.serviceTier) {
    payload.service_tier = input.serviceTier;
  }

  if (input.tools && input.tools.length > 0) {
    payload.tools = input.tools;
    payload.tool_choice = input.toolChoice || "auto";
  }

  if (input.reasoning !== false) {
    const reasoning = { ...(input.reasoning || { exclude: true }) };
    if (input.includeReasoning !== true && typeof reasoning.exclude !== "boolean") {
      reasoning.exclude = true;
    }
    if (Object.keys(reasoning).length > 0) {
      payload.reasoning = reasoning;
    }
    if (input.includeReasoning === false || reasoning.exclude === true) {
      payload.include_reasoning = false;
    }
  }

  // Gemini 3.5 Flash-Lite no longer accepts sampling parameters in Google's API.
  // Omit temperature here too, so OpenRouter provider routing cannot surface a 400.
  if (typeof input.temperature === "number" && model !== "google/gemini-3.5-flash-lite") {
    payload.temperature = input.temperature;
  }

  if (typeof input.seed === "number") {
    payload.seed = input.seed;
  }

  const send = async (body: any) => {
    const response = await fetch(OPENROUTER_CHAT_COMPLETIONS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "HTTP-Referer": process.env.OPENROUTER_SITE_URL || "https://www.talea.website",
        "X-OpenRouter-Title": process.env.OPENROUTER_APP_TITLE || "Talea Storytelling Platform",
      },
      body: JSON.stringify(body),
      signal: input.signal,
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`OpenRouter API error ${response.status}: ${errorText}`);
    }

    return response.json();
  };

  try {
    return { data: await send(input.cacheStage ? withPromptCache(payload, input.cacheStage) : payload), request: payload, model };
  } catch (err) {
    // Some models (notably the gpt-5 reasoning family) reject an explicit
    // `temperature`. The blanket omission above only covers one hardcoded
    // model id, so a newly routed model would otherwise 400 on EVERY call and
    // take the whole pipeline down. Retry once without the parameter — the
    // affected models pin temperature internally anyway, so nothing is lost.
    if (payload.temperature === undefined || !isUnsupportedTemperatureError(err)) throw err;
    const { temperature, ...withoutTemperature } = payload;
    console.warn(
      `[openrouter-generation] model ${model} rejected an explicit temperature — retrying without it`
    );
    return { data: await send(withoutTemperature), request: withoutTemperature, model };
  }
}

/** True for the 400 a model returns when it does not accept `temperature`. */
function isUnsupportedTemperatureError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error || "");
  if (!/^OpenRouter API error 400:/i.test(message)) return false;
  return /temperature/i.test(message);
}
