// @ts-ignore Bun test helpers are runtime-only in the Encore project.
import { describe, expect, test } from 'bun:test';
import { applyChapterEdits, runCharacterSeriesTextEngine, seriesLlmBudget } from './engine';
import { seriesAuthoring, seriesBudget, SERIES_MODELS, SERIES_IMAGE_REVIEW_MODEL, SERIES_IMAGE_REVIEW_FALLBACK_MODEL, SERIES_IMAGE_REVIEW_EFFORT, SERIES_PICTURE_DIRECTION_MODEL, SERIES_POLICY } from './authoring';
import { SERIES_NARRATIVES } from './narrative';
import { withSeriesContext, seriesPrompt } from './core';
import { directSeriesPictures, generateSeriesImages, readSeriesShotRewrite, seriesRewrittenPrompt, validateSeriesShots, seriesPicturePasses, seriesPaintableMoment, seriesReferenceRegions, seriesFigureKind, seriesStyleGuide, reachableStyleReference } from './pictures';
import { readSeriesQa } from './quality';
import { SERIES_EDITORIAL_CRAFT } from './editorial';
import { StorybookSafetyBlock } from '../storybook/llm-guards';
import { isPublishable } from '../storybook/images';
import { IdentityReferenceError } from '../image-reference-sprite';
import { CostLedger, withServiceTier, type StorybookLlm } from '../storybook/llm';
import { buildBrief } from '../storybook/context';
import type { VisualEntity } from '../storybook/illustration-stage';
import bibles from './series-bibles.json';
import { storyImageStyleProfile, TALEA_IMAGE_STYLE } from '../../ai/image-style';

const bible = bibles.find(b => b.id === 'funkelflug')!;
const brief = () => {
  const b = buildBrief({ config: { avatarIds: ['kid'], genre: 'adventure', setting: 'mountain', ageGroup: '6-8', length: 'short', complexity: 'medium', avatarIsHero: false }, band: '6-8', budget: { ...seriesBudget('short', '6-8'), pages: 2, totalWordsMin: 10, totalWordsMax: 5000 }, heroes: [{ id: 'kid', name: 'Nora', description: 'neugierig' }], candidates: [{ id: bible.characterId, name: 'Funkelflug', species: 'dragon', whoTheyAre: 'ein kleiner Drache', personality: [], speechStyle: [], canLead: true }], artifacts: [], seed: 'series-regression' });
  b.characterSeries = { bible, logs: [] };
  return b;
};
const text = `FIGUR: Funkelflug | pool | ${bible.characterId} | companion\nTITEL: Die alte Glocke\nBESCHREIBUNG: Eine Einladung.\nIDEE: Funkelflug entdeckt die Wegewarte.\nREGEL: Kleine Flügel tragen ihn nicht.\nFUNDSTÜCK: kein\nKAPITEL 1: Am Berg\nFunkelflug stellte seinen Becher ab. Nora hielt ihn schon fest.\n\nDer Drache sprang über die Wurzel und landete im Gras. Die Glocke schlug dreimal.\nKAPITEL 2: Die Warte\nFunkelflug zeigte Nora den Bodengang. Gemeinsam prüften sie den Ausgang.\n\nDann klingelte oben etwas, obwohl niemand das Seil berührte. Der Drache steckte seine Nase durch die Tür.`;
const response = (value: string) => ({ text: value, modelUsed: 'test', usage: { prompt: 1, completion: 1, total: 2, costUSD: 0 }, durationMs: 0 });

describe('Figurenserien revision 2', () => {
  test('the writing contract prioritises the promised payoff, natural rhythm and distinct voices', () => {
    const author = seriesAuthoring(brief());
    expect(author.system).toContain('Earn the original promise');
    expect(author.system).toContain('not stage directions');
    expect(author.system).toContain('End on the strongest callback');
    expect(author.system).toContain("one avatar's practical observation");
    expect(author.system).toContain('not the same confession');
    expect(author.system).not.toContain('average ~7');
    expect(author.user()).toContain('ending fulfils the opening task and title');
  });
  test('the existing editorial pass checks craft, and a repair is rechecked without a new minor-handover hunt', async () => {
    let firstUser = '', recheckUser = '';
    const quoted = 'Funkelflug stellte seinen Becher ab. Nora hielt ihn schon fest.';
    const llm: StorybookLlm = async r => {
      if (r.stage === 'series-author') return response(text);
      if (r.stage === 'series-editorial-review') {
        firstUser = r.user;
        return response(JSON.stringify({ issues: [{ severity: 'minor', kind: 'craft', quote: quoted,
          problem: 'Die Figuren führen nur eine Tätigkeit aus.', change: 'Eine kurze eigensinnige Reaktion statt Erklärung.' }] }));
      }
      if (r.stage === 'series-local-repair') return response(JSON.stringify({ edits: [{ chapter: 1, before: quoted, after: 'Funkelflug stellte seinen Becher ab. Nora fing ihn auf. „Der fliegt besser als du.“' }] }));
      recheckUser = r.user;
      return response('{"issues":[]}');
    };
    const result = await runCharacterSeriesTextEngine({ brief: brief(), llm, models: SERIES_MODELS, ledger: new CostLedger() });
    expect(firstUser).toContain(SERIES_EDITORIAL_CRAFT);
    expect(firstUser).toContain('ordinary sequential actions');
    expect(recheckUser).toContain('RECHECK FOCUS');
    expect(recheckUser).toContain('do not open a new round');
    expect(result.pages[0].content).toContain('Der fliegt besser als du.');
  });
  test('an evidenced child-comprehension problem reaches the writer and the repaired story is reviewed again', async () => {
    const unclear = '„Schöpfbucht und Steinbucht“, las Nora. „Das Schöpfhaus hat den Steg. Das Steinlager die Steinhaufen.“';
    const clearer = 'Nora sah das Haus mit der roten Fahne. „Dort wartet das Geburtstagskind!“';
    const draft = text.replace('Funkelflug zeigte Nora den Bodengang.', unclear);
    const stages: string[] = [];
    const llm: StorybookLlm = async r => {
      stages.push(r.stage);
      if (r.stage === 'series-author') {
        expect(r.system).toContain('who wants what, why it matters to someone, and what goes wrong');
        return response(draft);
      }
      if (r.stage === 'series-editorial-review') {
        expect(r.user).toContain('CHILD READER TEST');
        expect(r.user).toContain('Without using the series contract');
        return response(JSON.stringify({ issues: [{ severity: 'major', kind: 'craft', quote: unclear,
          problem: 'Ähnliche Orte und Fachwörter verdecken das Ziel.', change: 'Das Ziel mit einem sichtbaren Merkmal und seinem Grund benennen.' }] }));
      }
      if (r.stage === 'series-local-repair') {
        expect(r.user).toContain(unclear);
        return response(JSON.stringify({ edits: [{ chapter: 2, before: unclear, after: clearer }] }));
      }
      expect(r.stage).toBe('series-editorial-recheck');
      expect(r.user).toContain(clearer);
      return response('{"issues":[]}');
    };
    const result = await runCharacterSeriesTextEngine({ brief: brief(), llm, models: SERIES_MODELS, ledger: new CostLedger() });
    expect(stages).toEqual(['series-author', 'series-editorial-review', 'series-local-repair', 'series-editorial-recheck']);
    expect(result.pages[1].content).toContain(clearer);
    expect(result.pages[1].content).not.toContain(unclear);
    expect(result.chosen).toBe('revision');
  });
  test('a major child-comprehension issue that survives both repairs does not pass', async () => {
    const unclear = 'Funkelflug zeigte Nora den Bodengang.';
    const issue = { severity: 'major', kind: 'craft', quote: unclear,
      problem: 'Das Ziel und der Weg dorthin bleiben unverständlich.', change: 'Den Weg kindgerecht erklären.' };
    const llm: StorybookLlm = async r => {
      if (r.stage === 'series-author') return response(text);
      if (r.stage.startsWith('series-local-repair')) return response(JSON.stringify({ edits: [{ chapter: 2, before: unclear, after: unclear }] }));
      return response(JSON.stringify({ issues: [issue] }));
    };
    await expect(runCharacterSeriesTextEngine({ brief: brief(), llm, models: SERIES_MODELS, ledger: new CostLedger() }))
      .rejects.toThrow('noch einen belegten Fehler');
  });
  test('Sol writes, Haiku reviews the text, Luna plans and reviews pictures with the bounded Gemini fallback', () => {
    expect(SERIES_MODELS).toEqual({ writer: 'openai/gpt-6.2-sol', support: 'anthropic/claude-haiku-5.5', critic: 'anthropic/claude-haiku-5.5' });
    expect(SERIES_PICTURE_DIRECTION_MODEL).toBe('openai/gpt-6-luna');
    expect(SERIES_IMAGE_REVIEW_MODEL).toBe('openai/gpt-6-luna');
    expect(SERIES_IMAGE_REVIEW_FALLBACK_MODEL).toBe('google/gemini-3.8-flash');
    expect(SERIES_IMAGE_REVIEW_FALLBACK_MODEL).not.toBe(SERIES_IMAGE_REVIEW_MODEL);
    expect(SERIES_IMAGE_REVIEW_EFFORT).toBe('medium');
  });
  test('every catalogue world has its own arrival, encounter, motor and four developed arcs', () => {
    for (const b of bibles) {
      const n = SERIES_NARRATIVES[b.id];
      expect(n).toBeDefined();
      expect(n.origin.arrival.length).toBeGreaterThan(80);
      expect(n.origin.encounter.length).toBeGreaterThan(80);
      expect(n.arcs).toHaveLength(4);
      expect(n.arcs.every(a => a.possibilities.length >= 3)).toBe(true);
    }
    const a = seriesAuthoring(brief());
    expect(a.system).toContain('BEFORE the first cooperative task');
    expect(a.user()).toContain('AVATAR ARRIVAL');
    expect(a.user()).toContain('FIRST ENCOUNTER');
  });
  test('a missing arrival triggers one local correction and recheck, preserving other chapters', async () => {
    const calls: string[] = [];
    let criticSystem = '';
    let criticTokens = 0;
    const llm: StorybookLlm = async r => {
      calls.push(r.stage);
      if (r.stage === 'series-author') return response(text);
      if (r.stage === 'series-editorial-review') { criticSystem = r.system; criticTokens = r.maxTokens; return response(JSON.stringify({ issues: [{ severity: 'major', quote: '', problem: 'Die Kinder sind ohne Begegnung da.', change: 'Den Weg und die erste Begegnung erzählen.' }] })); }
      if (r.stage === 'series-local-repair') return response(JSON.stringify({ edits: [{ chapter: 1, before: 'Funkelflug stellte seinen Becher ab. Nora hielt ihn schon fest.', after: 'Funkelflug übte allein. Nora kam vom Weg herauf, weil sie eine Glocke gehört hatte. „Wer bist du?“, fragte sie. „Funkelflug“, sagte der Drache. Nora stellte sich vor. Erst dann fing sie seinen fallenden Becher.' }] }));
      return response('{"issues":[]}');
    };
    const result = await runCharacterSeriesTextEngine({ brief: brief(), llm, models: SERIES_MODELS, ledger: new CostLedger() });
    expect(calls).toEqual(['series-author', 'series-editorial-review', 'series-local-repair', 'series-editorial-recheck']);
    // Story ff6eff04: „Und meine Idee trägt deinen Fisch“ credited Alexander with Adrian's idea and passed the critic.
    expect(criticSystem).toContain('Attribution stays true');
    expect(criticSystem).toContain('„ihre“ can be plural');
    expect(criticTokens).toBe(16000);
    expect(criticSystem).toContain('running gag');
    expect(result.pages[0].content).toContain('Nora kam vom Weg');
    expect(result.pages[1].content).toContain('Gemeinsam prüften sie den Ausgang.');
    expect(result.textQuality?.status).toBe('passed');
  });
  test('unsupported findings are dropped without paying for a rewrite or failing the story', async () => {
    const calls: string[] = [], logged: string[] = [];
    const llm: StorybookLlm = async r => { calls.push(r.stage); return response(r.stage === 'series-author' ? text : '{"issues":[{"severity":"major","quote":"Ein nicht vorhandener Satz.","problem":"Fehler","change":"Ändern"}]}'); };
    const result = await runCharacterSeriesTextEngine({ brief: brief(), llm, models: SERIES_MODELS, ledger: new CostLedger(), observe: stage => { logged.push(stage); } });
    expect(calls).toHaveLength(2);
    expect(logged).toContain('series-editorial-review-unsupported');
    expect(result.chosen).toBe('draft');
  });
  test('a quote shortened with an ellipsis is evidence when its pieces stand in the text in order', async () => {
    const calls: string[] = [];
    const quote = 'Funkelflug zeigte Nora den Bodengang. … Der Drache steckte seine Nase durch die Tür.';
    const llm: StorybookLlm = async r => {
      calls.push(r.stage);
      if (r.stage === 'series-author') return response(text);
      if (r.stage === 'series-editorial-review') return response(JSON.stringify({ issues: [{ severity: 'minor', quote, problem: 'Der Weg zur Tür fehlt.', change: 'Den Weg zeigen.' }] }));
      if (r.stage === 'series-local-repair') return response(JSON.stringify({ edits: [{ chapter: 2, before: 'Der Drache steckte seine Nase durch die Tür.', after: 'Der Drache lief zur Tür und steckte seine Nase hindurch.' }] }));
      return response('{"issues":[]}');
    };
    const result = await runCharacterSeriesTextEngine({ brief: brief(), llm, models: SERIES_MODELS, ledger: new CostLedger() });
    expect(calls).toContain('series-local-repair');
    expect(result.pages[1].content).toContain('Der Drache lief zur Tür');
  });
  test('a literal 42-word continuity quote across adjacent paragraphs remains actionable', async () => {
    const first = 'Funkelflug stellte seinen Becher ab. Nora hielt ihn schon fest.';
    const quote = 'Mara prüfte den niedrigen Gang von der Wiesenseite. Nora hielt den Spiegel hinein. Das Sonnenlicht wanderte bis unter den Korb.\n\nBen blieb neben Funkelflug am Eingang. Er legte den breiten Trageriemen um dessen Bauch. Mara prüfte den Sitz und blieb dicht dabei.';
    const amended = quote.replace('Ben blieb neben', 'Mara ging zum Eingang zurück. Ben blieb neben');
    const manuscript = text.replace(first, `${first}\n\n${quote}`);
    const llm: StorybookLlm = async r => {
      if (r.stage === 'series-author') return response(manuscript);
      if (r.stage === 'series-editorial-review') return response(JSON.stringify({ issues: [{ severity: 'minor', quote, problem: 'Maras Rückweg zum Eingang fehlt.', change: 'Den Rückweg zeigen.' }] }));
      if (r.stage === 'series-local-repair') return response(JSON.stringify({ edits: [{ chapter: 1, before: quote, after: amended }] }));
      return response('{"issues":[]}');
    };
    expect(quote.split(/\s+/).length).toBe(42);
    const result = await runCharacterSeriesTextEngine({ brief: brief(), llm, models: SERIES_MODELS, ledger: new CostLedger() });
    expect(result.pages[0].content).toContain('Mara ging zum Eingang zurück.');
    expect(result.chosen).toBe('revision');
  });
  test('an evidenced minor prop jump gets one local repair instead of being knowingly published', async () => {
    const calls: string[] = [];
    const before = 'Funkelflug stellte seinen Becher ab. Nora hielt ihn schon fest.';
    const after = 'Funkelflug stellte seinen Becher ab. Nora nahm ihn vom Tisch und hielt ihn fest.';
    const llm: StorybookLlm = async r => {
      calls.push(r.stage);
      if (r.stage === 'series-author') return response(text);
      if (r.stage === 'series-editorial-review') return response(JSON.stringify({ issues: [{ severity: 'minor', quote: before, problem: 'Der Becher wechselt ohne Handlung in Noras Hand.', change: 'Nora nimmt den Becher vom Tisch.' }] }));
      if (r.stage === 'series-local-repair') {
        expect(r.user).toContain('Der Becher wechselt ohne Handlung');
        return response(JSON.stringify({ edits: [{ chapter: 1, before, after }] }));
      }
      return response('{"issues":[]}');
    };
    const result = await runCharacterSeriesTextEngine({ brief: brief(), llm, models: SERIES_MODELS, ledger: new CostLedger() });
    expect(calls).toEqual(['series-author', 'series-editorial-review', 'series-local-repair', 'series-editorial-recheck']);
    expect(result.pages[0].content).toContain(after);
    expect(result.pages[1].content).toContain('Gemeinsam prüften sie den Ausgang.');
    expect(result.chosen).toBe('revision');
  });
  test('a new minor continuity gap found on recheck gets one more verified local correction', async () => {
    const before = 'Funkelflug stellte seinen Becher ab. Nora hielt ihn schon fest.';
    const after = 'Funkelflug stellte seinen Becher ab. Nora nahm ihn vom Tisch und hielt ihn fest.';
    const secondBefore = 'Funkelflug zeigte Nora den Bodengang. Gemeinsam prüften sie den Ausgang.';
    const secondAfter = 'Funkelflug zeigte Nora den Bodengang. Nora nahm das Tuch vom Tisch. Gemeinsam prüften sie den Ausgang.';
    const stages: string[] = [];
    const llm: StorybookLlm = async r => {
      stages.push(r.stage);
      if (r.stage === 'series-author') return response(text);
      if (r.stage === 'series-editorial-review') return response(JSON.stringify({ issues: [{ severity: 'minor', quote: before, problem: 'Der Becher wechselt die Hand.', change: 'Nora nimmt ihn vom Tisch.' }] }));
      if (r.stage === 'series-local-repair') return response(JSON.stringify({ edits: [{ chapter: 1, before, after }] }));
      if (r.stage === 'series-editorial-recheck') return response(JSON.stringify({ issues: [{ severity: 'minor', quote: secondBefore, problem: 'Nora nimmt das Tuch nicht mit.', change: 'Sie nimmt es vom Tisch.' }] }));
      if (r.stage === 'series-local-repair-2') return response(JSON.stringify({ edits: [{ chapter: 2, before: secondBefore, after: secondAfter }] }));
      return response('{"issues":[]}');
    };
    const result = await runCharacterSeriesTextEngine({ brief: brief(), llm, models: SERIES_MODELS, ledger: new CostLedger() });
    expect(stages).toEqual(['series-author', 'series-editorial-review', 'series-local-repair', 'series-editorial-recheck', 'series-local-repair-2', 'series-editorial-recheck-2']);
    expect(result.pages[0].content).toContain(after);
    expect(result.pages[1].content).toContain(secondAfter);
    expect(result.textQuality?.issues).toEqual([]);
  });
  test('a repair whose recheck flags the repaired line is rolled back and no second round is paid (429dd9c9)', async () => {
    const before = 'Funkelflug stellte seinen Becher ab. Nora hielt ihn schon fest.';
    const after = 'Funkelflug stellte seinen Becher ab. Nora nahm ihn vom Tisch, weil der Becher sonst umgefallen wäre, und hielt ihn fest.';
    const stages: string[] = [];
    const llm: StorybookLlm = async r => {
      stages.push(r.stage);
      if (r.stage === 'series-author') return response(text);
      if (r.stage === 'series-editorial-review') return response(JSON.stringify({ issues: [{ severity: 'minor', quote: before, problem: 'Der Becher wechselt die Hand.', change: 'Nora nimmt ihn vom Tisch.' }] }));
      if (r.stage === 'series-local-repair') return response(JSON.stringify({ edits: [{ chapter: 1, before, after }] }));
      if (r.stage === 'series-editorial-recheck') return response(JSON.stringify({ issues: [{ severity: 'minor', quote: after, problem: 'Die Reparatur erklärt zu viel.', change: 'Kürzer.' }] }));
      return response('{"issues":[]}');
    };
    const result = await runCharacterSeriesTextEngine({ brief: brief(), llm, models: SERIES_MODELS, ledger: new CostLedger() });
    expect(stages).toEqual(['series-author', 'series-editorial-review', 'series-local-repair', 'series-editorial-recheck']);
    expect(result.pages[0].content).toContain(before);
    expect(result.pages[0].content).not.toContain(after);
    expect(result.chosen).toBe('draft');
    expect(result.textQuality?.issues).toEqual(['Der Becher wechselt die Hand.']);
  });
  test('an optional second correction rolls back if its recheck finds a major defect', async () => {
    const before = 'Funkelflug stellte seinen Becher ab. Nora hielt ihn schon fest.';
    const after = 'Funkelflug stellte seinen Becher ab. Nora nahm ihn vom Tisch und hielt ihn fest.';
    const secondBefore = 'Funkelflug zeigte Nora den Bodengang. Gemeinsam prüften sie den Ausgang.';
    const secondAfter = 'Funkelflug zeigte Nora den Bodengang. Nora verlor den Ausgang.';
    const llm: StorybookLlm = async r => {
      if (r.stage === 'series-author') return response(text);
      if (r.stage === 'series-editorial-review') return response(JSON.stringify({ issues: [{ severity: 'minor', quote: before, problem: 'Der Becher wechselt die Hand.', change: 'Nora nimmt ihn vom Tisch.' }] }));
      if (r.stage === 'series-local-repair') return response(JSON.stringify({ edits: [{ chapter: 1, before, after }] }));
      if (r.stage === 'series-editorial-recheck') return response(JSON.stringify({ issues: [{ severity: 'minor', quote: secondBefore, problem: 'Eine Handlung fehlt.', change: 'Den Übergang ergänzen.' }] }));
      if (r.stage === 'series-local-repair-2') return response(JSON.stringify({ edits: [{ chapter: 2, before: secondBefore, after: secondAfter }] }));
      return response(JSON.stringify({ issues: [{ severity: 'major', quote: secondAfter, problem: 'Der Ausgang geht verloren.', change: 'Den Ausgang behalten.' }] }));
    };
    const result = await runCharacterSeriesTextEngine({ brief: brief(), llm, models: SERIES_MODELS, ledger: new CostLedger() });
    expect(result.pages[1].content).toContain(secondBefore);
    expect(result.pages[1].content).not.toContain(secondAfter);
    expect(result.textQuality?.issues).toContain('Eine Handlung fehlt.');
  });
  test('an unavailable optional correction preserves the already checked story', async () => {
    const before = 'Funkelflug stellte seinen Becher ab. Nora hielt ihn schon fest.';
    const after = 'Funkelflug stellte seinen Becher ab. Nora nahm ihn vom Tisch und hielt ihn fest.';
    const second = 'Funkelflug zeigte Nora den Bodengang. Gemeinsam prüften sie den Ausgang.';
    const llm: StorybookLlm = async r => {
      if (r.stage === 'series-author') return response(text);
      if (r.stage === 'series-editorial-review') return response(JSON.stringify({ issues: [{ severity: 'minor', quote: before, problem: 'Der Becher wechselt die Hand.', change: 'Nora nimmt ihn vom Tisch.' }] }));
      if (r.stage === 'series-local-repair') return response(JSON.stringify({ edits: [{ chapter: 1, before, after }] }));
      if (r.stage === 'series-editorial-recheck') return response(JSON.stringify({ issues: [{ severity: 'minor', quote: second, problem: 'Ein Übergang fehlt.', change: 'Den Übergang ergänzen.' }] }));
      throw new Error('model unavailable');
    };
    const result = await runCharacterSeriesTextEngine({ brief: brief(), llm, models: SERIES_MODELS, ledger: new CostLedger() });
    expect(result.pages[0].content).toContain(after);
    expect(result.pages[1].content).toContain(second);
    expect(result.textQuality?.issues).toContain('Ein Übergang fehlt.');
  });
  test('local repair must identify one unique passage and stays bounded', () => {
    expect(() => applyChapterEdits([{ title: '', text: 'Dies ist ein langer Satz. Dies ist ein langer Satz.' }], [{ chapter: 1, before: 'Dies ist ein langer Satz.', after: 'Eine Änderung.' }])).toThrow();
    expect(() => applyChapterEdits([{ title: '', text: 'Ein anderer Absatz.' }], [{ chapter: 1, before: 'Ein fehlender Absatz.', after: 'Eine Änderung.' }])).toThrow();
  });
  test('request budget stops further calls after count or reported spend', async () => {
    let paid = 0;
    const bounded = seriesLlmBudget(async () => { paid++; return response('ok'); });
    const request: any = { model: 'test', stage: 'test' };
    for (let i = 0; i < SERIES_POLICY.maxLlmCalls; i++) await bounded(request);
    await expect(bounded(request)).rejects.toThrow('Kostenlimit');
    expect(paid).toBe(SERIES_POLICY.maxLlmCalls);
    const costly = seriesLlmBudget(async () => ({ ...response('ok'), usage: { prompt: 1, completion: 1, total: 2, costUSD: SERIES_POLICY.llmStopAfterUSD + 0.01 } }));
    await costly(request);
    await expect(costly(request)).rejects.toThrow('Kostenlimit');
  });
  test('parallel calls run at once but a burst never exceeds the call cap', async () => {
    let inFlight = 0, peak = 0, paid = 0;
    const bounded = seriesLlmBudget(async () => {
      inFlight++; peak = Math.max(peak, inFlight);
      await new Promise(resolve => setTimeout(resolve, 5));
      inFlight--; paid++;
      return response('ok');
    });
    const results = await Promise.allSettled(Array.from({ length: SERIES_POLICY.maxLlmCalls + 3 }, () => bounded({ model: 'test', stage: 'burst' } as any)));
    expect(peak).toBeGreaterThan(1);
    expect(paid).toBe(SERIES_POLICY.maxLlmCalls);
    expect(results.filter(r => r.status === 'rejected')).toHaveLength(3);
  });
  test('continuity contains only literal source paragraphs and shows the latest episode context', () => {
    const source = 'Nora kam mit Ben zum Berg.\n\nDas Brett versperrte den Tunnel.\n\nFunkelflug zog den Stift heraus.\n\nDanach aßen sie gemeinsam auf der Wiese.\n\nUnter dem Fenster hing eine zweite Schnur.';
    const log = withSeriesContext({ episode: 1, storyId: 'first', avatarIds: ['kid'], events: [{ fact: 'Durchgang', quote: 'Funkelflug zog den Stift heraus.' }], relationships: [], openThreads: [] }, source);
    expect(log.context?.every(p => source.includes(p))).toBe(true);
    expect(seriesPrompt(bible, [log], [{ id: 'kid', name: 'Nora' }])).toContain('Danach aßen sie gemeinsam auf der Wiese.');
    expect(log.context?.join('').length).toBeLessThanOrEqual(5000);
  });
  test('only a provably free empty answer gets one retry, paid failures stop immediately', async () => {
    let attempts = 0;
    const free = seriesLlmBudget(async () => { if (++attempts === 1) throw Object.assign(new Error('Empty'), { billed: { usage: { total: 0, costUSD: 0 } } }); return response('ok'); });
    expect((await free({ model: 'test' } as any)).text).toBe('ok');
    expect(attempts).toBe(2);
    attempts = 0;
    const paid = seriesLlmBudget(async () => { attempts++; throw Object.assign(new Error('Empty'), { billed: { usage: { total: 500, costUSD: 0.01 } } }); });
    await expect(paid({ model: 'test' } as any)).rejects.toThrow('Empty');
    expect(attempts).toBe(1);
  });
});

