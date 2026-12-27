/**
 * Model calls for the writer benchmark: OpenRouter (API key), Codex CLI (ChatGPT subscription) and Claude Code CLI
 * (Claude subscription, never an API key). Each CLI turn runs isolated in its own folder, with the given system prompt
 * replacing the agent's own instructions and without tools. Subscription calls report a list-price equivalent.
 */
import { readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { extractStorybookChoiceContent } from '../../backend/story/storybook/llm-guards';

export type BenchProvider = 'openrouter' | 'codex' | 'claude';
export interface BenchCall { system: string; user: string; model: string; effort: string; json: boolean; maxTokens?: number; timeoutMs?: number; reasoning?: unknown }
export interface BenchResult { text: string; modelUsed: string; usage: { prompt: number; completion: number; total: number; costUSD: number }; durationMs: number; finishReason?: string }

export const CODEX_BIN = process.env.CODEX_BIN || 'C:/Program Files/WindowsApps/OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0/app/resources/codex.exe';
/** The extension updates itself and deletes old versions: a fixed path made every Haiku and Opus call fail silently (2026-12-27). */
export const CLAUDE_BIN = process.env.CLAUDE_BIN || process.env.CLAUDE_CODE_EXECPATH || 'claude';
/**
 * Codex otherwise lists every installed skill (kids-book-writer, llm-writing …) and Sol read four SKILL.md files before
 * writing (first trial 2026-12-04, discarded). Skills, shell, plugins, apps and MCP stay off; what remains is Codex's
 * own agent-role note and tool schemas: measured 7,450 input tokens for a 15-token prompt.
 */
const CODEX_ISOLATION = ['-c', 'personality="none"', '-c', 'include_permissions_instructions=false', '-c', 'skills.include_instructions=false', '-c', 'mcp_servers={}',
  ...['shell_tool', 'skill_search', 'plugins', 'apps', 'multi_agent', 'image_generation', 'browser_use', 'browser_use_external', 'computer_use', 'hooks', 'goals', 'tool_suggest', 'sleep_tool', 'in_app_browser', 'skill_mcp_dependency_install', 'remote_plugin', 'code_mode_host'].flatMap(f => ['--disable', f])];
/**
 * `mcp_servers={}` merges into the user's config instead of replacing it, so every configured MCP server still started;
 * when the Railway server wanted a fresh login (2026-12-04 19:19) every lab call failed. Each server named in the user's
 * Codex config is switched off for these calls only (names read, nothing else; the config itself stays untouched).
 */
const CODEX_MCP_OFF = (() => {
  try {
    const config = readFileSync(join(process.env.CODEX_HOME || join(homedir(), '.codex'), 'config.toml'), 'utf8');
    const names = [...new Set([...config.matchAll(/^\[mcp_servers\.([A-Za-z0-9_-]+)\]\s*$/gm)].map(m => m[1]))];
    return names.flatMap(name => ['-c', `mcp_servers.${name}.enabled=false`]);
  } catch { return []; }
})();
const CODEX_INPUT_OVERHEAD = 7_435;
/** OpenRouter list prices (USD per million tokens, 2026-12-04) for the list-price equivalent of subscription runs. */
const LIST_PRICE: Record<string, [number, number]> = { 'gpt-6.2-sol': [2, 10], 'gpt-6.1-sol': [2, 10], 'claude-opus-5-5': [4, 20], 'claude-sonnet-5-5': [2, 10] };
const price = (model: string, input: number, output: number) => { const [i, o] = LIST_PRICE[model] || [0, 0]; return (input * i + output * o) / 1e6; };

export async function callOpenRouter(call: BenchCall): Promise<BenchResult> {
  const key = process.env.OPENROUTER_API_KEY || process.env.OpenRouterAPIKey;
  if (!key) throw new Error('No OpenRouter key available.');
  const started = Date.now();
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(Math.max(call.timeoutMs || 180000, 420000)),
    body: JSON.stringify({ model: call.model, max_tokens: call.maxTokens || 16000, reasoning: call.reasoning ?? { effort: call.effort, exclude: true }, usage: { include: true }, ...(call.json ? { response_format: { type: 'json_object' } } : {}),
      messages: [{ role: 'system', content: call.system }, { role: 'user', content: call.user }] }),
  });
  const data: any = await response.json();
  if (!response.ok) throw new Error(`Model request failed: HTTP ${response.status}, ${data?.error?.code || ''} ${String(data?.error?.message || '').slice(0, 200)}`);
  const choice = data.choices?.[0];
  const text = extractStorybookChoiceContent(choice);
  return { text, modelUsed: data.model || call.model, usage: { prompt: data.usage?.prompt_tokens || 0, completion: data.usage?.completion_tokens || 0, total: data.usage?.total_tokens || 0, costUSD: data.usage?.cost || 0 }, durationMs: Date.now() - started, finishReason: choice?.finish_reason };
}

