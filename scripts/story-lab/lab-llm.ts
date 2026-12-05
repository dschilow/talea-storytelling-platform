/**
 * Story lab transport: every model call of the two customer lanes runs on the family's own quotas, never on OpenRouter
 * (its monthly budget also pays production).
 *
 *   openai/gpt-6.x-sol      → Codex CLI (ChatGPT subscription); on a usage limit the same call on api.openai.com
 *                              with OPENAI_API_KEY (the user's own key, billed per token)
 *   anthropic/claude-*      → Claude Code CLI (Claude subscription, never an API key)
 *
 * CLI turns run in a temp folder OUTSIDE the repository: inside it Codex adds the repo's AGENTS.md (≈ 5k tokens of
 * developer notes) to the writer's context. Every request and answer is written next to the story.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { callSubscription, type BenchCall, type BenchResult } from '../character-series/bench-llm';
import type { LlmCallResult, LlmRequest, StorybookLlm } from '../../backend/story/storybook/llm';

export const LAB_CLI_ROOT = process.env.STORY_LAB_CLI_ROOT || join(tmpdir(), 'talea-story-lab-cli');
const LIMIT = /usage limit|rate limit|try again at|insufficient_quota|\b429\b/i;

/** Codex accepts the model ids without the provider prefix; Claude Code its own ids. */
export function routeModel(model: string): { provider: 'codex' | 'claude'; model: string } {
  const bare = model.replace(/^(openai|anthropic)\//, '');
  if (/^gpt-/.test(bare)) return { provider: 'codex', model: bare };
  if (/^claude-/.test(bare)) return { provider: 'claude', model: bare.replace(/(\d)\.(\d)/g, '$1-$2') };
  throw new Error(`The story lab has no own-quota route for ${model} (OpenRouter is not used here).`);
}

let openAiFallbacks = 0;
export const openAiFallbackCount = () => openAiFallbacks;

async function callOpenAiDirect(call: BenchCall): Promise<BenchResult> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error('Codex limit reached and OPENAI_API_KEY is missing.');
  const started = Date.now();
  const effort = call.effort === 'xhigh' || call.effort === 'max' ? 'high' : call.effort === 'none' ? 'low' : call.effort;
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(Math.max(call.timeoutMs || 0, 600_000)),
    body: JSON.stringify({ model: call.model, max_completion_tokens: Math.max(call.maxTokens || 16000, 16000), ...(effort ? { reasoning_effort: effort } : {}),
      ...(call.json ? { response_format: { type: 'json_object' } } : {}),
      messages: [{ role: 'system', content: call.json && !/json/i.test(call.system + call.user) ? call.system + '\nAnswer with one JSON object.' : call.system }, { role: 'user', content: call.user }] }),
  });
  const raw = await response.text();
  if (!response.ok) throw new Error(`OpenAI ${response.status}: ${raw.slice(0, 300)}`);
  const data = JSON.parse(raw);
  const usage = data.usage || {};
  const prompt = Number(usage.prompt_tokens) || 0, cached = Number(usage.prompt_tokens_details?.cached_tokens) || 0, completion = Number(usage.completion_tokens) || 0;
  const text = String(data.choices?.[0]?.message?.content || '');
  if (!text.trim()) throw new Error(`OpenAI empty answer (${data.choices?.[0]?.finish_reason}).`);
  return { text, modelUsed: `${data.model || call.model} (openai-api)`, usage: { prompt, completion, total: prompt + completion, costUSD: ((prompt - cached) * 2 + cached * 0.2 + completion * 10) / 1e6 }, durationMs: Date.now() - started, finishReason: data.choices?.[0]?.finish_reason };
}

/** One call on the own quotas; Codex limits fall back to the OpenAI API, short infrastructure blips are retried once. */
export async function labCall(call: BenchCall & { model: string }, label: string): Promise<BenchResult> {
  const route = routeModel(call.model);
  const routed = { ...call, model: route.model };
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    const work = join(LAB_CLI_ROOT, `${label.replace(/[^a-z0-9-]+/gi, '_').slice(0, 80)}-${randomBytes(3).toString('hex')}`);
    try {
      return await callSubscription(route.provider, routed, work);
    } catch (error) {
      last = error;
      const message = String((error as Error)?.message || error);
      if (route.provider === 'codex' && LIMIT.test(message) && process.env.STORY_LAB_NO_API !== '1') {
        openAiFallbacks++;
        console.warn(`[lab] Codex limit (${message.slice(0, 120)}) → OpenAI API for ${label}`);
        return callOpenAiDirect(routed);
      }
      // A tool call or an empty answer is the model's, not the line's: once more; anything else after a pause.
      await new Promise(done => setTimeout(done, 5_000 * (attempt + 1)));
    }
  }
  throw last;
}

/** The engines' port: every request and answer lands in `out`, numbered. */
export function createLabLlm(out: string, prefix = ''): StorybookLlm & { calls: () => Array<{ stage: string; model: string; seconds: number; costUSD: number; prompt: number; completion: number }> } {
  let count = 0;
  const calls: Array<{ stage: string; model: string; seconds: number; costUSD: number; prompt: number; completion: number }> = [];
  const llm = (async (request: LlmRequest): Promise<LlmCallResult> => {
    const name = `${prefix}${String(++count).padStart(2, '0')}-${request.stage}`;
    await mkdir(out, { recursive: true });
    const { imageInputs, ...metadata } = request;
    if (imageInputs?.length) throw new Error('The story lab tests text only.');
    await writeFile(join(out, `${name}.request.json`), JSON.stringify(metadata, null, 2));
    const result = await labCall({ system: request.system, user: request.user, model: request.model, effort: request.effort || 'low', json: request.json, maxTokens: request.maxTokens, timeoutMs: request.timeoutMs }, name);
    await writeFile(join(out, `${name}.response.json`), JSON.stringify(result, null, 2));
    calls.push({ stage: request.stage, model: result.modelUsed, seconds: Math.round(result.durationMs / 1000), costUSD: result.usage.costUSD, prompt: result.usage.prompt, completion: result.usage.completion });
    console.log(`  ${name} · ${result.modelUsed} · ${Math.round(result.durationMs / 1000)} s`);
    return { text: result.text, modelUsed: result.modelUsed, usage: result.usage, durationMs: result.durationMs, finishReason: result.finishReason };
  }) as StorybookLlm & { calls: () => typeof calls };
  llm.calls = () => calls;
  return llm;
}