const entities: VisualEntity[] = [
  { id: 'lead', name: 'Funkelflug', kind: 'character', role: 'cast', species: 'dragon', isHuman: false, appearance: 'small golden dragon', forbidden: [], referenceUrl: 'https://example.test/dragon.webp' },
  { id: 'kid', name: 'Nora', kind: 'character', role: 'hero', species: 'human', isHuman: true, appearance: 'girl in red coat', forbidden: [], referenceUrl: 'https://example.test/nora.webp' },
];
const scene = 'Funkelflug at left pulls a bell rope while Nora at right catches the falling wooden handle, both looking at the rope in the mountain hut.';
const pages = [1, 2, 3].map(order => ({ order, title: 'Glocke', content: 'Ein Absatz.\n\nDie Glocke bewegte sich.\n\nDas Ende.', paragraphs: [] }));
const beat = (framing = 'wide') => ({ actorId: 'lead', action: 'pulls the bell rope down', result: 'the wooden handle swings toward Nora', framing });
const rawPlan = () => ({ cover: { onStage: ['lead'], visualBeat: beat(), scene }, pages: pages.map(p => ({ page: p.order, paragraph: 2, storyQuote: 'Die Glocke bewegte sich.', onStage: ['lead', 'kid'], visualBeat: beat(p.order === 2 ? 'close' : 'wide'), scene })) });
const imageReview = (stage: string, fields: Record<string, unknown> = {}) => response(JSON.stringify({ visibleIds: stage.includes('qa-0-') ? ['lead'] : ['lead', 'kid'], identityById: { lead: 1, kid: 1 }, posing: false, primaryActionClear: true, sceneMatch: 1, styleMatch: 1, defects: [], ...fields }));

describe('wizard image style across the complete series picture loop', () => {
  test('both selectable styles reach every cover and chapter with a separate style reference', async () => {
    for (const id of ['colored-pencil', 'painterly-adventure'] as const) {
      const drawings: any[] = [];
      const profile = storyImageStyleProfile(id)!;
      const result = await generateSeriesImages({ illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities,
        imageStyle: id, imageModel: 'runware:400@6', seed: 'style', visionModel: 'test', pageTexts: {}, styleReferenceCheck: async url => url,
        buildReference: async () => ({ urls: ['https://example.test/identities.jpg'], mode: 'sprite', subjects: [] }),
        provider: async r => { drawings.push(r); return { url: 'https://example.test/result.webp' }; },
        llm: async r => imageReview(r.stage),
      });
      expect(result.imagesGenerated).toBe(4);
      expect(drawings.some(r => r.page === 0)).toBe(true);
      expect(drawings.filter(r => r.page > 0)).toHaveLength(3);
      for (const drawing of drawings) {
        expect(drawing.imageStyle).toBe(id);
        expect(drawing.referenceImages).toEqual(['https://example.test/identities.jpg', profile.referenceUrl]);
        expect(drawing.prompt).toContain(profile.artDirection);
        expect(drawing.prompt).toContain('STYLE REFERENCE, image 2');
        expect(drawing.prompt).not.toContain(TALEA_IMAGE_STYLE);
        expect(drawing.prompt).not.toContain('Use the shared Talea Originals medium');
      }
    }
  });

  test('a targeted edit retains identity and style in their correct attachment positions', async () => {
    const drawings: any[] = [];
    await generateSeriesImages({ illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities,
      imageStyle: 'painterly-adventure', imageModel: 'runware:400@6', seed: 'style-edit', visionModel: 'test', pageTexts: {}, styleReferenceCheck: async url => url,
      buildReference: async () => ({ urls: ['https://example.test/identities.jpg'], mode: 'sprite', subjects: [] }),
      provider: async r => { drawings.push(r); return { url: `https://example.test/page-${r.page}.webp` }; },
      llm: async r => imageReview(r.stage, r.stage === 'series-image-qa-1-1' ? { defects: [{ kind: 'anatomy', detail: 'The child has three arms.', fix: 'Give the child two ordinary human arms.' }] } : {}),
      policy: { maxImageCalls: 8, imageRetries: 1, imageConcurrency: 1 },
    });
    const edit = drawings.find(r => r.logStage === 'series-image-edit');
    expect(edit).toBeDefined();
    expect(edit.referenceImages).toEqual(['https://example.test/page-1.webp', 'https://example.test/identities.jpg', storyImageStyleProfile('painterly-adventure')!.referenceUrl]);
    expect(edit.imageStyle).toBe('painterly-adventure');
    expect(edit.prompt).toContain('STYLE REFERENCE, image 3');
  });
});
// Two pictures per chapter: 16 paragraphs per chapter give two reading segments of eight; Pia acts in paragraph 13.
const segmentChapters = [1, 2, 3].map(order => ({ order, title: `Kapitel ${order}`, content: Array.from({ length: 16 }, (_, i) => `Absatz ${order}.${i + 1}: Funkelflug zog am Glockenseil${i === 12 ? ', und Pia hielt die Leine fest' : ''}, und Nora fing den Griff.`).join('\n\n'), paragraphs: [] }));
const segmentPlan = (lead: string, options: { coverKid?: boolean; guest?: string } = {}) => ({
  cover: { onStage: options.coverKid === false ? [lead] : [lead, 'kid'], visualBeat: { ...beat(), actorId: lead }, scene },
  pages: Array.from({ length: 6 }, (_, i) => {
    const chapter = Math.floor(i / 2) + 1, part = i % 2;
    return { page: i + 1, paragraph: 3, storyQuote: `Absatz ${chapter}.${part * 8 + 3}: Funkelflug zog am Glockenseil, und Nora fing den Griff.`, onStage: options.guest && i === 3 ? [lead, options.guest] : [lead, 'kid'], visualBeat: { ...beat(part ? 'close' : 'wide'), actorId: lead }, scene };
  }),
});