/** One Codex or Claude Code turn in `work` (created), logs kept there. */
export async function callSubscription(provider: 'codex' | 'claude', call: BenchCall, work: string): Promise<BenchResult> {
  await mkdir(work, { recursive: true });
  const systemFile = join(work, 'system.md');
  await writeFile(systemFile, call.system);
  const user = call.json ? `${call.user}\n\nAntworte ausschließlich mit dem geforderten JSON-Objekt, ohne Markdown-Zaun und ohne Text davor oder danach.` : call.user;
  const effort = call.effort && call.effort !== 'none' ? call.effort : 'low';
  const started = Date.now();
  const limit = call.timeoutMs ? Math.max(call.timeoutMs, 20 * 60_000) : 20 * 60_000;
  if (provider === 'codex') {
    const answer = join(work, 'answer.txt');
    const proc = Bun.spawn([CODEX_BIN, 'exec', '--json', '-m', call.model, '-c', `model_reasoning_effort="${effort}"`, '-c', `model_instructions_file='${systemFile.replace(/\\/g, '/')}'`, ...CODEX_ISOLATION, ...CODEX_MCP_OFF,
      '--sandbox', 'read-only', '--skip-git-repo-check', '--ephemeral', '--ignore-rules', '-C', work, '-o', answer, '-'], { cwd: work, stdin: new TextEncoder().encode(user), stdout: 'pipe', stderr: 'pipe' });
    const timer = setTimeout(() => proc.kill(), limit);
    const [stdout, stderr, exit] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
    clearTimeout(timer);
    await writeFile(join(work, 'events.jsonl'), stdout); await writeFile(join(work, 'stderr.txt'), stderr);
    if (exit !== 0) throw new Error(`codex exec failed (${exit}): ${(stderr || stdout).slice(-400)}`);
    const text = await readFile(answer, 'utf8').catch(() => '');
    const events = stdout.split(/\r?\n/).filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } });
    const done = events.findLast(e => e?.type === 'turn.completed');
    // Any tool use means the answer was not written from the prompt alone: logged, and the call fails.
    const tools = events.filter(e => e?.type === 'item.completed' && !['agent_message', 'error', 'reasoning'].includes(e.item?.type));
    if (tools.length) throw new Error(`codex used ${tools.length} tool(s): ${tools.map(t => t.item?.type).join(', ')}`);
    const u = done?.usage || {};
    const input = Math.max(0, (u.input_tokens || 0) - CODEX_INPUT_OVERHEAD), output = (u.output_tokens || 0) + (u.reasoning_output_tokens || 0);
    if (!text.trim()) throw new Error('Incomplete model response (empty).');
    return { text, modelUsed: `${call.model} (codex)`, usage: { prompt: input, completion: output, total: input + output, costUSD: price(call.model, input, output) }, durationMs: Date.now() - started };
  }
  const env = { ...process.env } as Record<string, string | undefined>;
  delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN; delete env.ANTHROPIC_BASE_URL;
  env.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC = '1';
  const proc = Bun.spawn([CLAUDE_BIN, '-p', '--model', call.model, '--effort', effort, '--tools', '', '--strict-mcp-config', '--no-session-persistence', '--setting-sources', '', '--disable-slash-commands', '--exclude-dynamic-system-prompt-sections', '--output-format', 'json', '--system-prompt-file', systemFile],
    { cwd: work, env: env as Record<string, string>, stdin: new TextEncoder().encode(user), stdout: 'pipe', stderr: 'pipe' });
  const timer = setTimeout(() => proc.kill(), limit);
  const [stdout, stderr, exit] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
  clearTimeout(timer);
  await writeFile(join(work, 'result.json'), stdout); await writeFile(join(work, 'stderr.txt'), stderr);
  let envelope: any; try { envelope = JSON.parse(stdout); } catch { throw new Error(`claude -p returned no JSON (${exit}): ${stderr.slice(-400)}`); }
  if (exit !== 0 || envelope.is_error) throw new Error(`claude -p failed (${exit}): ${String(envelope.result || stderr).slice(0, 400)}`);
  const m: any = Object.values(envelope.modelUsage || {})[0] || {};
  const input = (m.inputTokens || 0) + (m.cacheReadInputTokens || 0) + (m.cacheCreationInputTokens || 0);
  const text = envelope.result || '';
  if (!text.trim()) throw new Error('Incomplete model response (empty).');
  // List price without the subscription's cache bonus, so it matches what one API call would cost.
  return { text, modelUsed: Object.keys(envelope.modelUsage || {})[0] || call.model, usage: { prompt: input, completion: m.outputTokens || 0, total: input + (m.outputTokens || 0), costUSD: price(call.model, input, m.outputTokens || 0) }, durationMs: Date.now() - started };
}
