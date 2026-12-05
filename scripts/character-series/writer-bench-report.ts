/**
 * Report of the writer benchmark: text measures, pipeline outcome, costs and the blind judges' grades per model.
 * "Fremdurteil" leaves out the judge of the writer's own family (Sol judges OpenAI, Opus Anthropic, Gemini Google).
 *
 *   bun run scripts/character-series/writer-bench-report.ts --root Logs/writer-bench-2026-12-04
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const opt = (name: string, fallback = '') => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const root = resolve(opt('--root', 'Logs/writer-bench-2026-12-04'));
const CRITERIA = ['humor', 'spannung', 'logik', 'verstaendlichkeit', 'sprache', 'figuren', 'gefuehl', 'aufloesung', 'serientreue', 'vorlesefreude'];
const CRITERIA_DE: Record<string, string> = { humor: 'Humor', spannung: 'Spannung', logik: 'Logik', verstaendlichkeit: 'Verständl.', sprache: 'Sprache', figuren: 'Figuren', gefuehl: 'Gefühl', aufloesung: 'Auflösung', serientreue: 'Serientreue', vorlesefreude: 'Vorlesefreude' };
const JUDGE_FAMILY: Record<string, string> = { sol: 'openai', opus: 'anthropic', gemini: 'google' };
const FAMILY: Record<string, string> = { 'sol-6.2': 'openai', 'sol-6.1': 'openai', 'terra-6.1': 'openai', 'opus-5.5': 'anthropic', 'sonnet-5.5': 'anthropic', 'haiku-5.5': 'anthropic', 'gemini-4-neon': 'google', 'gemini-4-hydrogen': 'google' };
const NAME: Record<string, string> = { 'sol-6.2': 'Sol 6.2', 'sol-6.1': 'Sol 6.1 (Produktion laut Code)', 'opus-5.5': 'Opus 5.5', 'sonnet-5.5': 'Sonnet 5.5', 'gemini-4-neon': 'Gemini 4 Neon', 'gemini-4-hydrogen': 'Gemini 4 Hydrogen', 'haiku-5.5': 'Haiku 5.5', 'qwen4-max': 'Qwen4 Max', 'terra-6.1': 'Terra 6.1', 'minimax-m4': 'MiniMax M4', 'mistral-large-4': 'Mistral Large 4', 'deepseek-v4.1-flash': 'DeepSeek V4.1 Flash' };
const PRICE: Record<string, string> = { 'sol-6.2': '2 / 10', 'sol-6.1': '2 / 10', 'opus-5.5': '4 / 20', 'sonnet-5.5': '2 / 10', 'gemini-4-neon': '3 / 15', 'gemini-4-hydrogen': '1,5 / 7,5', 'haiku-5.5': '0,1 / 0,5', 'qwen4-max': '1,42 / 4,27', 'terra-6.1': '1 / 5', 'minimax-m4': '0,8 / 3,1', 'mistral-large-4': '0,7 / 2,1', 'deepseek-v4.1-flash': '0,02 / 0,2' };

const mean = (xs: number[]) => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;
const sd = (xs: number[]) => { if (xs.length < 2) return NaN; const m = mean(xs); return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1)); };
const de = (x: number, d = 1) => Number.isFinite(x) ? x.toFixed(d).replace('.', ',') : '–';
const usd = (x: number) => Number.isFinite(x) ? (x * 100).toFixed(1).replace('.', ',') + ' ¢' : '–';

function textMeasures(text: string) {
  const words = text.split(/\s+/).filter(w => /\p{L}/u.test(w));
  const sentences = text.split(/(?<=[.!?…])\s+|\n+/).map(s => s.trim()).filter(s => /\p{L}/u.test(s));
  const sentWords = sentences.map(s => s.split(/\s+/).filter(w => /\p{L}/u.test(w)).length);
  const long = words.filter(w => w.replace(/[^\p{L}]/gu, '').length > 6).length;
  const quoted = (text.match(/[„“"»]([^„“"»«]{1,600})[“”"«]/g) || []).join(' ').split(/\s+/).filter(w => /\p{L}/u.test(w)).length;
  return { words: words.length, sentences: sentences.length, avgSentence: mean(sentWords), longSentences: sentWords.filter(n => n > 20).length / Math.max(1, sentWords.length), lix: words.length / Math.max(1, sentences.length) + 100 * long / Math.max(1, words.length), dialogue: quoted / Math.max(1, words.length) };
}

type Run = { label: string; seriesId: string; run: string; status: 'passed' | 'failed'; error?: string; data: any; dir: string };
const runs: Run[] = [];
const isDir = (p: string) => existsSync(p) && statSync(p).isDirectory();
for (const seriesId of readdirSync(root).filter(d => !d.startsWith('_') && d !== 'judging' && isDir(join(root, d)))) {
  for (const label of readdirSync(join(root, seriesId))) {
    const ldir = join(root, seriesId, label);
    if (!isDir(ldir)) continue;
    for (const run of readdirSync(ldir).filter(r => r.startsWith('run-'))) {
      const dir = join(ldir, run);
      if (existsSync(join(dir, 'result.json'))) runs.push({ label, seriesId, run, status: 'passed', data: JSON.parse(readFileSync(join(dir, 'result.json'), 'utf8')), dir });
      else if (existsSync(join(dir, 'failure.json'))) { const f = JSON.parse(readFileSync(join(dir, 'failure.json'), 'utf8')); runs.push({ label, seriesId, run, status: 'failed', error: f.error, data: f, dir }); }
    }
  }
}
const mapping: Record<string, { result: string; label: string; seriesId: string; run: string }> = existsSync(join(root, 'judging/mapping.json')) ? JSON.parse(readFileSync(join(root, 'judging/mapping.json'), 'utf8')) : {};
const grades: Record<string, Record<string, any>> = {}; // storyId -> judge -> grading
for (const judge of Object.keys(JUDGE_FAMILY)) {
  const dir = join(root, 'judging', judge);
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir).filter(f => /^G[0-9A-F]+\.json$/.test(f))) { const g = JSON.parse(readFileSync(join(dir, f), 'utf8')); (grades[g.id] ||= {})[judge] = g; }
}
// Judges differ in strictness; a grade counts as its distance from that judge's mean over all benchmark stories,
// put back on the scale with the mean of the judge means. Without it the lenient judge lifts whoever it may grade.
for (const id of Object.keys(grades)) if (!mapping[id]) delete grades[id];
const judgeMean: Record<string, number> = Object.fromEntries(Object.keys(JUDGE_FAMILY).map(j => [j, mean(Object.values(grades).flatMap(g => g[j] ? [g[j].gesamtnote] : []))]));
const grand = mean(Object.values(judgeMean).filter(Number.isFinite));
const norm = (j: string, note: number) => note - judgeMean[j] + grand;
const idOf = (r: Run) => Object.entries(mapping).find(([, m]) => m.label === r.label && m.seriesId === r.seriesId && m.run === r.run)?.[0];

const labels = [...new Set(runs.map(r => r.label))];
const rows = labels.map(label => {
  const mine = runs.filter(r => r.label === label);
  const passed = mine.filter(r => r.status === 'passed');
  const family = FAMILY[label] || 'other';
  const story = passed.map(r => {
    const text = r.data.pages.map((p: any) => p.content).join('\n\n');
    const first = Object.entries(r.data.findings || {}).find(([k]) => k.startsWith('series-editorial-review-findings'))?.[1] as any;
    const id = idOf(r);
    const g = id ? grades[id] || {} : {};
    const judges = Object.keys(g);
    const foreign = judges.filter(j => JUDGE_FAMILY[j] !== family);
    return { r, id, m: textMeasures(text), firstMajor: (first?.issues || []).filter((i: any) => i.severity === 'major').length, firstMinor: (first?.issues || []).filter((i: any) => i.severity === 'minor').length,
      repairs: r.data.writerStages.filter((w: any) => w.stage !== 'series-author').length, writerUSD: r.data.costs.writerUSD, totalUSD: r.data.costs.costUSD, fits: r.data.costs.fitsProductionTextBudget, seconds: r.data.seconds,
      authorSeconds: r.data.writerStages.find((w: any) => w.stage === 'series-author')?.seconds, g, overall: mean(judges.map(j => g[j].gesamtnote)), foreign: mean(foreign.map(j => g[j].gesamtnote)),
      norm: mean(judges.map(j => norm(j, g[j].gesamtnote))), normForeign: mean(foreign.map(j => norm(j, g[j].gesamtnote))),
      crit: Object.fromEntries(CRITERIA.map(c => [c, mean(judges.map(j => g[j].scores[c]))])), critForeign: Object.fromEntries(CRITERIA.map(c => [c, mean(foreign.map(j => g[j].scores[c]))])),
      errors: mean(judges.map(j => (g[j].logikfehler || 0) + (g[j].sprachfehler || 0))),
      severe: mean(judges.map(j => (g[j].schwaechen || []).filter((w: any) => w.schwere === 'hoch').length)) };
  });
  const perJudge = Object.fromEntries(Object.keys(JUDGE_FAMILY).map(j => [j, mean(story.flatMap(s => s.g[j] ? [s.g[j].gesamtnote] : []))]));
  return { label, name: NAME[label] || label, family, total: mine.length, passed: passed.length, failures: mine.filter(r => r.status === 'failed').map(r => `${r.seriesId}/${r.run}: ${String(r.error).replace(/^Error: /, '').slice(0, 120)}`), story,
    overall: mean(story.map(s => s.overall).filter(Number.isFinite)), overallSd: sd(story.map(s => s.overall).filter(Number.isFinite)), foreign: mean(story.map(s => s.foreign).filter(Number.isFinite)), perJudge,
    norm: mean(story.map(s => s.norm).filter(Number.isFinite)), normForeign: mean(story.map(s => s.normForeign).filter(Number.isFinite)),
    normForeignSe: sd(story.map(s => s.normForeign).filter(Number.isFinite)) / Math.sqrt(story.filter(s => Number.isFinite(s.normForeign)).length),
    crit: Object.fromEntries(CRITERIA.map(c => [c, mean(story.map(s => s.crit[c]).filter(Number.isFinite))])),
    words: mean(story.map(s => s.m.words)), avgSentence: mean(story.map(s => s.m.avgSentence)), lix: mean(story.map(s => s.m.lix)), dialogue: mean(story.map(s => s.m.dialogue)), longSentences: mean(story.map(s => s.m.longSentences)),
    firstMajor: mean(story.map(s => s.firstMajor)), firstMinor: mean(story.map(s => s.firstMinor)), repairs: mean(story.map(s => s.repairs)), writerUSD: mean(story.map(s => s.writerUSD)), totalUSD: mean(story.map(s => s.totalUSD)), fits: story.filter(s => s.fits).length,
    seconds: mean(story.map(s => s.seconds)), authorSeconds: mean(story.map(s => s.authorSeconds).filter(Boolean)), errors: mean(story.map(s => s.errors).filter(Number.isFinite)), severe: mean(story.map(s => s.severe).filter(Number.isFinite)) };
}).sort((a, b) => (Number.isFinite(b.normForeign) ? b.normForeign : -1) - (Number.isFinite(a.normForeign) ? a.normForeign : -1));

// Judge agreement: Spearman over stories graded by both judges.
const rank = (xs: number[]) => { const idx = xs.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]); const r = new Array(xs.length); for (let i = 0; i < idx.length;) { let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++; for (let k = i; k <= j; k++) r[idx[k][1]] = (i + j) / 2 + 1; i = j + 1; } return r; };
const spearman = (a: string, b: string) => { const ids = Object.keys(grades).filter(id => grades[id][a] && grades[id][b]); if (ids.length < 4) return NaN; const x = rank(ids.map(id => grades[id][a].gesamtnote)), y = rank(ids.map(id => grades[id][b].gesamtnote)); const mx = mean(x), my = mean(y); return x.reduce((s, xi, i) => s + (xi - mx) * (y[i] - my), 0) / Math.sqrt(x.reduce((s, xi) => s + (xi - mx) ** 2, 0) * y.reduce((s, yi) => s + (yi - my) ** 2, 0)); };

const L: string[] = [];
L.push('## Rangliste (Gesamtnote 0–10, blind und je Geschichte einzeln bewertet)', '',
  `Sortiert nach dem normierten Fremdurteil: nur Juroren fremder Modellfamilien, jede Note um die Strenge ihres Jurors bereinigt (Jurymittel: Sol ${de(judgeMean.sol, 2)}, Opus ${de(judgeMean.opus, 2)}, Gemini ${de(judgeMean.gemini, 2)}). ± = Standardfehler über die Geschichten des Modells.`, '',
  '| # | Modell | Fremdurteil normiert | Alle Juroren normiert | Sol-Jury | Opus-Jury | Gemini-Jury | bestanden | Schreiberkosten / Geschichte | im Produktionsbudget |', '|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|');
rows.forEach((r, i) => L.push(`| ${i + 1} | ${r.name} | **${de(r.normForeign, 2)}** ±${de(r.normForeignSe, 2)} | ${de(r.norm, 2)} | ${de(r.perJudge.sol, 1)} | ${de(r.perJudge.opus, 1)} | ${de(r.perJudge.gemini, 1)} | ${r.passed}/${r.total} | ${usd(r.writerUSD)} | ${r.fits}/${r.passed} |`));
// Self-preference: how much a judge lifts its own family compared with the other judges (both strictness-corrected).
const families = [...new Set(rows.map(r => r.family))];
L.push('', '## Selbstbevorzugung der Juroren', '', 'Normierte Note des Jurors für Geschichten einer Modellfamilie minus normierte Note der beiden anderen Juroren für dieselben Geschichten.', '', `| Juror | ${families.join(' | ')} |`, `|---|${families.map(() => '---:').join('|')}|`);
for (const j of Object.keys(JUDGE_FAMILY)) L.push(`| ${j} | ${families.map(f => { const ids = rows.filter(r => r.family === f).flatMap(r => r.story).filter(s => s.g[j]); const own = mean(ids.map(s => norm(j, s.g[j].gesamtnote))); const others = mean(ids.flatMap(s => Object.keys(s.g).filter(o => o !== j).map(o => norm(o, s.g[o].gesamtnote)))); const d = own - others; return (j && JUDGE_FAMILY[j] === f ? '**' : '') + (d >= 0 ? '+' : '') + de(d, 2) + (JUDGE_FAMILY[j] === f ? '**' : ''); }).join(' | ')} |`);
L.push('', '## Kriterien (Mittel aller Juroren)', '', `| Modell | ${CRITERIA.map(c => CRITERIA_DE[c]).join(' | ')} |`, `|---|${CRITERIA.map(() => '---:').join('|')}|`);
rows.forEach(r => L.push(`| ${r.name} | ${CRITERIA.map(c => de(r.crit[c])).join(' | ')} |`));
L.push('', '## Text und Pipeline', '', '| Modell | Wörter | Ø Satzlänge | Sätze > 20 Wörter | LIX | Dialoganteil | Lektoratsbefunde Erstentwurf (major/minor) | Reparaturaufrufe | Juryfehler / Geschichte | schwere Mängel / Urteil | Zeit gesamt | Zeit Entwurf | Preis $/M (ein/aus) |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
rows.forEach(r => L.push(`| ${r.name} | ${de(r.words, 0)} | ${de(r.avgSentence)} | ${de(100 * r.longSentences, 0)} % | ${de(r.lix, 0)} | ${de(100 * r.dialogue, 0)} % | ${de(r.firstMajor, 1)} / ${de(r.firstMinor, 1)} | ${de(r.repairs, 1)} | ${de(r.errors, 1)} | ${de(r.severe, 2)} | ${de(r.seconds, 0)} s | ${de(r.authorSeconds, 0)} s | ${PRICE[r.label] || '–'} |`));
L.push('', `Übereinstimmung der Juroren (Spearman über alle gemeinsam bewerteten Geschichten): Sol–Opus ${de(spearman('sol', 'opus'), 2)}, Sol–Gemini ${de(spearman('sol', 'gemini'), 2)}, Opus–Gemini ${de(spearman('opus', 'gemini'), 2)}.`);
const pairDir = join(root, 'paarvergleich');
if (existsSync(pairDir)) {
  const items = readdirSync(pairDir).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(join(pairDir, f), 'utf8')));
  const keys = [...new Set(items.map(i => [i.a.label, i.b.label].sort().join(' gegen ')))];
  // Two-sided sign test on the decided judgements (ties left out).
  const binom = (k: number, n: number) => { let p = 0; const c = (n: number, k: number) => { let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return r; }; for (let i = 0; i <= n; i++) if (c(n, i) <= c(n, k) + 1e-12) p += c(n, i); return Math.min(1, p / 2 ** n); };
  L.push('', '## Blinder Paarvergleich (neutraler Juror, jede Paarung in beiden Reihenfolgen)', '', '| Vergleich | Juror | Siege links | Siege rechts | gleich | p (Vorzeichentest) | links bei Logik | links bei Sprache | links bei Humor | Reihenfolge-Effekt (A gewinnt) |', '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const key of keys) {
    const [left, right] = key.split(' gegen ');
    const mine = items.filter(i => [i.a.label, i.b.label].sort().join(' gegen ') === key);
    const winner = (i: any, v: string) => v === 'gleich' ? 'gleich' : (v === 'A' ? i.a.label : i.b.label);
    const w = mine.map(i => winner(i, i.sieger));
    const lw = w.filter(x => x === left).length, rw = w.filter(x => x === right).length, ties = w.filter(x => x === 'gleich').length;
    const crit = (c: string) => { const xs = mine.map(i => winner(i, i.kriterien?.[c])); const d = xs.filter(x => x !== 'gleich'); return d.length ? `${de(100 * d.filter(x => x === left).length / d.length, 0)} %` : '–'; };
    L.push(`| ${NAME[left] || left} gegen ${NAME[right] || right} | ${mine[0]?.judge || ''} | ${lw} | ${rw} | ${ties} | ${de(binom(lw, lw + rw), 3)} | ${crit('logik')} | ${crit('sprache')} | ${crit('humor')} | ${de(100 * mine.filter(i => i.sieger === 'A').length / mine.length, 0)} % |`);
  }
  L.push('', 'Prozentwerte bei den Kriterien: Anteil der entschiedenen Urteile, die das links genannte Modell gewinnt.');
  // The judge prefers whichever story it reads first; a pair counts only when the same story wins in both orders.
  L.push('', '### Paare mit gleichem Sieger in beiden Reihenfolgen', '', '| Vergleich | Paare | links gewinnt beide | rechts gewinnt beide | Reihenfolge entschied | p (Vorzeichentest) |', '|---|---:|---:|---:|---:|---:|');
  for (const key of keys) {
    const [left, right] = key.split(' gegen ');
    const mine = items.filter(i => [i.a.label, i.b.label].sort().join(' gegen ') === key);
    const pairKey = (i: any) => [i.seriesId, `${i.a.label}/${i.a.run}`, `${i.b.label}/${i.b.run}`].sort().join('|');
    const groups = new Map<string, any[]>();
    for (const i of mine) groups.set(pairKey(i), [...(groups.get(pairKey(i)) || []), i]);
    let l = 0, r = 0, split = 0;
    for (const both of groups.values()) {
      if (both.length < 2) continue;
      const w = both.map(i => i.sieger === 'gleich' ? 'gleich' : (i.sieger === 'A' ? i.a.label : i.b.label));
      if (w[0] === w[1] && w[0] === left) l++; else if (w[0] === w[1] && w[0] === right) r++; else split++;
    }
    L.push(`| ${NAME[left] || left} gegen ${NAME[right] || right} | ${l + r + split} | ${l} | ${r} | ${split} | ${de(binom(l, l + r), 3)} |`);
  }
}
const failed = rows.filter(r => r.failures.length);
if (failed.length) { L.push('', '## Abbrüche', ''); failed.forEach(r => r.failures.forEach(f => L.push(`- ${r.name}: ${f}`))); }
L.push('', '## Geschichten im Einzelnen', '');
for (const r of rows) for (const s of r.story) {
  L.push(`### ${r.name} · ${s.r.seriesId} · ${s.r.run} · „${s.r.data.title}“ (${s.id || 'nicht bewertet'})`, '', `[Text](${join(s.r.seriesId, s.r.label, s.r.run, 'story.md').replace(/\\/g, '/')}) · ${s.m.words} Wörter · Noten: ${Object.entries(s.g).map(([j, g]) => `${j} ${de(g.gesamtnote)}`).join(', ') || '–'}`, '');
  for (const [j, g] of Object.entries(s.g)) {
    L.push(`- **${j}:** ${g.fazit || ''}`);
    for (const st of g.staerken || []) L.push(`  - + ${st.punkt} — „${st.zitat}“${st.zitatGefunden ? '' : ' (Zitat nicht wörtlich gefunden)'}`);
    for (const w of g.schwaechen || []) L.push(`  - − [${w.schwere}] ${w.punkt} — „${w.zitat}“${w.zitatGefunden ? '' : ' (Zitat nicht wörtlich gefunden)'}`);
  }
  L.push('');
}
writeFileSync(join(root, 'auswertung.md'), L.join('\n') + '\n');
writeFileSync(join(root, 'auswertung.json'), JSON.stringify(rows.map(({ story, ...r }) => ({ ...r, stories: story.map(s => ({ id: s.id, seriesId: s.r.seriesId, run: s.r.run, title: s.r.data.title, overall: s.overall, foreign: s.foreign, measures: s.m, firstMajor: s.firstMajor, firstMinor: s.firstMinor, writerUSD: s.writerUSD, seconds: s.seconds, perJudge: Object.fromEntries(Object.entries(s.g).map(([j, g]) => [j, { gesamtnote: g.gesamtnote, scores: g.scores }])) })) })), null, 2));
console.log(L.slice(0, 40).join('\n'));