describe('series picture planning recovery after story 6f079b98', () => {
  test('unambiguous names, normal framing spellings and concise physical beats validate without a paid repair', () => {
    const raw = rawPlan();
    raw.pages[1].onStage = ['Funkelflug', 'Nora'];
    raw.pages[1].visualBeat = { actorId: ' Funkelflug ', action: 'pulls rope', result: 'bell tips', framing: ' CLOSE-UP SHOT ' };
    const plan = validateSeriesShots(raw, pages, entities, 'lead');
    expect(plan.pages[1].onStage).toEqual(['lead', 'kid']);
    expect(plan.pages[1]).toMatchObject({ visualBeat: { actorId: 'lead', action: 'pulls rope', result: 'bell tips', framing: 'close' } });
  });

  test('decimal-string page and paragraph numbers are normalized without accepting fractions or guesses', () => {
    const raw = rawPlan();
    const stringNumbers = { ...raw, pages: raw.pages.map(p => ({ ...p, page: String(p.page), paragraph: String(p.paragraph) })) };
    expect(validateSeriesShots(stringNumbers, pages, entities, 'lead').pages.map(p => p.page)).toEqual([1, 2, 3]);
    stringNumbers.pages[1].page = '2.5';
    expect(() => validateSeriesShots(stringNumbers, pages, entities, 'lead')).toThrow('Leseabschnitt');
  });

  test('ambiguous names and unknown reference identities are not guessed or dropped', () => {
    const raw = rawPlan();
    raw.pages[1].onStage = ['lead', 'Nora'];
    const figures = [...entities, { ...entities[1], id: 'other', name: 'Nora' }];
    expect(() => validateSeriesShots(raw, pages, figures, 'lead', { allowSceneFallback: true })).toThrow('Besetzung');
    raw.pages[1].onStage = ['lead', 'invented-child'];
    expect(() => validateSeriesShots(raw, pages, entities, 'lead', { allowSceneFallback: true })).toThrow('Besetzung');
  });

  test('a repeatedly malformed page-four beat keeps its grounded scene and still goes through image QA', async () => {
    const b = brief();
    const figures = entities.map(e => e.id === 'lead' ? { ...e, id: bible.characterId } : e);
    const original = segmentPlan(bible.characterId);
    const broken = { ...original, pages: original.pages.map(p => p.page === 4
      ? { ...p, visualBeat: { ...p.visualBeat, actorId: 'not-on-stage', action: 'agrees to wait', framing: 'portrait' } } : p) };
    const calls: string[] = [];
    const observed: Array<{ stage: string; payload: Record<string, unknown> }> = [];
    const direction = await directSeriesPictures({
      brief: b, model: 'test', title: 'Glocke', pages: segmentChapters, entities: figures,
      llm: async r => { calls.push(r.stage); return response(JSON.stringify(broken)); },
      observe: (stage, payload) => { observed.push({ stage, payload }); },
    });
    expect(calls).toEqual(['series-picture-direction', 'series-picture-plan-repair']);
    expect(observed[0]).toMatchObject({ stage: 'series-picture-plan-invalid', payload: { issues: [{ page: 4 }] } });
    expect(observed.at(-1)).toMatchObject({ stage: 'series-picture-plan-recovered', payload: { mode: 'source-grounded-scenes' } });
    const recovered = direction.illustrations.pages[3];
    expect(recovered.scene).toBe(original.pages[3].scene);
    expect(recovered.onStage).toEqual(original.pages[3].onStage);
    expect(recovered).not.toHaveProperty('visualBeat');
    expect(recovered).toMatchObject({ storyQuote: original.pages[3].storyQuote });
    expect(direction.director.repairReasons?.some(issue => issue.page === 4 && issue.errors.some(message => message.includes('visualBeat.actorId')))).toBe(true);

    const checked: string[] = [];
    const shots = [direction.illustrations.cover, ...direction.illustrations.pages];
    const images = await generateSeriesImages({
      illustrations: direction.illustrations, entities: figures, seed: 'recovered-plan',
      pageTexts: Object.fromEntries(direction.pages.map(p => [p.order, p.content])), visionModel: 'test',
      buildReference: async () => ({ urls: [], mode: 'none', subjects: [] }),
      provider: async r => {
        expect(r.prompt).toContain('bell rope');
        expect(r.prompt).not.toContain('undefined');
        return { url: `https://example.test/${r.page}.webp`, costUSD: 0.0025 };
      },
      llm: async r => {
        checked.push(r.stage);
        const page = Number(r.stage.match(/^series-image-qa-(\d+)-/)?.[1]);
        const ids = shots.find(s => s.page === page)!.onStage;
        return imageReview(r.stage, { visibleIds: ids, identityById: Object.fromEntries(ids.map(id => [id, 1])) });
      },
    });
    expect(images.imageCalls).toBe(7);
    expect(checked).toHaveLength(7);
    expect(images.imagesGenerated).toBe(7);
  });

  test('valid first-plan pages survive a repair that fixes page four but damages or omits other pages', async () => {
    const b = brief();
    const figures = entities.map(e => e.id === 'lead' ? { ...e, id: bible.characterId } : e);
    const good = segmentPlan(bible.characterId);
    const first = { ...good, pages: good.pages.map(p => p.page === 4 ? { ...p, visualBeat: { ...p.visualBeat, framing: 'bad' } } : p) };
    const repairedPage = { ...good.pages[3], scene: good.pages[3].scene + ' The bell tilts above them.' };
    for (const repaired of [
      { ...good, pages: good.pages.map(p => p.page === 4 ? repairedPage : p.page === 1 ? { ...p, onStage: ['invented-child'] } : p) },
      { pages: [repairedPage] },
    ]) {
      let count = 0;
      const direction = await directSeriesPictures({
        brief: b, model: 'test', title: 'Glocke', pages: segmentChapters, entities: figures,
        llm: async r => { count++; return response(JSON.stringify(r.stage === 'series-picture-direction' ? first : repaired)); },
      });
      expect(count).toBe(2);
      expect(direction.illustrations.pages[0].scene).toBe(good.pages[0].scene);
      expect(direction.illustrations.pages[3].scene).toBe(repairedPage.scene);
      expect(direction.illustrations.pages[3]).toHaveProperty('visualBeat');
      expect(direction.illustrations.pages).toHaveLength(6);
    }
  });

  test('source recovery never replaces valid repaired metadata with an earlier malformed beat', () => {
    const raw = rawPlan();
    const invalid = { ...raw.pages[1], visualBeat: { ...raw.pages[1].visualBeat, framing: 'bad' } };
    raw.pages = [raw.pages[0], invalid, raw.pages[1], raw.pages[2]];
    const plan = validateSeriesShots(raw, pages, entities, 'lead', { allowSceneFallback: true });
    expect(plan.pages[1]).toMatchObject({ visualBeat: { framing: 'close' } });
    expect(plan.pages[1]).not.toHaveProperty('planningRecovery');
  });

  test('missing source paragraphs, missing references and empty captions remain hard failures', () => {
    for (const change of [
      { paragraph: 999, storyQuote: 'Not present in the source paragraph.' },
      { scene: '' },
      { onStage: ['lead', 'invented-child'] },
    ]) {
      const raw = rawPlan();
      Object.assign(raw.pages[1], change);
      expect(() => validateSeriesShots(raw, pages, entities, 'lead', { allowSceneFallback: true })).toThrow();
    }
    expect(() => validateSeriesShots(rawPlan(), pages, entities.map(e => ({ ...e, referenceUrl: undefined })), 'lead', { allowSceneFallback: true })).toThrow('Besetzung');
  });

  test('a safety-blocked plan repair is not bypassed by scene recovery', async () => {
    const b = brief();
    const figures = entities.map(e => e.id === 'lead' ? { ...e, id: bible.characterId } : e);
    const raw = segmentPlan(bible.characterId);
    raw.pages[3].visualBeat.actorId = 'unknown';
    const stages: string[] = [];
    await expect(directSeriesPictures({
      brief: b, model: 'test', title: 'Glocke', pages: segmentChapters, entities: figures,
      llm: async r => {
        stages.push(r.stage);
        if (r.stage === 'series-picture-plan-repair') throw new StorybookSafetyBlock(r.model, r.stage, 'SAFETY');
        return response(JSON.stringify(raw));
      },
    })).rejects.toThrow('provider_reason=SAFETY');
    expect(stages).toEqual(['series-picture-direction', 'series-picture-plan-repair']);
  });
});

