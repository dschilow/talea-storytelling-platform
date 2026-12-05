// @ts-ignore Bun test helpers are runtime-only in Encore.
import { describe, expect, test } from 'bun:test';
import { buildBrief } from '../storybook/context';
import { CostLedger, type LlmRequest } from '../storybook/llm';
import { continuityFindings } from './continuity';
import type { SeriesEditorialIssue } from './editorial';
import { runCharacterSeriesTextEngine } from './engine';
import { SERIES_MODELS, seriesBudget } from './authoring';
import bibles from './series-bibles.json';

const source = 'Hinter Adrian blieben zwei lange Sockenenden liegen. Der Graf lag auf dem Boden. Dann sah der Graf seine umgestülpten Socken auf dem Boden liegen.';
const isLiteral = (quote: string) => source.includes(quote);
const finding = (quote: string, problem = 'Die Socken gehörten Adrian.') => ({ quote, problem, change: 'Adrians Socken.' });

describe('continuity read', () => {
  test('keeps literally quoted findings as minor continuity issues', () => {
    const found = continuityFindings({ issues: [{ severity: 'major', ...finding('Dann sah der Graf seine umgestülpten Socken auf dem Boden liegen.') }] }, isLiteral, []);
    expect(found).toEqual([{ severity: 'minor', kind: 'continuity', quote: 'Dann sah der Graf seine umgestülpten Socken auf dem Boden liegen.', problem: 'Die Socken gehörten Adrian.', change: 'Adrians Socken.' }]);
  });

  test('drops invented quotes, empty fields and passages the editor already found', () => {
    const editorial: SeriesEditorialIssue[] = [{ severity: 'minor', quote: 'Der Graf lag auf dem Boden.', problem: 'x', change: 'y' }];
    const found = continuityFindings({ issues: [finding('Das steht nicht im Text.'), finding('Der Graf lag auf dem Boden.'), { quote: 'Hinter Adrian blieben zwei lange Sockenenden liegen.', problem: '', change: 'z' }] }, isLiteral, editorial);
    expect(found).toEqual([]);
  });

  test('fills up to three findings beside the editor and never repeats a passage', () => {
    const quotes = ['Hinter Adrian blieben zwei lange Sockenenden liegen.', 'Hinter Adrian blieben zwei lange Sockenenden liegen.', 'Der Graf lag auf dem Boden.', 'Dann sah der Graf seine umgestülpten Socken auf dem Boden liegen.'];
    expect(continuityFindings({ issues: quotes.map((quote) => finding(quote)) }, isLiteral, []).map((issue) => issue.quote)).toEqual([quotes[0], quotes[2], quotes[3]]);
    const two: SeriesEditorialIssue[] = [{ severity: 'major', quote: '', problem: 'a', change: 'b' }, { severity: 'minor', quote: 'Etwas anderes.', problem: 'c', change: 'd' }];
    expect(continuityFindings({ issues: quotes.map((quote) => finding(quote)) }, isLiteral, two)).toHaveLength(1);
  });

  test('an unreadable answer adds nothing', () => {
    expect(continuityFindings(null, isLiteral, [])).toEqual([]);
    expect(continuityFindings({ issues: 'none' }, isLiteral, [])).toEqual([]);
  });
});

const bible = bibles.find(b => b.id === 'funkelflug')!;
const seriesBrief = () => {
  const b = buildBrief({ config: { avatarIds: ['kid'], genre: 'adventure', setting: 'mountain', ageGroup: '6-8', length: 'short', complexity: 'medium', avatarIsHero: false },
    band: '6-8', budget: { ...seriesBudget('short', '6-8'), pages: 2, totalWordsMin: 10, totalWordsMax: 5000 },
    heroes: [{ id: 'kid', name: 'Nora' }], candidates: [{ id: bible.characterId, name: 'Funkelflug', species: 'dragon', whoTheyAre: 'Drache', personality: [], speechStyle: [], canLead: true }], artifacts: [], seed: 'continuity' });
  b.characterSeries = { bible, logs: [] };
  return b;
};
const reply = (text: string) => ({ text, modelUsed: 'test', usage: { prompt: 1, completion: 1, total: 2, costUSD: 0 }, durationMs: 0 });
const prose = `FIGUR: Funkelflug | pool | ${bible.characterId} | companion
TITEL: Der Glockenhof
BESCHREIBUNG: Ein Abenteuer am Berg.
IDEE: Gemeinsam die Glocke erreichen.
REGEL: Funkelflug fliegt nicht.
FUNDSTÜCK: kein
KAPITEL 1: Der Hof
Funkelflug stellte den Becher ab. Nora nahm ihn vom Tisch.

Alexander zeigte auf das geschlossene Hofenster.
KAPITEL 2: Der Weg
Nora trug den Becher zur Glocke. Funkelflug zog am Seil.

Der Weg war wieder offen, und beide gingen zusammen weiter.`;

describe('continuity read in the Figurenabenteuer', () => {
  test('a contradiction only the ledger read finds gets one repair, and staying minor it never fails the story', async () => {
    for (const recheckFinds of [false, true]) {
      const calls: LlmRequest[] = [];
      const finding = { quote: 'Funkelflug zog am Seil.', problem: 'Das Seil kam vorher nie vor.', change: 'Das Seil an der Glocke zeigen.' };
      const after = 'Funkelflug zog am Glockenseil.';
      const result = await runCharacterSeriesTextEngine({ brief: seriesBrief(), models: SERIES_MODELS, ledger: new CostLedger(), options: { continuityRead: true }, llm: async r => {
        calls.push(r);
        if (r.stage === 'series-author') return reply(prose);
        if (r.stage === 'series-continuity-read') return reply(JSON.stringify({ issues: [finding] }));
        if (r.stage === 'series-editorial-review') return reply('{"issues":[]}');
        if (r.stage === 'series-local-repair') return reply(JSON.stringify({ edits: [{ chapter: 2, before: finding.quote, after }] }));
        expect(r.stage).toBe('series-editorial-recheck');
        return reply(JSON.stringify({ issues: recheckFinds ? [{ severity: 'major', ...finding, quote: after }] : [] }));
      } });
      expect(calls.map(c => c.stage)).toEqual(['series-author', 'series-continuity-read', 'series-editorial-review', 'series-local-repair', 'series-editorial-recheck']);
      expect(calls[3].user).toContain(finding.problem);
      expect(calls[4].user).toContain('RECHECK FOCUS');
      // A rejected repair keeps the previous text; a major the recheck raises about the repaired line goes with it.
      expect(result.pages[1].content).toContain(recheckFinds ? finding.quote : after);
    }
  });

  test('without the option there is no continuity read', async () => {
    const stages: string[] = [];
    await runCharacterSeriesTextEngine({ brief: seriesBrief(), models: SERIES_MODELS, ledger: new CostLedger(), llm: async r => {
      stages.push(r.stage);
      return reply(r.stage === 'series-author' ? prose : '{"issues":[]}');
    } });
    expect(stages).toEqual(['series-author', 'series-editorial-review']);
  });
});
