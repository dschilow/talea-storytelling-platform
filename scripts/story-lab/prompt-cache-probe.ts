/**
 * Does the writer's rule text come back from the cache for the next family? Two different briefs (Nora and Ben,
 * Alexander and Adrian) go out as the production one-shot request, cut off after a few tokens (≈ 1.5 ¢ in all).
 *
 *   bun --env-file=.env.local run scripts/story-lab/prompt-cache-probe.ts [--model openai/gpt-6.1-sol] [--standard]
 */
import { buildBrief } from '../../backend/story/storybook/context';
import { withPromptCache } from '../../backend/story/storybook/prompt-cache';
import { episodeBudget } from '../../backend/story/episode/craft';
import { oneShotSystemPrompt, oneShotUserPrompt } from '../../backend/story/episode/prompts';
import { FAMILIES, scenarioById } from './scenarios';

const args = process.argv.slice(2);
const model = args.includes('--model') ? args[args.indexOf('--model') + 1] : 'openai/gpt-6.1-sol';
const systems: string[] = [];
for (const id of ['folge-maerchen-noraben', 'folge-magie-alexadrian', 'folge-abenteuer-noraben']) {
  const s = scenarioById(id);
  const heroes = FAMILIES[s.family] as any;
  const brief = buildBrief({ config: { avatarIds: heroes.map((h: any) => h.id), storybookMode: true, genre: s.genre, setting: s.setting, ageGroup: s.ageGroup, length: s.length, language: 'de', humorLevel: s.humorLevel, suspenseLevel: s.suspenseLevel } as any, band: '6-8', budget: episodeBudget(s.length, '6-8'), heroes, candidates: [], artifacts: [], seed: `cache-${id}` });
  const system = oneShotSystemPrompt(brief);
  systems.push(system);
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(withPromptCache({ model, max_tokens: 64, ...(args.includes('--standard') ? {} : { service_tier: 'flex' }), reasoning: { effort: 'low', exclude: true }, usage: { include: true }, messages: [{ role: 'system', content: system }, { role: 'user', content: oneShotUserPrompt(brief) }] }, 'episode-oneshot')) });
  const data: any = await response.json();
  console.log(id, response.status, data.provider, JSON.stringify(data.error || { prompt: data.usage?.prompt_tokens, details: data.usage?.prompt_tokens_details, cents: +(data.usage?.cost * 100).toFixed(3) }));
}
console.log('same rules for every family:', new Set(systems).size === 1, systems[0].length, 'characters');