describe('series artwork preserves action and lead within a fixed budget', () => {
  test('cheap image checks stay on standard even while the story uses Flex, avoiding the costly timeout route', async () => {
    const checked: string[] = [];
    const llm = withServiceTier(async r => {
      expect(r.serviceTier).toBe('standard');
      expect(r.effort).toBe('medium');
      expect(r.timeoutMs).toBe(60000);
      expect(r.model).toBe('luna');
      checked.push(r.stage);
      return imageReview(r.stage);
    }, 'flex');
    const result = await generateSeriesImages({
      illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'no-flex-vision',
      visionModel: 'luna', visionFallbackModel: 'expensive-reader', pageTexts: {}, llm,
      provider: async r => ({ url: `https://example.test/${r.page}.webp`, costUSD: 0.00169 }),
      buildReference: async () => ({ urls: [], mode: 'none', subjects: [] }),
    });
    expect(checked).toHaveLength(4);
    expect(checked.some(stage => stage.includes('fallback') || stage.includes('retry'))).toBe(false);
    expect(result.imageCalls).toBe(4);
    expect(result.imagesGenerated).toBe(4);
  });
  test('scene prompts do not force busy hands or import held portrait props into quiet moments', async () => {
    const prompts: string[] = [];
    await generateSeriesImages({
      illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'visible-staging',
      visionModel: 'test', pageTexts: {}, llm: async r => imageReview(r.stage),
      provider: async r => { prompts.push(r.prompt); return { url: `https://example.test/${r.page}.webp`, costUSD: 0 }; },
      buildReference: async () => ({ urls: ['https://example.test/sheet.webp'], mode: 'sprite', subjects: [] }),
    });
    expect(prompts).toHaveLength(4);
    for (const prompt of prompts) {
      expect(prompt).toContain('Only scene-required props belong in the picture');
      expect(prompt).toContain('or rest naturally');
      expect(prompt).toContain('Props come only from this scene');
      expect(prompt).not.toContain('each hand visibly works on its own object');
    }
  });
  test('all picture checks use medium for one, two or three figures, including cover and fallback reader', async () => {
    for (const count of [1, 2, 3]) {
      const figures: VisualEntity[] = [...entities, { ...entities[1], id: 'guest', name: 'Ben' }].slice(0, count);
      const onStage = figures.map(e => e.id);
      const checks: Array<{ model: string; effort?: string; maxTokens: number }> = [];
      const result = await generateSeriesImages({
        illustrations: { cover: { page: 0, onStage, scene, artifactVisible: false }, pages: [{ page: 1, onStage, scene, artifactVisible: false }] },
        entities: figures, seed: `medium-${count}`, pageTexts: {},
        visionModel: SERIES_IMAGE_REVIEW_MODEL, visionFallbackModel: SERIES_IMAGE_REVIEW_FALLBACK_MODEL,
        provider: async r => ({ url: `https://example.test/${r.page}.webp`, costUSD: 0.0025 }),
        buildReference: async () => ({ urls: [], mode: 'none', subjects: [] }),
        llm: async r => {
          checks.push({ model: r.model, effort: r.effort, maxTokens: r.maxTokens });
          if (r.model === SERIES_IMAGE_REVIEW_MODEL) throw new Error('Temporary reader outage');
          return imageReview(r.stage, { visibleIds: onStage, identityById: Object.fromEntries(onStage.map(id => [id, 1])) });
        },
      });
      expect(result.imagesGenerated).toBe(2);
      expect(checks).toHaveLength(4);
      expect(checks.every(check => check.effort === 'medium' && check.maxTokens === 6000)).toBe(true);
      expect(checks.filter(check => check.model === SERIES_IMAGE_REVIEW_MODEL)).toHaveLength(2);
      expect(checks.filter(check => check.model === SERIES_IMAGE_REVIEW_FALLBACK_MODEL)).toHaveLength(2);
    }
  });
  test('v2 keeps all recognisable intact role-swapped first attempts with no paid repairs', async () => {
    const requests: number[] = [];
    const quality: StorybookLlm = async r => imageReview(r.stage, {
      reviewVersion: 2, recognizableById: { lead: true, kid: true }, anatomyOkById: { lead: true, kid: true },
      visibleHandsById: { lead: [], kid: ['one hand on rope', 'other hand beside body'] },
      sceneCompatible: true, materialContradiction: true, primaryActionClear: false, sceneMatch: 0.45,
      identityById: { lead: 0.72, kid: 0.55 },
      defects: [{ kind: 'story', detail: 'The two figures swap their actions.', fix: 'Swap the actions.', blocking: false, blocksAction: true }],
    });
    const result = await generateSeriesImages({
      illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'minor-actions',
      provider: async r => { requests.push(r.page); return { url: `https://example.test/${r.page}.webp`, costUSD: 0.0025 }; },
      llm: quality, visionModel: 'test', pageTexts: {}, buildReference: async () => ({ urls: [], mode: 'none', subjects: [] }),
    });
    expect(result.imagesGenerated).toBe(4);
    expect(requests).toHaveLength(4);
    expect(result.imageCalls).toBe(4);
    expect(result.regenerated).toEqual([]);
    expect([...result.pages.values()].every(o => isPublishable(o) && o.attempts === 1)).toBe(true);
  });
  test('direction sees the public lead and style, never private avatar portraits, and plans two pictures per chapter', async () => {
    const b = brief();
    const figures = entities.map(e => e.id === 'lead' ? { ...e, id: bible.characterId } : e);
    let inputs: string[] = [];
    let user = '';
    const stages: string[] = [];
    const direction = await directSeriesPictures({ brief: b, model: 'test', title: 'Glocke', pages: segmentChapters, entities: figures, llm: async r => {
      expect(r.serviceTier).toBe('standard');
      expect(r.effort).toBe('medium');
      expect(r.maxTokens).toBe(16000);
      expect(r.timeoutMs).toBe(120000);
      // The dragon lead: one other figure per picture and one avatar on the cover (pilots 2026-11-02).
      expect(r.system).toContain('at most ONE other figure');
      expect(r.system).toContain('exactly ONE avatar');
      expect(r.system).toContain('at most TWO page pictures show three figures');
      expect(r.system).toContain('SOURCE FIRST');
      expect(r.system).toContain('ONLY VISIBLE STAGING');
      expect(r.system).toContain('LAST local paragraph');
      stages.push(r.stage); inputs = r.imageInputs || []; user = r.user;
      return response(JSON.stringify(segmentPlan(bible.characterId)));
    } });
    expect(inputs).toContain(figures[0].referenceUrl!);
    expect(inputs).not.toContain(figures[1].referenceUrl!);
    expect(user).toContain('FIRST CHAPTER PICTURE');
    expect(user).not.toContain('PLANNED KEY VISUAL');
    expect(user).not.toContain('PLANNED HIGHLIGHTS');
    expect(user).toContain('PAGE 6 — chapter 3, part 2 of 2');
    expect(stages).toEqual(['series-picture-direction']);
    expect(direction.slots.map(s => `${s.chapter}.${s.part}`)).toEqual(['1.0', '1.1', '2.0', '2.1', '3.0', '3.1']);
    // Each picture prints right after the paragraph it shows: segment paragraph 3 is chapter paragraph 3 or 11.
    expect(direction.placed.map(p => p.afterParagraph)).toEqual([2, 10, 2, 10, 2, 10]);
  });
  test('only FLUX 3 Klein gets the rich captions; the FLUX.2 models keep the short ones', async () => {
    const figures = entities.map(e => e.id === 'lead' ? { ...e, id: bible.characterId } : e);
    const systemFor = async (imageModel?: string) => {
      let system = '';
      await directSeriesPictures({ brief: brief(), model: 'test', title: 'Glocke', pages: segmentChapters, entities: figures, imageModel, llm: async r => {
        system = r.system;
        return response(JSON.stringify(segmentPlan(bible.characterId)));
      } });
      return system;
    };
    const flux2 = await systemFor('runware:400@6');
    expect(flux2).toContain('concise English scene caption of 35–65 words');
    expect(flux2).not.toContain('SCENE FORMAT');
    const flux3 = await systemFor('bfl:flux@3-image-klein');
    expect(flux3).toContain('SCENE FORMAT');
    expect(flux3).toContain('CAMERA AND DEPTH');
    expect(flux3).toContain('COVER = the poster');
    expect(flux3).not.toContain('35–65 words');
  });
  test('the first plan brings the family onto the cover and an acting guest into a picture; after one repair these are wishes', async () => {
    const b = brief();
    const lead = bible.characterId;
    const figures: VisualEntity[] = [
      { ...entities[0], id: lead },
      entities[1],
      { id: 'pia', name: 'Pia', kind: 'character', role: 'cast', species: 'human', isHuman: true, appearance: 'woman in an orange headscarf', forbidden: [], referenceUrl: 'https://example.test/pia.webp' },
    ];
    const repairs: string[] = [];
    const repaired = await directSeriesPictures({ brief: b, model: 'test', title: 'Glocke', pages: segmentChapters, entities: figures, llm: async r => {
      if (r.stage === 'series-picture-plan-repair') { repairs.push(r.user); return response(JSON.stringify(segmentPlan(lead, { guest: 'pia' }))); }
      return response(JSON.stringify(segmentPlan(lead, { coverKid: false })));
    } });
    expect(repairs).toHaveLength(1);
    expect(repairs[0]).toContain('RECURRING GUESTS pia');
    expect(repaired.illustrations.cover.onStage).toContain('kid');
    expect(repaired.illustrations.pages.some(p => p.onStage.includes('pia'))).toBe(true);
    expect(repaired.unplaced).toEqual([]);
    // A broken repair falls back to the valid first plan instead of failing the whole story.
    const fallback = await directSeriesPictures({ brief: b, model: 'test', title: 'Glocke', pages: segmentChapters, entities: figures, llm: async r => response(r.stage === 'series-picture-plan-repair' ? 'kein JSON' : JSON.stringify(segmentPlan(lead, { coverKid: false }))) });
    expect(fallback.illustrations.cover.onStage).toEqual([lead]);
    expect(fallback.unplaced).toEqual(['Pia']);
    expect(fallback.director.repairReasons?.[0].errors[0]).toContain('Titelbild');
  });
  test('a harmless composition difference cannot hide a contradicted primary action', () => {
    const qa = readSeriesQa(imageReview('chapter').text, entities)!;
    expect(seriesPicturePasses(qa)).toBe(true);
    expect(seriesPicturePasses({ ...qa, primaryActionClear: false })).toBe(false);
  });
  test('planning recovers an invalid cover from a valid motif but still rejects a missing lead in chapter 1', () => {
    expect(validateSeriesShots(rawPlan(), pages, entities, 'lead').cover.onStage).toEqual(['lead']);
    // The director's first plan must put the family on the cover; after the repair it is only a wish.
    expect(() => validateSeriesShots(rawPlan(), pages, entities, 'lead', { strict: true })).toThrow('Titelbild');
    const raw = rawPlan(); raw.cover.onStage = ['kid'];
    expect(validateSeriesShots(raw, pages, entities, 'lead').cover).toMatchObject({ onStage: ['lead', 'kid'], coverSourcePage: 1 });
    raw.pages[0].onStage = ['kid'];
    expect(() => validateSeriesShots(raw, pages, entities, 'lead')).toThrow('Serienhauptfigur');
  });
  test('a valid framing next to visualBeat is accepted, while invalid values remain rejected', () => {
    const raw: any = rawPlan();
    raw.pages[1].framing = raw.pages[1].visualBeat.framing;
    delete raw.pages[1].visualBeat.framing;
    expect((validateSeriesShots(raw, pages, entities, 'lead').pages[1] as any).visualBeat.framing).toBe('close');
    raw.pages[1].framing = 'imaginary';
    expect(() => validateSeriesShots(raw, pages, entities, 'lead')).toThrow('Bildausschnitt');
  });
  test('all four scenes use landscape geometry and an actual art reference; no portrait generation', async () => {
    const requests: any[] = [];
    const llm: StorybookLlm = async r => imageReview(r.stage);
    const plan = validateSeriesShots(rawPlan(), pages, entities, 'lead');
    const quality = llm;
    const result = await generateSeriesImages({ illustrations: plan, entities, seed: 'test', provider: async request => { requests.push(request); return { url: 'https://example.test/image.webp', costUSD: 0.0025 }; }, llm: quality, visionModel: 'test', pageTexts: {}, buildReference: async () => ({ urls: ['data:image/jpeg;base64,AA=='] } as any) });
    expect(result.imagesGenerated).toBe(4);
    expect(requests).toHaveLength(4);
    expect(requests.every(r => r.width === 1216 && r.height === 832 && r.referenceImages.length === 1 && r.prompt.includes('gouache'))).toBe(true);
  });
  test('referenced avatars use the sheet and measurements, not profile appearance in generated prompts or QA', async () => {
    const requests: any[] = [];
    const reviews: string[] = [];
    const lead = { ...entities[0], appearance: 'small golden dragon with pink wings, wearing a blue scarf' };
    const figures = [lead, { ...entities[1], appearance: 'distinctive purple hair and pointed ears', referenceContext: '7 years old, 120 cm tall' }];
    await generateSeriesImages({ illustrations: validateSeriesShots(rawPlan(), pages, figures, 'lead'), entities: figures, seed: 'identity', imageModel: 'runware:400@6', provider: async r => { requests.push(r); return { url: 'https://example.test/result.webp' }; }, llm: async r => { reviews.push(r.user); return imageReview(r.stage); }, visionModel: 'test', pageTexts: {}, buildReference: async () => ({ urls: ['data:image/jpeg;base64,AA=='] } as any) });
    const chapter = requests.find(r => r.page === 1);
    expect(chapter.prompt).toContain('slot 2 (right portrait) is ONLY Nora (7 years old, 120 cm tall)');
    expect(chapter.prompt).not.toContain('distinctive purple hair');
    expect(reviews.find(r => r.includes('CHAPTER PICTURE'))).not.toContain('distinctive purple hair');
    // A figure that is no avatar keeps only what it is (story 7fac1369: Pia, an adult, came back as a girl), no clothes.
    expect(chapter.prompt).toContain('slot 1 (left portrait) is ONLY Funkelflug (small golden dragon)');
    expect(chapter.prompt).not.toContain('blue scarf');
    expect(reviews.find(r => r.includes('CHAPTER PICTURE'))).toContain('small golden dragon with pink wings');
  });
  test("a selected style's swatch reaches the painter as the last reference, named only as a medium", async () => {
    const requests: any[] = [];
    await generateSeriesImages({ illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'style', imageModel: 'runware:400@6', imageStyle: 'colored-pencil',
      provider: async r => { requests.push(r); return { url: 'https://example.test/result.webp' }; }, llm: async r => imageReview(r.stage), visionModel: 'test', pageTexts: {},
      styleReferenceCheck: async url => url, buildReference: async () => ({ urls: ['data:image/jpeg;base64,AA=='] } as any) });
    expect(requests.every(r => r.referenceImages.at(-1).endsWith('colored-pencil-swatch.webp') && r.imageStyle === 'colored-pencil')).toBe(true);
    // The old line named "Characters, creatures, poses and scenery" of the example, and the painter paints what it reads.
    expect(requests.every(r => r.prompt.includes('STYLE REFERENCE, image 2: an abstract swatch') && !/Characters, creatures/.test(r.prompt))).toBe(true);
    expect(seriesStyleGuide(3, 'MEDIUM')).toMatch(/^STYLE REFERENCE, image 3: .* MEDIUM$/);
    // A swatch the painter cannot load leaves the style to the text instead of failing every picture.
    const unloaded: any[] = [];
    await generateSeriesImages({ illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'style-missing', imageModel: 'runware:400@6', imageStyle: 'colored-pencil',
      provider: async r => { unloaded.push(r); return { url: 'https://example.test/result.webp' }; }, llm: async r => imageReview(r.stage), visionModel: 'test', pageTexts: {},
      styleReferenceCheck: async () => undefined, buildReference: async () => ({ urls: ['data:image/jpeg;base64,AA=='] } as any) });
    expect(unloaded.every(r => r.referenceImages.length === 1 && !r.prompt.includes('STYLE REFERENCE') && r.prompt.includes('COLORED PENCIL'))).toBe(true);
  });
  test('the style swatch check asks once per URL and treats an error page as missing', async () => {
    let asked = 0;
    const fetcher = (async () => { asked++; return new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } }); }) as unknown as typeof fetch;
    expect(await reachableStyleReference('https://example.test/missing-swatch.webp', fetcher)).toBeUndefined();
    expect(await reachableStyleReference('https://example.test/missing-swatch.webp', fetcher)).toBeUndefined();
    expect(asked).toBe(1);
    const image = (async () => new Response('', { status: 200, headers: { 'content-type': 'image/webp' } })) as unknown as typeof fetch;
    expect(await reachableStyleReference('https://example.test/swatch.webp', image)).toBe('https://example.test/swatch.webp');
    expect(await reachableStyleReference('data:image/webp;base64,AA==')).toBe('data:image/webp;base64,AA==');
  });
  test('a figure that is no avatar is named with the first words of its look', () => {
    const figure = (appearance: string, extra: Partial<VisualEntity> = {}) => ({ ...entities[0], name: 'Graf Griesgram', appearance, ...extra }) as VisualEntity;
    expect(seriesFigureKind(figure('Graf Griesgram, elderly nobleman with stern expression, trimmed grey beard'))).toBe('elderly nobleman');
    expect(seriesFigureKind(figure('capable adult woman shipwright with a thick dark braid, bright orange headscarf'))).toBe('capable adult woman shipwright');
    expect(seriesFigureKind(figure('Round ochre snail with a wide expressive face, dark brown eyes'))).toBe('Round ochre snail');
    expect(seriesFigureKind(figure('Tilda Tueftel, nine-year-old girl inventor with curly dark hair'))).toBe('nine-year-old girl inventor');
    expect(seriesFigureKind(figure('Portrait of a fox'))).toBe('');
    expect(seriesFigureKind(figure('elderly nobleman', { role: 'hero' }))).toBe('');
    expect(seriesFigureKind(figure('wooden teddy box', { kind: 'artifact' }))).toBe('');
  });
  test('FLUX.2 klein gets plain names and no scene-region binding; FLUX 3 keeps both', async () => {
    const run = async (imageModel?: string) => {
      const requests: any[] = [];
      await generateSeriesImages({ illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'test', imageModel, provider: async request => { requests.push(request); return { url: 'https://example.test/image.webp', costUSD: 0.0025 }; }, llm: async r => imageReview(r.stage), visionModel: 'test', pageTexts: {}, buildReference: async () => ({ urls: ['data:image/jpeg;base64,AA=='] } as any) });
      return requests;
    };
    const flux2 = await run('runware:400@6');
    expect(flux2.length).toBeGreaterThan(0);
    expect(flux2.every(r => !/<[a-z0-9_-]+> is /i.test(r.prompt))).toBe(true);
    const flux3 = await run('bfl:flux@3-image-klein');
    expect(flux3.every(r => /<[a-z0-9_-]+> is /i.test(r.prompt) && r.referenceRegions.length > 0)).toBe(true);
  });
  test('a child series lead such as Tilda keeps child proportions alongside an adult', () => {
    const cast: VisualEntity[] = [
      { ...entities[0], id: 'tilda', name: 'Tilda', species: 'human', isHuman: true, appearance: 'nine-year-old girl inventor with curly dark hair' },
      { ...entities[0], id: 'adult', name: 'Mama', species: 'human', isHuman: true, appearance: 'adult woman' },
    ];
    const regions = seriesReferenceRegions(cast);
    expect(regions[0].targetBox[0]).toBeGreaterThan(regions[1].targetBox[0]);
    const custom = seriesReferenceRegions(cast, undefined, 0, { tilda: [160, 100, 920, 450] });
    expect(custom[0].targetBox[0]).toBe(280);
  });
  test('failed action gets at most the policy repairs across the story and never loses the lead', async () => {
    const requests: any[] = [];
    const qa: StorybookLlm = async r => imageReview(r.stage, { sceneMatch: 0.2, primaryActionClear: false, defects: [{ kind: 'story', detail: 'The key action is missing.', fix: 'Keep the bell action.' }] });
    const result = await generateSeriesImages({ illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'test', provider: async request => { requests.push(request); return { url: 'https://example.test/image.webp', costUSD: 0.0025 }; }, llm: qa, visionModel: 'test', pageTexts: {}, buildReference: async () => ({ urls: ['data:image/jpeg;base64,AA=='] } as any) });
    expect(result.imageCalls).toBe(4 + SERIES_POLICY.imageRetries);
    expect(requests.every(r => r.prompt.includes('Funkelflug'))).toBe(true);
    expect(result.imagesGenerated).toBe(0);
    expect(result.pages.get(1)?.status).toBe('failed');
    expect(result.pages.get(1)?.vignette).not.toBe(true);
  });
  test('a failed vision response retains the generated image cost and later outcomes', async () => {
    const result = await generateSeriesImages({ illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'failure', provider: async () => ({ url: 'https://example.test/image.webp', costUSD: 0.0025 }), llm: async () => { throw new Error('Unavailable'); }, visionModel: 'test', pageTexts: {}, buildReference: async () => ({ urls: [] } as any) });
    expect(result.imageCalls).toBe(4);
    expect(result.imageCostUSD).toBeCloseTo(0.01);
    expect(result.pages.size).toBe(3);
    expect(result.imagesGenerated).toBe(0);
  });
  test('a refused picture is never printed, edited or read again; its page is drawn once more, and a second refusal ends it', async () => {
    const checked: string[] = [];
    const requests: any[] = [];
    let drawn = 0;
    const result = await generateSeriesImages({
      illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'safety-block',
      visionModel: 'primary', visionFallbackModel: 'fallback', pageTexts: {},
      provider: async r => { requests.push(r); return { url: `https://example.test/${r.page}-${++drawn}.webp`, costUSD: 0.0025 }; },
      llm: async r => { checked.push(r.stage); throw new StorybookSafetyBlock(r.model, r.stage, 'SAFETY'); },
      buildReference: async () => ({ urls: [], mode: 'none', subjects: [] }),
    });
    // Every block is final for its picture: no second reader, no rewrite that would show the refused picture to Luna.
    expect(checked).toHaveLength(8);
    expect(checked.every(stage => /^series-image-qa-\d-[12]$/.test(stage))).toBe(true);
    expect(result.imageCalls).toBe(8);
    expect(result.regenerated).toHaveLength(4);
    // The redraw starts fresh from the scene, never as an edit of the refused picture.
    const redraws = requests.slice(4);
    expect(redraws.every(r => !r.prompt.startsWith('Image 1 is the existing scene to edit') && !r.referenceImages.some((url: string) => /example\.test\/\d-\d\.webp/.test(url)))).toBe(true);
    expect(result.imagesGenerated).toBe(0);
    expect(result.pages.get(1)).toMatchObject({ status: 'failed', errors: ['series_vision_safety_blocked', 'SAFETY'] });
    expect(result.pages.get(1)?.history?.filter(h => h.kind === 'series-vision-blocked')).toHaveLength(2);
    expect(isPublishable(result.pages.get(1)!)).toBe(false);
  });
  test('a fallback reader safety block is final for its picture; the fresh drawing of that page can pass', async () => {
    const checked: string[] = [];
    let drawn = 0;
    const result = await generateSeriesImages({
      illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'fallback-block',
      visionModel: 'primary', visionFallbackModel: 'fallback', pageTexts: {},
      provider: async r => ({ url: `https://example.test/${r.page}-${++drawn}.webp`, costUSD: 0.0025 }),
      llm: async r => {
        checked.push(r.stage);
        if (r.stage === 'series-image-qa-2-1') throw new Error('Temporary outage');
        if (r.stage === 'series-image-qa-2-1-fallback') throw new StorybookSafetyBlock(r.model, r.stage, 'PROHIBITED_CONTENT');
        return imageReview(r.stage);
      },
      buildReference: async () => ({ urls: [], mode: 'none', subjects: [] }),
    });
    expect(checked.filter(stage => stage.startsWith('series-image-qa-2-'))).toEqual(['series-image-qa-2-1', 'series-image-qa-2-1-fallback', 'series-image-qa-2-2']);
    expect(result.imageCalls).toBe(5);
    expect(result.imagesGenerated).toBe(4);
    expect(result.pages.get(2)?.status).toBe('passed');
    // The refused first picture of page 2 is not the one delivered.
    expect(result.pages.get(2)?.url).not.toBe(`https://example.test/2-3.webp`);
    expect(result.pages.get(2)?.url).toBe('https://example.test/2-5.webp');
  });
  test('an unreadable primary answer is read again by the primary, an outage goes to the fallback', async () => {
    const checked: string[] = [];
    const result = await generateSeriesImages({
      illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'unreadable',
      visionModel: 'primary', visionFallbackModel: 'fallback', pageTexts: {},
      provider: async r => ({ url: `https://example.test/${r.page}.webp`, costUSD: 0.0025 }),
      llm: async r => {
        checked.push(`${r.stage}@${r.model}`);
        if (r.stage === 'series-image-qa-1-1') return response('{"reviewVersion":3,"observedFigures":"cut off');
        if (r.stage === 'series-image-qa-2-1') throw new Error('Temporary outage');
        return imageReview(r.stage);
      },
      buildReference: async () => ({ urls: [], mode: 'none', subjects: [] }),
    });
    expect(checked.filter(stage => stage.startsWith('series-image-qa-1-'))).toEqual(['series-image-qa-1-1@primary', 'series-image-qa-1-1-retry@primary']);
    expect(checked.filter(stage => stage.startsWith('series-image-qa-2-'))).toEqual(['series-image-qa-2-1@primary', 'series-image-qa-2-1-fallback@fallback']);
    expect(result.imagesGenerated).toBe(4);
  });
  test('a zero-token safety block also stops the outer text budget wrapper', async () => {
    let calls = 0;
    const bounded = seriesLlmBudget(async r => {
      calls++;
      throw new StorybookSafetyBlock(r.model, r.stage, 'SAFETY', { ...response(''), usage: { prompt: 0, completion: 0, total: 0, costUSD: 0 } });
    });
    await expect(bounded({ stage: 'series-author', role: 'writer', model: 'test', system: '', user: '', json: false, maxTokens: 100 }))
      .rejects.toThrow('provider_reason=SAFETY');
    expect(calls).toBe(1);
  });
  test('a safety block discovered during delayed recovery gets one fresh drawing', async () => {
    const checked: string[] = [];
    const result = await generateSeriesImages({
      illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'recovery-block',
      visionModel: 'primary', pageTexts: {},
      provider: async r => ({ url: `https://example.test/${r.page}.webp`, costUSD: 0.0025 }),
      llm: async r => {
        checked.push(r.stage);
        if (r.stage === 'series-image-qa-2-1-recovery') throw new StorybookSafetyBlock(r.model, r.stage, 'SAFETY');
        if (r.stage.startsWith('series-image-qa-2-1')) throw new Error('Temporary outage');
        return imageReview(r.stage);
      },
      buildReference: async () => ({ urls: [], mode: 'none', subjects: [] }),
    });
    expect(result.imageCalls).toBe(5);
    expect(result.pages.get(2)?.status).toBe('passed');
    expect(checked.filter(stage => stage.startsWith('series-image-qa-2-'))).toEqual([
      'series-image-qa-2-1', 'series-image-qa-2-1-retry', 'series-image-qa-2-1-recovery', 'series-image-qa-2-2',
    ]);
  });
  test('temporary vision errors recheck the same generated picture without a paid redraw', async () => {
    const drawn: number[] = [], checked: Array<{ stage: string; images?: string[] }> = [];
    const result = await generateSeriesImages({
      illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'vision-recovery', visionModel: 'test', pageTexts: {},
      buildReference: async () => ({ urls: ['data:image/jpeg;base64,AA=='], mode: 'sprite', subjects: [] }),
      provider: async r => { drawn.push(r.page); return { url: `bucket://story/${r.page}.webp`, viewUrl: `https://example.test/${r.page}.webp`, costUSD: 0.0025 }; },
      llm: async r => {
        checked.push({ stage: r.stage, images: r.imageInputs });
        if (r.stage === 'series-image-qa-2-1') throw new Error('temporary vision outage');
        if (r.stage === 'series-image-qa-2-1-retry') return response('not valid JSON');
        return imageReview(r.stage);
      },
    });
    expect(result.imagesGenerated).toBe(4);
    expect(result.pages.get(2)?.status).toBe('passed');
    expect(result.pages.get(2)?.history?.map(entry => entry.kind)).toEqual(['series-vision', 'series-scene']);
    expect(drawn.filter(page => page === 2)).toEqual([2]);
    expect(result.imageCalls).toBe(4);
    expect(result.regenerated).toEqual([]);
    expect(checked.find(entry => entry.stage === 'series-image-qa-2-1-recovery')?.images?.[0]).toBe('https://example.test/2.webp');
  });
  test('a vision outage after a redraw also rechecks the redraw before giving up', async () => {
    const result = await generateSeriesImages({
      illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'redraw-vision-recovery', visionModel: 'test', pageTexts: {},
      buildReference: async () => ({ urls: [], mode: 'none', subjects: [] }),
      provider: async r => ({ url: `https://example.test/${r.page}.webp`, costUSD: 0.0025 }),
      llm: async r => {
        if (r.stage === 'series-image-qa-1-1') return imageReview(r.stage, { primaryActionClear: false, sceneMatch: 0.4 });
        if (r.stage === 'series-image-qa-1-2' || r.stage === 'series-image-qa-1-2-retry') throw new Error('temporary outage');
        return imageReview(r.stage);
      },
    });
    expect(result.pages.get(1)?.status).toBe('passed');
    expect(result.pages.get(1)?.attempts).toBe(2);
    expect(result.imageCalls).toBe(5);
    expect(result.imagesGenerated).toBe(4);
  });
  test('a recovered vision report still blocks an unsafe picture', async () => {
    const result = await generateSeriesImages({
      illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'vision-unsafe', visionModel: 'test', pageTexts: {},
      buildReference: async () => ({ urls: [], mode: 'none', subjects: [] }),
      provider: async r => ({ url: `https://example.test/${r.page}.webp`, costUSD: 0.0025 }),
      llm: async r => {
        if (r.stage.startsWith('series-image-qa-2-1') && !r.stage.endsWith('-recovery')) throw new Error('temporary outage');
        if (r.stage.startsWith('series-image-qa-2-')) return imageReview(r.stage, { defects: [{ kind: 'safety', detail: 'A child stands beneath an unsupported load.', fix: 'Move the child clear of the unsupported load.' }] });
        return imageReview(r.stage);
      },
    });
    expect(result.pages.get(2)?.status).toBe('failed');
    expect(isPublishable(result.pages.get(2))).toBe(false);
    expect(result.pages.get(2)?.history?.at(-1)?.notes).toContain('A child stands beneath an unsupported load.');
  });
  test('a provider that returns no image gets a bounded retry for the missing chapter', async () => {
    const requests: number[] = [];
    const result = await generateSeriesImages({
      illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'empty-provider', visionModel: 'test', pageTexts: {},
      buildReference: async () => ({ urls: [], mode: 'none', subjects: [] }),
      provider: async r => { requests.push(r.page); return { url: r.page === 1 && requests.filter(p => p === 1).length === 1 ? undefined : `https://example.test/${r.page}.webp`, costUSD: 0 }; },
      llm: async r => imageReview(r.stage),
    });
    expect(result.pages.get(1)?.status).toBe('passed');
    expect(result.imageCalls).toBe(5);
    expect(result.regenerated).toEqual([1]);
  });
  test('a provider credit refusal is reported without spending retries on the same refusal', async () => {
    let draws = 0;
    const result = await generateSeriesImages({
      illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'provider-credit', visionModel: 'test', pageTexts: {},
      buildReference: async () => ({ urls: [], mode: 'none', subjects: [] }),
      provider: async () => { draws++; return { refused: true, httpStatus: 402 }; }, llm: async r => imageReview(r.stage),
    });
    expect(draws).toBe(4);
    expect(result.imageCalls).toBe(4);
    expect(result.pages.get(1)?.errors).toEqual(['series_provider_http_402']);
    expect(result.regenerated).toEqual([]);
  });
  test('limited repairs cover separate pictureless chapters before a second picture of one chapter', async () => {
    const readingPages = Array.from({ length: 6 }, (_, i) => ({ ...pages[i % 3], order: i + 1 }));
    const raw = rawPlan();
    raw.pages = readingPages.map((p, i) => ({ ...raw.pages[i % 3], page: p.order }));
    const plan = validateSeriesShots(raw, readingPages, entities, 'lead');
    const result = await generateSeriesImages({
      illustrations: plan, entities, seed: 'chapter-coverage', visionModel: 'test', pageTexts: {},
      chapterByPage: { 1: 1, 2: 1, 3: 2, 4: 2, 5: 3, 6: 3 },
      buildReference: async () => ({ urls: [], mode: 'none', subjects: [] }),
      provider: async r => ({ url: `https://example.test/${r.page}.webp`, costUSD: 0.0025 }),
      llm: async r => {
        const page = Number(r.stage.match(/^series-image-qa-(\d+)-/)?.[1]);
        const first = r.stage === `series-image-qa-${page}-1`;
        return imageReview(r.stage, first && page >= 3 ? { primaryActionClear: false, sceneMatch: 0.4 } : {});
      },
    });
    expect(result.regenerated).toEqual([3, 5, 4, 6]);
    expect(result.pages.get(3)?.status).toBe('passed');
    expect(result.pages.get(5)?.status).toBe('passed');
    expect(result.imagesGenerated).toBe(7);
    expect(result.imageCalls).toBe(11);
  });
  test('retry budget reserves a simpler last chance for pictureless chapters before the cover', async () => {
    const readingPages = Array.from({ length: 6 }, (_, i) => ({ ...pages[i % 3], order: i + 1 }));
    const raw = rawPlan();
    raw.pages = readingPages.map((p, i) => ({ ...raw.pages[i % 3], page: p.order }));
    const planning: string[] = [];
    const result = await generateSeriesImages({
      illustrations: validateSeriesShots(raw, readingPages, entities, 'lead'), entities, seed: 'reserve-empty', visionModel: 'test',
      pageTexts: Object.fromEntries(readingPages.map(p => [p.order, p.content])),
      chapterByPage: { 1: 1, 2: 1, 3: 2, 4: 2, 5: 3, 6: 3 },
      buildReference: async () => ({ urls: [] } as any), provider: async r => ({ url: `https://example.test/${r.page}.webp` }),
      llm: async r => {
        if (r.stage === 'series-picture-rescue-plan') { planning.push(r.user); return response('{"pages":[]}'); }
        const match = r.stage.match(/^series-image-qa-(\d+)-(\d+)$/);
        const page = Number(match?.[1]), attempt = Number(match?.[2]);
        if (page === 0) return imageReview(r.stage, { defects: [{ kind: 'safety', detail: 'A child is beneath an unsupported load.', fix: 'Move the child clear.' }] });
        return imageReview(r.stage, [1, 2, 5, 6].includes(page) && attempt < 3 ? { primaryActionClear: false, sceneMatch: 0.4 } : {});
      },
    });
    // Seven redraws (v27): every failed picture gets a second try, the cover too; the third round still goes to the
    // pictureless chapters first.
    expect(result.regenerated).toEqual([1, 5, 2, 6, 0, 1, 5]);
    expect(planning).toHaveLength(1);
    expect(JSON.parse(planning[0]).map((item: any) => item.page)).toEqual([1, 5]);
    expect(result.pages.get(1)?.status).toBe('passed');
    expect(result.pages.get(5)?.status).toBe('passed');
    // Their second pictures lost the scene itself (sceneMatch 0.4), so not even the best attempt is printable.
    expect(result.pages.get(2)?.status).toBe('failed');
    expect(result.pages.get(6)?.status).toBe('failed');
    expect(result.cover?.status).toBe('failed');
    expect(result.imageCalls).toBe(7 + SERIES_POLICY.imageRetries);
  });
  test('long stories keep one image for each of four chapters, with a shared repair allowance', async () => {
    const longPages = [...pages, { ...pages[0], order: 4 }];
    const raw = rawPlan(); raw.pages.push({ ...raw.pages[0], page: 4 });
    const result = await generateSeriesImages({ illustrations: validateSeriesShots(raw, longPages, entities, 'lead'), entities, seed: 'long', provider: async () => ({ url: 'https://example.test/image.webp', costUSD: 0.0025 }), llm: async r => imageReview(r.stage, { sceneMatch: 0.2, primaryActionClear: false }), visionModel: 'test', pageTexts: {}, buildReference: async () => ({ urls: [] } as any) });
    expect(result.imageCalls).toBe(5 + SERIES_POLICY.imageRetries);
    expect(result.pages.size).toBe(4);
  });
  test('all planned pictures are drawn and checked at the same time', async () => {
    let inFlight = 0, peak = 0;
    const result = await generateSeriesImages({ illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'parallel', provider: async () => {
      inFlight++; peak = Math.max(peak, inFlight);
      await new Promise(resolve => setTimeout(resolve, 10));
      inFlight--;
      return { url: 'https://example.test/image.webp', costUSD: 0.0025 };
    }, llm: async r => imageReview(r.stage), visionModel: 'test', pageTexts: {}, buildReference: async () => ({ urls: [] } as any) });
    expect(peak).toBe(4);
    expect(result.imagesGenerated).toBe(4);
  });
  test('reference preparation recovers all seven pictures without spending paid redraws', async () => {
    // f346d2d6: the only successful picture contained just the lead; every avatar sheet failed.
    const readingPages = Array.from({ length: 6 }, (_, i) => ({ ...pages[i % 3], order: i + 1 }));
    const raw = rawPlan();
    raw.cover.onStage = ['lead', 'kid'];
    raw.pages = readingPages.map((p, i) => ({ ...raw.pages[i % 3], page: p.order, onStage: i === 0 ? ['lead'] : ['lead', 'kid'] }));
    const plan = validateSeriesShots(raw, readingPages, entities, 'lead');
    const stages: string[] = [], drawn: number[] = [];
    let together = 0;
    const result = await generateSeriesImages({
      illustrations: plan, entities, seed: 'f346d2d6', visionModel: 'test', pageTexts: {},
      buildReference: async slots => {
        if (slots.length > 1 && ++together <= 12) throw new IdentityReferenceError('reference_http', 503);
        return { urls: ['data:image/jpeg;base64,AA=='], mode: slots.length > 1 ? 'sprite' : 'single', subjects: slots.map(s => ({ displayName: s.displayName, kind: 'character' })) };
      },
      provider: async r => { drawn.push(r.page); return { url: `https://example.test/${r.page}.webp`, costUSD: 0.0025 }; },
      llm: async r => {
        stages.push(r.stage);
        const shot = [plan.cover, ...plan.pages].find(s => r.stage.startsWith(`series-image-qa-${s.page}-`))!;
        return response(JSON.stringify({ visibleIds: shot.onStage, identityById: Object.fromEntries(shot.onStage.map(id => [id, 1])), posing: false, primaryActionClear: true, sceneMatch: 1, styleMatch: 1, defects: [] }));
      },
    });
    expect(result.imagesGenerated).toBe(7);
    expect(result.imageCalls).toBe(7);
    expect(result.imageCostUSD).toBeCloseTo(0.0175);
    expect(new Set(drawn).size).toBe(7);
    expect(result.regenerated).toEqual([]);
    expect(stages.every(s => s.endsWith('-1'))).toBe(true);
    expect(result.cover?.history?.[0].notes).toContain('Identitätsreferenz nicht verfügbar: reference_http (HTTP 503); kein Ersatzkind erzeugt und kein Bildaufruf bezahlt.');
  });
  test('permanent reference failures stay bounded, diagnostic and never create a replacement child', async () => {
    let preparations = 0, paid = 0;
    const result = await generateSeriesImages({
      illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'offline', visionModel: 'test', pageTexts: {},
      buildReference: async () => { preparations++; throw new IdentityReferenceError('reference_http', 500); },
      provider: async () => { paid++; return { url: 'https://example.test/unused.webp' }; }, llm: async r => imageReview(r.stage),
    });
    expect(preparations).toBe(16); // Four shots, two preparations each, one recovery pass.
    expect(paid).toBe(0);
    expect(result.imageCalls).toBe(0);
    expect(result.imagesGenerated).toBe(0);
    expect(result.pages.get(1)?.errors).toEqual(['series_reference_error', 'reference_http (HTTP 500)']);
    expect(result.pages.get(1)?.history).toHaveLength(2);
  });
  test('a consistent neighbouring moment is printed as flawed without a repair; a contradiction gets the repair', async () => {
    const loose = { primaryActionClear: false, sceneMatch: 0.55, defects: [{ kind: 'story', detail: 'The crate is being turned, not yet landed on the coat.', fix: 'Show the crate landing on the coat.' }] };
    const result = await generateSeriesImages({ illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'flawed', provider: async () => ({ url: 'https://example.test/image.webp', costUSD: 0.0025 }),
      llm: async r => imageReview(r.stage, r.stage === 'series-image-qa-1-1' ? { ...loose, storyConsistent: true } : r.stage === 'series-image-qa-2-1' ? { ...loose, storyConsistent: false } : {}), visionModel: 'test', pageTexts: {}, buildReference: async () => ({ urls: [] } as any) });
    expect(result.pages.get(1)?.status).toBe('flawed');
    expect(isPublishable(result.pages.get(1))).toBe(true);
    expect(result.regenerated).toEqual([2]);
    expect(result.pages.get(2)?.status).toBe('passed');
    expect(result.imageCalls).toBe(5);
    expect(result.imagesGenerated).toBe(4);
  });
  test('an empty chapter can retain a reviewed neighbouring moment even after a later unsafe redraw', async () => {
    let pageOne = 0;
    const result = await generateSeriesImages({
      illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'chapter-fallback',
      visionModel: 'test', pageTexts: {}, chapterByPage: { 1: 1, 2: 2, 3: 3 },
      buildReference: async () => ({ urls: [] } as any),
      provider: async r => ({ url: `https://example.test/${r.page}-${r.page === 1 ? ++pageOne : 1}.webp` }),
      llm: async r => {
        if (r.stage === 'series-image-qa-1-1') return imageReview(r.stage, { posing: true, primaryActionClear: false, storyConsistent: true, defects: [{ kind: 'story', detail: 'The bell is beginning to swing, before the catch.', fix: 'Show the catch.' }] });
        if (r.stage.startsWith('series-image-qa-1-')) return imageReview(r.stage, { defects: [{ kind: 'identity', detail: 'The dragon is duplicated.', fix: 'Show one dragon.' }] });
        return imageReview(r.stage);
      },
    });
    expect(result.pages.get(1)?.status).toBe('flawed');
    expect(result.pages.get(1)?.salvaged).toBe(true);
    expect(result.pages.get(1)?.url).toBe('https://example.test/1-1.webp');
    expect(result.pages.get(1)?.history?.at(-1)?.kind).toBe('series-best-attempt');
    expect(result.imagesGenerated).toBe(4);
  });
  test('primary outages do not exhaust seven pictures, and the circuit is isolated between families', async () => {
    const readingPages = Array.from({ length: 6 }, (_, i) => ({ ...pages[i % 3], order: i + 1 }));
    const raw = rawPlan(); raw.pages = readingPages.map((p, i) => ({ ...raw.pages[i % 3], page: p.order }));
    const illustrations = validateSeriesShots(raw, readingPages, entities, 'lead');
    const calls: string[] = [], otherCalls: string[] = [];
    const base = { illustrations, entities, seed: 'concurrent-families', visionModel: 'primary', visionFallbackModel: 'cheap', pageTexts: {},
      buildReference: async () => ({ urls: ['data:image/jpeg;base64,AA=='] } as any), provider: async (r: any) => ({ url: `https://example.test/${r.page}.webp`, costUSD: 0.0025 }) };
    const [result, other] = await Promise.all([
      generateSeriesImages({ ...base, llm: seriesLlmBudget(async r => {
        calls.push(r.stage);
        expect(r.imageInputs).toHaveLength(2); // Scene + identities. No unrelated style image on every check.
        if (r.model === 'primary') throw Object.assign(new Error('Empty'), { billed: { usage: { total: 0, costUSD: 0 } } });
        expect(r.model).toBe('cheap');
        return imageReview(r.stage, r.stage === 'series-image-qa-3-1-fallback' ? { defects: [{ kind: 'anatomy', detail: 'The child has a third hand.', fix: 'Show two hands.' }] } : {});
      }) }),
      generateSeriesImages({ ...base, llm: seriesLlmBudget(async r => { otherCalls.push(r.model); return imageReview(r.stage); }) }),
    ]);
    expect(result.imagesGenerated).toBe(7);
    expect(result.imageCalls).toBe(8);
    expect(calls).toHaveLength(16); // Seven free failures, seven reads, one prompt rewrite (fallback reader), one checked anatomy repair.
    expect(calls).toContain('series-image-rewrite-3-2');
    expect(calls).toContain('series-image-qa-3-2-fallback');
    expect(calls.some(stage => stage.endsWith('-retry') || stage.endsWith('-recovery'))).toBe(false);
    expect(other.imagesGenerated).toBe(7);
    expect(otherCalls).toEqual(Array(7).fill('primary'));
  });
  test('a failed primary goes directly to the fallback reader, without repeating the empty primary', async () => {
    const calls: Array<[string, string, string | undefined, number | undefined]> = [];
    const result = await generateSeriesImages({
      illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'vision-ladder', visionModel: 'gemini', visionFallbackModel: 'flash-lite', pageTexts: {},
      buildReference: async () => ({ urls: [] } as any), provider: async r => ({ url: `https://example.test/${r.page}.webp` }),
      llm: async r => {
        calls.push([r.stage, r.model, r.serviceTier, r.timeoutMs]);
        if (r.stage === 'series-image-qa-2-1') throw new Error('timed out after 40s');
        if (r.stage === 'series-image-qa-3-1' || r.stage === 'series-image-qa-3-1-retry') throw new Error('Empty response from gemini');
        return imageReview(r.stage);
      },
    });
    expect(calls).toContainEqual(['series-image-qa-2-1', 'gemini', 'standard', 60000]);
    expect(calls).toContainEqual(['series-image-qa-2-1-fallback', 'flash-lite', 'standard', 60000]);
    expect(calls.some(([stage]) => stage.endsWith('-retry'))).toBe(false);
    expect(calls).toContainEqual(['series-image-qa-3-1-fallback', 'flash-lite', 'standard', 60000]);
    expect(result.pages.get(2)?.status).toBe('passed');
    expect(result.pages.get(3)?.status).toBe('passed');
    expect(result.imageCalls).toBe(4);
  });
  test('a picture whose only fault is a loose action is printed without a redraw; a hand, a face or a lost scene is redrawn', async () => {
    const loose = { primaryActionClear: false, storyConsistent: false, sceneMatch: 0.7, defects: [{ kind: 'story', detail: 'The arm does not clamp the apron.', fix: 'Show the arm clamping the apron.', blocksAction: true }] };
    const requests: number[] = [];
    const result = await generateSeriesImages({
      illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'loose-action', visionModel: 'test', pageTexts: {}, chapterByPage: { 1: 1, 2: 2, 3: 3 },
      buildReference: async () => ({ urls: [] } as any), provider: async r => { requests.push(r.page); return { url: `https://example.test/${r.page}-${requests.length}.webp` }; },
      llm: async r => imageReview(r.stage, r.stage === 'series-image-qa-1-1' ? loose
        : r.stage === 'series-image-qa-2-1' ? { defects: [{ kind: 'anatomy', detail: 'The boy arm ends in a stump without a hand.', fix: 'Draw a hand.' }] } : {}),
    });
    expect(requests.filter(page => page === 1)).toHaveLength(1);
    expect(result.pages.get(1)).toMatchObject({ status: 'flawed', salvaged: true });
    expect(result.pages.get(1)?.history?.at(-1)?.kind).toBe('series-best-attempt');
    expect(requests.filter(page => page === 2)).toHaveLength(2);
    expect(result.pages.get(2)?.status).toBe('passed');
    expect(result.regenerated).toEqual([2]);
  });
  test('an object fault is redrawn once, then the sound picture is printed instead of an empty page', async () => {
    const drawn: Record<number, number> = {};
    const draw = (policy?: any) => generateSeriesImages({
      illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'object-fault', visionModel: 'test', pageTexts: {}, chapterByPage: { 1: 1, 2: 2, 3: 3 },
      ...(policy ? { policy } : {}), buildReference: async () => ({ urls: [] } as any),
      provider: async r => { drawn[r.page] = (drawn[r.page] || 0) + 1; return { url: `https://example.test/${r.page}-${drawn[r.page]}.webp` }; },
      llm: async r => imageReview(r.stage, r.stage.startsWith('series-image-qa-1-') ? { reviewVersion: 3, observedFigures: [{ position: 'left', appearance: 'the dragon', matchedId: 'lead' }, { position: 'right', appearance: 'the child', matchedId: 'kid' }],
        recognizableById: { lead: true, kid: true }, anatomyOkById: { lead: true, kid: true }, visibleHandsById: { lead: [], kid: [] }, sceneCompatible: true, materialContradiction: false,
        defects: [{ kind: 'continuity', detail: 'The slot is broad rather than narrow.', fix: 'Draw a narrow slot.', blocking: true }] } : {}),
    });
    const result = await draw();
    expect(drawn[1]).toBe(2);
    expect(result.pages.get(1)).toMatchObject({ status: 'flawed', salvaged: true });
    expect(result.pages.get(1)?.history?.at(-1)?.notes?.[0]).toContain('nur ein Gegenstand');
    expect(result.imagesGenerated).toBe(4);
    delete drawn[1];
    // The dearer second way spends no redraw on it at all.
    const second = await draw({ imageRetries: 3, imageConcurrency: 7, maxImageCalls: 12, objectFaultRedraws: 0 });
    expect(drawn[1]).toBe(1);
    expect(isPublishable(second.pages.get(1))).toBe(true);
  });
  test('a provider that refuses the key is asked once per picture, not again and again (80c6084e)', async () => {
    let calls = 0;
    const result = await generateSeriesImages({
      illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'refused-key', visionModel: 'test', pageTexts: {},
      buildReference: async () => ({ urls: [] } as any), provider: async () => { calls++; return { refused: true, httpStatus: 401 }; }, llm: async r => imageReview(r.stage),
    });
    expect(calls).toBe(4);
    expect(result.imagesGenerated).toBe(0);
    expect(result.pages.get(1)?.errors).toEqual(['series_provider_http_401']);
  });
  test('the quoted paragraph, not the named number, places the picture (e83e44e2)', () => {
    const long = pages.map(p => ({ ...p, content: Array.from({ length: 16 }, (_, i) => i === 5 ? 'Alexander hob gerade ein Fähnchen. Dessen Papier faltete sich hinter ihr Ohr.' : `Absatz ${i + 1} erzählt etwas.`).join('\n\n') }));
    const raw = rawPlan(); raw.pages.forEach(p => { p.paragraph = 16; p.storyQuote = 'Dessen Papier faltete sich hinter ihr Ohr.'; });
    expect(validateSeriesShots(raw, long, entities, 'lead').pages[0]).toMatchObject({ paragraph: 6 });
    // A quote across two paragraphs counts at its last sentence; an unquoted page keeps the named paragraph.
    raw.pages[0].storyQuote = 'Absatz 9 erzählt etwas. Absatz 10 erzählt etwas.';
    expect(validateSeriesShots(raw, long, entities, 'lead').pages[0]).toMatchObject({ paragraph: 10 });
    raw.pages[0].storyQuote = 'Ein im Kapitel nicht vorhandener Satz.';
    expect(validateSeriesShots(raw, long, entities, 'lead').pages[0]).toMatchObject({ paragraph: 16 });
  });
  test('a cross-paragraph quote ends at its full source span, not an earlier repeated last sentence', () => {
    const sourcePages = pages.map(p => ({ ...p, content: 'Nora hielt den Griff.\n\nFunkelflug zog am langen Seil.\n\nNora hielt den Griff.\n\nDanach ging die Tür auf.' }));
    const raw = rawPlan();
    raw.pages.forEach(p => { p.paragraph = 4; p.storyQuote = 'Funkelflug zog am langen Seil. Nora hielt den Griff.'; });
    expect(validateSeriesShots(raw, sourcePages, entities, 'lead').pages.every(p => p.paragraph === 3)).toBe(true);
    raw.pages.forEach(p => { p.paragraph = 3; p.storyQuote = 'Nora hielt den Griff.'; });
    expect(validateSeriesShots(raw, sourcePages, entities, 'lead').pages.every(p => p.paragraph === 3)).toBe(true);
  });
  test('a concrete seated moment is drawable without paying to replace it with an invented mishap', () => {
    const raw = rawPlan();
    raw.pages[0].visualBeat.action = 'sits beside the child on the bench';
    raw.pages[0].visualBeat.result = 'both figures sit together beside the workshop';
    expect(() => validateSeriesShots(raw, pages, entities, 'lead')).not.toThrow();
    raw.pages[0].visualBeat.action = 'decides to be a better friend';
    expect(() => validateSeriesShots(raw, pages, entities, 'lead')).toThrow('Gesprächshandlung');
  });
  test('a one-word paragraph borrows its neighbour as evidence instead of failing the plan', () => {
    const short = pages.map(p => ({ ...p, content: 'Pia prüfte die neue Leine mit einem Griff.\n\n„Hält.“\n\nDas Ende.' }));
    const raw = rawPlan(); raw.pages.forEach(p => { p.storyQuote = 'Ein im Kapitel nicht vorhandener Satz.'; });
    expect(validateSeriesShots(raw, short, entities, 'lead').pages[0]).toMatchObject({ storyQuote: 'Pia prüfte die neue Leine mit einem Griff. „Hält.“' });
  });
  test('a page planned twice keeps one picture instead of failing the plan', () => {
    const raw: any = rawPlan();
    // The first proposal for page 1 is speech only; the second one is drawn.
    raw.pages = [{ ...raw.pages[0], visualBeat: { ...raw.pages[0].visualBeat, action: 'agrees to wait' } }, ...raw.pages];
    const plan = validateSeriesShots(raw, pages, entities, 'lead');
    expect(plan.pages.map(p => p.page)).toEqual([1, 2, 3]);
    expect((plan.pages[0] as any).visualBeat.action).toBe('pulls the bell rope down');
    raw.pages = raw.pages.filter((p: any) => p.page !== 2);
    expect(() => validateSeriesShots(raw, pages, entities, 'lead')).toThrow('genau ein Bild je Leseabschnitt');
  });
  test('a paraphrased model quote is replaced by actual source evidence before drawing', () => {
    const raw = rawPlan(); raw.pages[0].storyQuote = 'Ein im Kapitel nicht vorhandener Satz.';
    expect(validateSeriesShots(raw, pages, entities, 'lead').pages[0]).toMatchObject({ storyQuote: 'Die Glocke bewegte sich.' });
  });
  test('speech-only plans and a uniform sequence of portrait framings are rejected before drawing', () => {
    const passive = rawPlan(); passive.pages[1].visualBeat.action = 'agrees to take the shorter route';
    expect(() => validateSeriesShots(passive, pages, entities, 'lead')).toThrow('körperliche Handlung');
    // Story 439d746c: a uniform plan is varied in place instead of paying for a whole plan repair.
    const uniform = rawPlan(); uniform.pages.forEach(p => p.visualBeat.framing = 'medium');
    const varied = validateSeriesShots(uniform, pages, entities, 'lead');
    expect(varied.pages.map(p => (p as any).visualBeat.framing)).toEqual(['medium', 'medium', 'close']);
    expect(varied.pages.map(p => p.scene)).toEqual(uniform.pages.map(p => p.scene));
    const wrongActor = rawPlan(); wrongActor.pages[0].visualBeat.actorId = 'off-panel-child';
    expect(() => validateSeriesShots(wrongActor, pages, entities, 'lead')).toThrow('körperliche Handlung');
  });
  test('written clue text does not enlarge a hand-sized location token into a table', () => {
    const shot = { page: 2, onStage: ['kid'], scene: 'Nora scrubs a clay location tile with a damp cloth. The letters T and STEG appear after BUCH on the tile. Ben leans closer.', visualBeat: { ...beat('close'), actorId: 'kid', action: 'rubs the dirty place tile clean', result: 'the letters T and STEG appear after BUCH' } };
    const rendered = seriesPaintableMoment(shot as any);
    expect(rendered.scene).toContain('palm-sized clay token');
    expect(rendered.scene).not.toContain('STEG');
    expect(rendered.fact).toContain('clean patch');
    expect(rendered.fact).not.toContain('letters');
  });
  test('lettering and notices in a caption reach the painter as plain painted surfaces (1a2fa8a4, 3ca4f3d5)', () => {
    const board = seriesPaintableMoment({ page: 5, onStage: ['kid'], scene: 'Tilda has set the painted wooden front against the wall, its yellow lettering turned toward the masonry.', visualBeat: { ...beat('medium'), actorId: 'kid', action: 'leans over the open box', result: 'the demonstration notice flutters behind him' } } as any);
    expect(board.scene).toContain('its yellow painted stripes turned toward the masonry');
    expect(board.scene).not.toMatch(/lettering/i);
    expect(board.fact).toContain('the demonstration sheet of paper flutters');
  });
  test('a literal quote survives straight quotation marks and dashes', () => {
    const spoken = pages.map(p => ({ ...p, content: 'Ein Absatz.\n\n„Hallo“, sagte Adrian – und grinste…\n\nDas Ende.' }));
    const raw = rawPlan(); raw.pages.forEach(p => { p.storyQuote = '"Hallo", sagte Adrian - und grinste...'; });
    expect(validateSeriesShots(raw, spoken, entities, 'lead').pages[0]).toMatchObject({ storyQuote: '"Hallo", sagte Adrian - und grinste...' });
  });
  test('a cover is not checked against unrelated chapter-opening actions; chapter evidence stays available', async () => {
    const reviews: any[] = [], drawings: any[] = [];
    await generateSeriesImages({ illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'cover-scope', provider: async r => { drawings.push(r); return { url: 'https://example.test/image.webp' }; }, llm: async r => { reviews.push(r); return imageReview(r.stage); }, visionModel: 'test', pageTexts: { 1: 'An earlier footprint gag.\n\nDie Glocke bewegte sich.' }, buildReference: async () => ({ urls: ['data:image/jpeg;base64,AA=='] } as any) });
    const coverReview = reviews.find(r => r.stage === 'series-image-qa-0-1');
    const chapterReview = reviews.find(r => r.stage === 'series-image-qa-1-1');
    const chapterDrawing = drawings.find(d => d.page === 1);
    expect(coverReview.user).toContain('COVER:');
    expect(coverReview.user).not.toContain('earlier footprint gag');
    expect(chapterReview.user).toContain('Die Glocke bewegte sich.');
    expect(chapterReview.user).toContain('slot 2 = kid');
    expect(chapterDrawing.prompt).toContain('slot 2 (right portrait) is ONLY Nora');
    expect(chapterDrawing.referenceImages).toHaveLength(1); // Only the existing shared sheet; no competing style characters or individual private exports.
  });
  test('repairs go to a failed chapter before a failed cover', async () => {
    const result = await generateSeriesImages({ illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'chapter-first', provider: async () => ({ url: 'https://example.test/image.webp' }), llm: async r => imageReview(r.stage, r.stage.includes('qa-0-') ? { defects: [{ kind: 'safety', detail: 'A child is beneath an unsupported load.', fix: 'Move the child clear.' }] } : r.stage.includes('qa-1-1') ? { primaryActionClear: false, sceneMatch: 0.4, defects: [{ kind: 'story', detail: 'The selected exchange is absent.', fix: 'Show the selected exchange.' }] } : {}), visionModel: 'test', pageTexts: {}, buildReference: async () => ({ urls: [] } as any) });
    expect(result.imageCalls).toBe(8);
    expect(result.regenerated).toEqual([1, 0, 0, 0]);
    expect(result.pages.get(1)?.status).toBe('passed');
    expect(result.cover?.status).toBe('failed');
  });
  test('a failed targeted edit gets one independently reviewed fresh variant within the shared budget', async () => {
    const requests: any[] = [];
    const result = await generateSeriesImages({
      illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'fresh-variant',
      visionModel: 'test', pageTexts: {}, chapterByPage: { 1: 1, 2: 2, 3: 3 },
      buildReference: async () => ({ urls: ['data:image/jpeg;base64,AA=='] } as any),
      provider: async request => {
        requests.push(request);
        return { url: `https://example.test/scene-${request.page}-${requests.filter(r => r.page === request.page).length}.webp`, costUSD: 0.0025 };
      },
      llm: async r => imageReview(r.stage, r.stage === 'series-image-qa-1-1' || r.stage === 'series-image-qa-1-2'
        ? { defects: [{ kind: 'identity', detail: 'A second dragon appears.', fix: 'Show the dragon exactly once.' }] } : {}),
    });
    const attempts = requests.filter(r => r.page === 1);
    expect(attempts).toHaveLength(3);
    expect(attempts[1].referenceImages).toEqual(['https://example.test/scene-1-1.webp', 'data:image/jpeg;base64,AA==']);
    expect(attempts[2].referenceImages).toEqual(['data:image/jpeg;base64,AA==']);
    expect(attempts[2].prompt).not.toContain('existing scene to edit');
    expect(attempts[2].seed).not.toBe(attempts[1].seed);
    expect(result.pages.get(1)?.status).toBe('passed');
    expect(result.pages.get(1)?.history?.map(h => h.status)).toEqual(['failed', 'failed', 'passed']);
    expect(result.regenerated).toEqual([1, 1]);
    expect(result.imageCalls).toBe(6);
    expect(result.imageCostUSD).toBeCloseTo(0.015);
  });
  test('a pictureless chapter can use a simpler moment grounded in the same paragraph', async () => {
    const requests: any[] = [];
    const story = 'Ein Absatz.\n\nFunkelflug zieht das Glockenseil. Die Glocke bewegt sich.\n\nDas Ende.';
    const result = await generateSeriesImages({
      illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'simpler-moment',
      visionModel: 'test', pageTexts: { 1: story }, chapterByPage: { 1: 1, 2: 2, 3: 3 },
      buildReference: async () => ({ urls: ['data:image/jpeg;base64,AA=='] } as any),
      provider: async r => { requests.push(r); return { url: `https://example.test/${r.page}-${requests.length}.webp` }; },
      llm: async r => {
        if (r.stage === 'series-picture-rescue-plan') return response(JSON.stringify({ pages: [{ page: 1, onStage: ['lead'], storyQuote: 'Funkelflug zieht das Glockenseil.', scene: 'Funkelflug pulls the bell rope.', visualBeat: { actorId: 'lead', action: 'pulls the bell rope down', result: 'the bell starts to swing overhead', framing: 'medium' } }] }));
        if (r.stage === 'series-image-qa-1-1' || r.stage === 'series-image-qa-1-2') return imageReview(r.stage, { defects: [{ kind: 'identity', detail: 'The dragon is duplicated.', fix: 'Show only one dragon.' }] });
        return imageReview(r.stage, r.stage === 'series-image-qa-1-3' ? { visibleIds: ['lead'] } : {});
      },
    });
    const last = requests.filter(r => r.page === 1).at(-1);
    expect(last.prompt).toContain('pulls the bell rope');
    expect(last.prompt).toContain('A solitary scene with exactly one character');
    expect(last.prompt).not.toContain('unnamed animals or crowds');
    expect(last.prompt).not.toContain('Show only one dragon.');
    expect(result.pages.get(1)?.history?.at(-1)?.kind).toBe('simplified-scene-repair');
    expect(result.pages.get(1)?.status).toBe('passed');
    expect(result.imageCalls).toBe(6);
  });
  test('an invented rescue quote is ignored and cannot replace the original scene', async () => {
    const requests: any[] = [];
    const result = await generateSeriesImages({
      illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'unfounded-rescue',
      visionModel: 'test', pageTexts: { 1: 'Ein Absatz.\n\nDie Glocke bewegte sich.\n\nDas Ende.' }, chapterByPage: { 1: 1, 2: 2, 3: 3 },
      buildReference: async () => ({ urls: [] } as any), provider: async r => { requests.push(r); return { url: 'https://example.test/image.webp' }; },
      llm: async r => r.stage === 'series-picture-rescue-plan'
        ? response(JSON.stringify({ pages: [{ page: 1, onStage: ['lead'], storyQuote: 'Ein erfundener Satz steht hier.', scene: 'A fabricated green apple is sitting in the middle of a sunny meadow by the mountain.', visualBeat: beat() }] }))
        : imageReview(r.stage, r.stage === 'series-image-qa-1-1' || r.stage === 'series-image-qa-1-2' ? { primaryActionClear: false, sceneMatch: 0.4 } : {}),
    });
    expect(requests.filter(r => r.page === 1).at(-1).prompt).not.toContain('fabricated green apple');
    expect(result.pages.get(1)?.history?.at(-1)?.kind).toBe('same-scene-repair');
  });
  test('the single repair edits the readable existing scene while retaining the shared identity sheet', async () => {
    const requests: any[] = [];
    const result = await generateSeriesImages({ illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'edit', provider: async r => { requests.push(r); return { url: `bucket://story/${r.page}.webp`, viewUrl: `https://example.test/scene-${r.page}.webp` }; }, llm: async r => imageReview(r.stage, r.stage === 'series-image-qa-1-1' ? { defects: [{ kind: 'anatomy', detail: 'The child has an extra hand.', fix: 'Give the child two hands holding the handle.' }] } : {}), visionModel: 'test', pageTexts: {}, buildReference: async () => ({ urls: ['data:image/jpeg;base64,AA=='] } as any) });
    expect(requests).toHaveLength(5);
    expect(requests[4].referenceImages).toEqual(['https://example.test/scene-1.webp', 'data:image/jpeg;base64,AA==']);
    expect(requests[4].prompt).toContain('Image 1 is the existing scene to edit');
    expect(requests[4].prompt).toContain('Image 2 is only the identity sheet');
    expect(requests[4].referenceRegions.map((r: any) => r.referenceIndex)).toEqual([1, 1]);
    expect(result.pages.get(1)?.status).toBe('passed');
    expect(result.pages.get(1)?.history?.at(-1)?.kind).toBe('targeted-scene-edit');
  });
  test('a picture split into sheet-like panels fails although the reader passed it, and is redrawn instead of edited', async () => {
    const requests: any[] = [];
    const result = await generateSeriesImages({ illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'panels',
      provider: async r => { requests.push(r); return { url: `bucket://story/${r.page}-${requests.length}.webp`, viewUrl: `https://example.test/scene-${r.page}-${requests.length}.webp` }; },
      panelCheck: async url => url === 'https://example.test/scene-1-2.webp',
      llm: async r => imageReview(r.stage), visionModel: 'test', pageTexts: {}, buildReference: async () => ({ urls: ['data:image/jpeg;base64,AA=='] } as any) });
    const page1 = requests.filter(r => r.page === 1);
    expect(page1).toHaveLength(2);
    expect(page1[1].prompt).not.toContain('Image 1 is the existing scene to edit');
    expect(page1[1].prompt).toContain('ONE continuous full-bleed scene');
    // Stories 1a2fa8a4 and 439d746c: halves named in the prompt came back as two panels. The sheet's portraits are named
    // instead, two figures share one place from the first attempt, and after a split no position is named at all.
    expect(page1[0].prompt).toContain('slot 1 (left portrait)');
    expect(page1[0].prompt).not.toMatch(/left half|right half/);
    expect(page1[0].prompt).toContain('share ONE place close together');
    expect(page1[1].prompt).not.toContain('left portrait');
    expect(page1[1].prompt).toContain('share ONE place close together');
    expect(result.pages.get(1)?.history?.[0].notes).toContain('The picture is split into separate panels like the identity sheet.');
    expect(result.pages.get(1)?.status).toBe('passed');
  });
  test('a doubled figure is recast in a new scene, because an edit returned the same picture (pilot Funkelflug 1)', async () => {
    const requests: any[] = [];
    const result = await generateSeriesImages({ illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities, seed: 'recast',
      provider: async r => { requests.push(r); return { url: `bucket://story/${r.page}.webp`, viewUrl: `https://example.test/scene-${r.page}.webp` }; },
      llm: async r => imageReview(r.stage, r.stage === 'series-image-qa-1-1' ? { visibleIds: ['lead', 'kid', 'kid'] } : {}),
      visionModel: 'test', pageTexts: {}, buildReference: async () => ({ urls: ['data:image/jpeg;base64,AA=='] } as any) });
    const page1 = requests.filter(r => r.page === 1);
    expect(page1).toHaveLength(2);
    expect(page1[1].prompt).not.toContain('Image 1 is the existing scene to edit');
    expect(page1[1].referenceImages).toEqual(['data:image/jpeg;base64,AA==']);
    expect(result.pages.get(1)?.status).toBe('passed');
  });
  test('bounding boxes scale children shorter than adults, vary across chapters and support three figures', () => {
    const captainAndKids: VisualEntity[] = [
      { id: 'captain', name: 'Kapitän Blubbert', kind: 'character', role: 'cast', species: 'human', isHuman: true, appearance: 'old sailor with white beard', forbidden: [], referenceUrl: 'https://example.test/captain.webp' },
      { id: 'kid1', name: 'Adrian', kind: 'character', role: 'hero', species: 'human', isHuman: true, appearance: 'blond boy', forbidden: [], referenceUrl: 'https://example.test/kid1.webp' },
      { id: 'kid2', name: 'Alexander', kind: 'character', role: 'hero', species: 'human', isHuman: true, appearance: 'brown-haired boy', forbidden: [], referenceUrl: 'https://example.test/kid2.webp' },
    ];
    const ch1 = seriesReferenceRegions(captainAndKids.slice(0, 2), { actorId: 'kid1', action: 'lifts the rope', result: 'the rope rises', framing: 'medium' }, 0, undefined, 1);
    const ch2 = seriesReferenceRegions(captainAndKids.slice(0, 2), { actorId: 'kid1', action: 'lifts the rope', result: 'the rope rises', framing: 'medium' }, 0, undefined, 2);
    // Child top is lower in frame (larger y0) than adult top so the child never towers over the adult.
    expect(ch1[1].targetBox[0]).toBeGreaterThan(ch1[0].targetBox[0]);
    // Consecutive chapters flip left/right default placement to avoid repetitive 50/50 split-screens.
    expect(ch1[0].targetBox[1]).not.toBe(ch2[0].targetBox[1]);
    // Three characters (lead + both sibling avatars) are supported on one sheet.
    const trio = seriesReferenceRegions(captainAndKids, { actorId: 'captain', action: 'holds the wheel', result: 'the boat turns', framing: 'wide' }, 0, undefined, 1);
    expect(trio).toHaveLength(3);
  });
});

