/**
 * Prompt caching for the two customer lanes (2026-12-27).
 *
 * OpenAI bills every prompt of GPT-5.6 and later at 1.25 × the input price because it writes the whole prompt into its
 * cache by itself, and reads it back at 0.05–0.1 ×. A cached prompt only pays when the SAME beginning is sent again; the
 * automatic cache ends at the end of the prompt, which is the family's own brief, so it practically never did: in the
 * nine pilots of 2026-11-04 one writer call out of nine found its prompt (2.0 ¢ instead of 2.9 ¢, a repeat of itself).
 *
 * The rules of the writer and of the picture check are the same for every family. They get an explicit breakpoint at
 * the end of the system message, so the next story (or the next of a story's fourteen picture checks) reads them back.
 * One-off prompts switch the cache off and pay the plain input price. The answer does not depend on either.
 *
 * Docs: https://openrouter.ai/docs/guides/best-practices/prompt-caching (explicit prompt caching, disabling it).
 */
import { createHash } from "node:crypto";

export type PromptCacheMode = "system" | "none";
export type PromptCacheTtl = "30m" | "12h";

/** Rules shared by all stories: the writer of both lanes and the picture check. */
const SHARED_RULES = /^(?:episode-oneshot|series-author|series-image-qa)(?:-|$)/;
/** Sent once per story, or with rules too short to matter. */
const ONE_OFF = /^(?:guest-portrait-check|series-visual-reference-plan|series-picture-|series-image-rewrite|series-local-repair|episode-local-repair)/;
/** OpenAI caches nothing below 1,024 tokens (≈ 4 characters per token in these English rules). */
const MIN_SHARED_CHARS = 4600;

/** Undefined = leave the provider's own behaviour (every other pipeline). TALEA_PROMPT_CACHE=off restores it here too. */
export function promptCacheMode(stage: string, system: string, setting = process.env.TALEA_PROMPT_CACHE): PromptCacheMode | undefined {
  if (setting === "off") return undefined;
  if (SHARED_RULES.test(stage)) return system.length >= MIN_SHARED_CHARS ? "system" : "none";
  return ONE_OFF.test(stage) ? "none" : undefined;
}

/**
 * How long the writer's rules stay cached. 30 minutes: a write costs 1.25 ×, so it is never dearer than the automatic
 * cache. TALEA_PROMPT_CACHE_TTL=12h: a write costs 2.5 × and pays from the third story within twelve hours on.
 */
export function promptCacheTtl(stage: string, setting = process.env.TALEA_PROMPT_CACHE_TTL): PromptCacheTtl {
  return setting === "12h" && !stage.startsWith("series-image-qa") ? "12h" : "30m";
}

/** Adds the cache fields to a chat completion body; other models than OpenAI's GPT-5.6 and later stay untouched. */
export function withPromptCache<T extends { model: string; messages: Array<{ role: string; content: unknown }> }>(body: T, stage: string): T {
  if (!/^openai\/gpt-(?:5\.[6-9]|[6-9])/.test(body.model)) return body;
  const first = body.messages[0];
  if (first?.role !== "system" || typeof first.content !== "string") return body;
  const mode = promptCacheMode(stage, first.content);
  if (!mode) return body;
  if (mode === "none") return { ...body, prompt_cache_options: { mode: "explicit" } };
  const rules = first.content;
  return {
    ...body,
    messages: [{ ...first, content: [{ type: "text", text: rules, prompt_cache_breakpoint: { mode: "explicit" } }] }, ...body.messages.slice(1)],
    prompt_cache_options: { mode: "explicit", ttl: promptCacheTtl(stage) },
    // Requests with the same rules go to the same machine; the key holds a hash of the rules, nothing about the family.
    prompt_cache_key: `talea-${createHash("sha256").update(rules).digest("hex").slice(0, 24)}`,
  };
}