// User proposal 2026-11-04: picture + complete prompt → Luna writes the corrected scene → a fresh picture → a new check.
describe('a redraw from a corrected prompt', () => {
  const rewrite = { cause: 'The caption gave Nora the rope and the handle at once.', scene: 'In the mountain hut Funkelflug pulls the bell rope with both claws while Nora stands by the doorway and catches the swinging wooden handle in her open hands.', action: 'pulls the bell rope with both claws', result: "the wooden handle swings into Nora's open hands", framing: 'medium', onStage: ['lead', 'kid'] };

  test('Luna reads the failed picture with its complete prompt; the redraw paints her scene fresh, without fix sentences', async () => {
    const drawings: any[] = [], requests: any[] = [];
    const result = await generateSeriesImages({ illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities,
      imageModel: 'runware:400@6', seed: 'rewrite', visionModel: 'luna', pageTexts: { 1: pages[0].content },
      buildReference: async () => ({ urls: ['https://example.test/identities.jpg'], mode: 'sprite', subjects: [] }),
      provider: async r => { drawings.push(r); return { url: `https://example.test/drawing-${drawings.length}.webp` }; },
      llm: async r => {
        requests.push(r);
        if (r.stage.startsWith('series-image-rewrite')) return response(JSON.stringify(rewrite));
        return imageReview(r.stage, r.stage === 'series-image-qa-1-1' ? { defects: [{ kind: 'anatomy', detail: 'Nora has a third hand.', fix: 'Give Nora two hands.' }] } : {});
      },
      policy: { maxImageCalls: 8, imageRetries: 1, imageConcurrency: 1 },
    });
    const [first, redraw] = drawings.filter(r => r.page === 1);
    const ask = requests.find(r => r.stage === 'series-image-rewrite-1-2');
    expect(ask.model).toBe('luna');
    expect(ask.imageInputs).toEqual([`https://example.test/drawing-${drawings.indexOf(first) + 1}.webp`, 'https://example.test/identities.jpg']);
    expect(ask.user).toContain('Nora has a third hand.');
    expect(ask.user).toContain(first.prompt);
    expect(ask.user).toContain('Die Glocke bewegte sich.');
    expect(ask.system).toContain('ignores negations');
    // A fresh picture, not an edit of the faulty one, and the faults are not named again.
    expect(redraw.logStage).toBe('series-image-chapter');
    expect(redraw.referenceImages).toEqual(['https://example.test/identities.jpg']);
    expect(redraw.prompt.startsWith('In the mountain hut Funkelflug pulls the bell rope')).toBe(true);
    expect(redraw.prompt).toContain('Funkelflug pulls the bell rope with both claws');
    expect(redraw.prompt).not.toContain('Correct these observed problems');
    expect(redraw.prompt).not.toContain('third hand');
    const page = result.pages.get(1)!;
    expect(page.status).toBe('passed');
    expect(page.history?.map(h => h.kind)).toEqual(['series-scene', 'prompt-rewrite', 'rewritten-scene']);
    expect(page.history?.[1].notes).toEqual([rewrite.cause]);
  });

  test('a rewrite keeps the moment, the actor and at most one figure less; anything unusable keeps the old repair', () => {
    const shot = validateSeriesShots(rawPlan(), pages, entities, 'lead').pages[0];
    expect(readSeriesShotRewrite(rewrite, shot)?.scene).toBe(rewrite.scene);
    expect(readSeriesShotRewrite(rewrite, shot)?.paragraph).toBe(shot.paragraph);
    expect(readSeriesShotRewrite({ ...rewrite, onStage: ['kid'] }, shot)?.onStage).toEqual(['lead', 'kid']);
    expect(readSeriesShotRewrite({ ...rewrite, onStage: ['lead', 'kid', 'stranger'] }, shot)?.onStage).toEqual(['lead', 'kid']);
    // Two figures less is too much: the scene is used with its whole cast.
    expect(readSeriesShotRewrite({ ...rewrite, onStage: ['lead'] }, { ...shot, onStage: ['lead', 'kid', 'pia'] })?.onStage).toEqual(['lead', 'kid', 'pia']);
    expect(readSeriesShotRewrite({ ...rewrite, onStage: ['lead', 'kid'] }, { ...shot, onStage: ['lead', 'kid', 'pia'] })?.onStage).toEqual(['lead', 'kid']);
    expect(readSeriesShotRewrite({ ...rewrite, action: 'looks at the rope' }, shot)).toBeUndefined();
    expect(readSeriesShotRewrite({ ...rewrite, scene: 'Too short.' }, shot)).toBeUndefined();
    expect(readSeriesShotRewrite({ ...rewrite, framing: 'panorama' }, shot)).toBeUndefined();
    expect(readSeriesShotRewrite(null, shot)).toBeUndefined();
  });

  test('the complete corrected prompt replaces the code-built one; the slot list, the style and the wordless line come back from the code', async () => {
    const complete = 'Inside the mountain hut, Funkelflug stands at the left and pulls the bell rope down with both claws. Nora stands at the right by the open doorway and catches the swinging wooden handle in her two open hands. The only figures in the picture are Funkelflug and Nora. Nora has two arms and two hands with five fingers each. The wooden handle is a short round beech grip on a thick hemp rope.';
    const drawings: any[] = [];
    await generateSeriesImages({ illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities,
      imageModel: 'runware:400@6', seed: 'rewrite-complete', visionModel: 'luna', pageTexts: { 1: pages[0].content },
      buildReference: async () => ({ urls: ['https://example.test/identities.jpg'], mode: 'sprite', subjects: [] }),
      provider: async r => { drawings.push(r); return { url: `https://example.test/complete-${drawings.length}.webp` }; },
      llm: async r => {
        if (r.stage.startsWith('series-image-rewrite')) return response(JSON.stringify({ ...rewrite, prompt: `${complete}
IDENTITY SHEET, image 1: copied by mistake.` }));
        return imageReview(r.stage, r.stage === 'series-image-qa-1-1' ? { defects: [{ kind: 'anatomy', detail: 'Nora has a third hand.', fix: 'Give Nora two hands.' }] } : {});
      },
      policy: { maxImageCalls: 8, imageRetries: 1, imageConcurrency: 1 },
    });
    const [first, redraw] = drawings.filter(r => r.page === 1);
    expect(first.prompt).toContain('Exactly 2 foreground characters, each shown once');
    expect(first.prompt).not.toContain('No additional foreground children');
    expect(redraw.prompt.startsWith(complete)).toBe(true);
    expect(redraw.prompt).not.toContain('No additional foreground children');
    expect(redraw.prompt).not.toContain('copied by mistake');
    expect(redraw.prompt.match(/IDENTITY SHEET, image 1: slot 1/g)).toHaveLength(1);
    // Pilot 2026-11-04: without the identity binding Nora lost her glasses and the sheet's portraits floated over the scene.
    const binding = /Keep each face, hair, species and outfit with its OWN person[^\n]*one continuous full-bleed setting/;
    expect(first.prompt).toContain('Keep each face, hair, species and outfit with its OWN person');
    expect(redraw.prompt).toMatch(binding);
    expect(redraw.prompt).toContain('Nora has an ordinary human silhouette');
    expect(redraw.prompt).toContain('A wordless illustration.');
    expect(redraw.prompt).toContain('Use the shared Talea Originals medium');
  });

  test('a complete prompt that forgets a figure of the cast is not used', () => {
    const prompt = 'Inside the mountain hut Funkelflug pulls the bell rope down with both claws while the handle swings across the room toward the open doorway. '.repeat(3);
    expect(seriesRewrittenPrompt(prompt, ['Funkelflug', 'Nora'])).toBeUndefined();
    expect(seriesRewrittenPrompt(prompt + ' Nora catches it.', ['Funkelflug', 'Nora'])).toContain('Nora catches it.');
    expect(seriesRewrittenPrompt('Too short with Nora and Funkelflug.', ['Funkelflug', 'Nora'])).toBeUndefined();
    const shot = validateSeriesShots(rawPlan(), pages, entities, 'lead').pages[0];
    expect((readSeriesShotRewrite({ ...rewrite, prompt }, shot, { lead: 'Funkelflug', kid: 'Nora' }) as any).promptOverride).toBeUndefined();
    expect(readSeriesShotRewrite({ ...rewrite, prompt }, shot, { lead: 'Funkelflug', kid: 'Nora' })?.scene).toBe(rewrite.scene);
  });

  // Pilot 2026-11-04 (Blubbert, chapter 5): the one-figure rescue inherited Luna's two-figure prompt from the wave before.
  test('the one-figure rescue paints its own solitary scene, never an earlier rewritten prompt', async () => {
    const complete = 'Inside the mountain hut, Funkelflug stands at the left and pulls the bell rope down with both claws. Nora stands at the right by the open doorway and catches the swinging wooden handle in her two open hands. The only figures in the picture are Funkelflug and Nora. The wooden handle is a short round beech grip on a thick hemp rope.';
    const drawings: any[] = [];
    const result = await generateSeriesImages({ illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities,
      imageModel: 'runware:400@6', seed: 'rewrite-then-rescue', visionModel: 'luna', chapterByPage: { 1: 1, 2: 2, 3: 3 },
      pageTexts: { 1: 'Ein Absatz.\n\nFunkelflug zieht das Glockenseil. Die Glocke bewegt sich.\n\nDas Ende.' },
      buildReference: async () => ({ urls: ['https://example.test/identities.jpg'], mode: 'sprite', subjects: [] }),
      provider: async r => { drawings.push(r); return { url: `https://example.test/rescue-${drawings.length}.webp` }; },
      llm: async r => {
        if (r.stage.startsWith('series-image-rewrite')) return response(JSON.stringify({ ...rewrite, prompt: complete }));
        if (r.stage === 'series-picture-rescue-plan') return response(JSON.stringify({ pages: [{ page: 1, onStage: ['lead'], storyQuote: 'Funkelflug zieht das Glockenseil.', scene: 'Funkelflug pulls the bell rope.', visualBeat: { actorId: 'lead', action: 'pulls the bell rope down', result: 'the bell starts to swing overhead', framing: 'medium' } }] }));
        if (r.stage === 'series-image-qa-1-1' || r.stage === 'series-image-qa-1-2') return imageReview(r.stage, { defects: [{ kind: 'identity', detail: 'The dragon is duplicated.', fix: 'Show only one dragon.' }] });
        return imageReview(r.stage, r.stage === 'series-image-qa-1-3' ? { visibleIds: ['lead'] } : {});
      },
    });
    const [, rewritten, rescue] = drawings.filter(r => r.page === 1);
    expect(rewritten.prompt.startsWith(complete)).toBe(true);
    expect(rescue.prompt).toContain('A solitary scene with exactly one character');
    expect(rescue.prompt).not.toContain('The only figures in the picture are Funkelflug and Nora');
    const kinds = result.pages.get(1)?.history?.map(h => h.kind);
    expect(kinds?.at(-1)).toBe('simplified-scene-repair');
    expect(kinds?.filter(kind => kind === 'prompt-rewrite')).toHaveLength(1);
  });

  test('TALEA_SERIES_PROMPT_REWRITE=off keeps the old ladder: an edit of the faulty picture', async () => {
    process.env.TALEA_SERIES_PROMPT_REWRITE = 'off';
    try {
      const drawings: any[] = [], stages: string[] = [];
      await generateSeriesImages({ illustrations: validateSeriesShots(rawPlan(), pages, entities, 'lead'), entities,
        imageModel: 'runware:400@6', seed: 'rewrite-off', visionModel: 'luna', pageTexts: {},
        buildReference: async () => ({ urls: ['https://example.test/identities.jpg'], mode: 'sprite', subjects: [] }),
        provider: async r => { drawings.push(r); return { url: `https://example.test/off-${drawings.length}.webp` }; },
        llm: async r => { stages.push(r.stage); return imageReview(r.stage, r.stage === 'series-image-qa-1-1' ? { defects: [{ kind: 'anatomy', detail: 'Nora has a third hand.', fix: 'Give Nora two hands.' }] } : {}); },
        policy: { maxImageCalls: 8, imageRetries: 1, imageConcurrency: 1 },
      });
      expect(stages.some(stage => stage.startsWith('series-image-rewrite'))).toBe(false);
      expect(drawings.some(r => r.logStage === 'series-image-edit')).toBe(true);
    } finally {
      delete process.env.TALEA_SERIES_PROMPT_REWRITE;
    }
  });
});
