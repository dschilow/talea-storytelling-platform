/**
 * Story-lab report: judge grades per round and lane, the craft criteria, pairwise results and plain text measures
 * (length, sentence length, dialogue share, worn phrases). Writes <root>/report.md and prints it.
 *
 *   bun run scripts/story-lab/report.ts [--rounds r0,r1] [--judges sol,opus]
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { SCENARIOS } from './scenarios';
import { CRITERIA } from './judge-common';

const args = process.argv.slice(2);
const opt = (name: string, fallback = '') => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const root = resolve(opt('--root', 'Logs/story-lab-2026-12-04'));
const rounds = opt('--rounds') ? opt('--rounds').split(',') : readdirSync(root).filter((d) => /^r\d+/.test(d)).sort();
const judges = opt('--judges', 'sol,opus').split(',');
const mapping: Record<string, { round: string; scenario: string }> = existsSync(join(root, 'judging/mapping.json')) ? JSON.parse(readFileSync(join(root, 'judging/mapping.json'), 'utf8')) : {};
const fmt = (n: number | undefined, d = 1) => (n === undefined || Number.isNaN(n) ? '–' : n.toFixed(d).replace('.', ','));
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);

/** Phrases that mark generated children's prose (stock feelings, stock gestures, narrator glue). */
const WORN: Array<[string, RegExp]> = [
  ['Herz klopfte/pochte', /Herz (klopfte|pochte|hämmerte|machte einen Sprung)/gi],
  ['Augen leuchteten/funkelten', /Augen (leuchteten|funkelten|strahlten|wurden groß)/gi],
  ['grinste', /\bgrinste\b/gi],
  ['kicherte', /\bkicherte\b/gi],
  ['nickte', /\bnickte\b/gi],
  ['seufzte', /\bseufzte\b/gi],
  ['holte tief Luft', /(holte|atmete) tief/gi],
  ['plötzlich', /\bplötzlich\b/gi],
  ['Kribbeln/Kloß', /(kribbel|Kloß im Hals|Schmetterlinge im Bauch)/gi],
  ['warm ums Herz', /warm (ums|im) Herz/gi],
  ['magisch/glitzer', /\b(magisch\w*|glitzer\w*|funkel(?!flug)\w*)\b/gi],
  ['Abenteuer/gemeinsam', /\b(Abenteuer|gemeinsam)\b/gi],
  ['als ob/wie ein', /\b(als ob|als würde)\b/gi],
];
const SPEECH = /\b(sagte|rief|flüsterte|murmelte|fragte|verkündete|erklärte|meinte|antwortete|brummte|knurrte|jubelte|schrie)\b/gi;

function measures(text: string) {
  const plain = text.replace(/[„“”"»«]/g, '');
  const sentences = plain.split(/(?<=[.!?…])\s+/).map((s) => s.trim()).filter((s) => /\p{L}/u.test(s));
  const lengths = sentences.map((s) => s.split(/\s+/).filter(Boolean).length);
  const words = lengths.reduce((a, b) => a + b, 0);
  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim());
  const worn = Object.fromEntries(WORN.map(([k, re]) => [k, (text.match(re) || []).length]));
  const speech = (text.match(SPEECH) || []).map((v) => v.toLowerCase());
  return {
    words, sentenceAvg: words / Math.max(1, sentences.length), longShare: lengths.filter((l) => l > 20).length / Math.max(1, lengths.length),
    dialogueShare: paragraphs.filter((p) => /[„“"»]/.test(p)).length / Math.max(1, paragraphs.length),
    wornPer1000: (Object.values(worn).reduce((a, b) => a + b, 0) / Math.max(1, words)) * 1000, worn,
    saidShare: speech.length ? speech.filter((v) => v === 'sagte' || v === 'fragte').length / speech.length : NaN,
  };
}

type Row = { round: string; scenario: string; lane: string; title: string; words: number; m: ReturnType<typeof measures>; grades: Record<string, any> };
const rows: Row[] = [];
for (const round of rounds) for (const s of SCENARIOS) {
  const file = join(root, round, s.id, 'result.json');
  if (!existsSync(file)) continue;
  const r = JSON.parse(readFileSync(file, 'utf8'));
  const text = r.pages.map((p: any) => p.content).join('\n\n');
  const grades: Record<string, any> = {};
  for (const [id, m] of Object.entries(mapping)) {
    if (m.round !== round || m.scenario !== s.id) continue;
    for (const judge of judges) { const g = join(root, 'judging', judge, `${id}.json`); if (existsSync(g)) grades[judge] = JSON.parse(readFileSync(g, 'utf8')); }
  }
  rows.push({ round, scenario: s.id, lane: s.lane, title: r.title, words: r.totalWords, m: measures(text), grades });
}

const out: string[] = [`# Story-Labor – Bericht (${new Date().toISOString().slice(0, 16).replace('T', ' ')})`, ''];
for (const judge of judges) {
  if (!rows.some((r) => r.grades[judge])) continue;
  out.push(`## Einzelbewertung – Jury ${judge}`, '', '| Runde | Lane | n | Gesamtnote | Kinderbuchnähe | Logikfehler | Sprachfehler | ' + CRITERIA.join(' | ') + ' |', '|---|---|---:|---:|---:|---:|---:|' + CRITERIA.map(() => '---:').join('|') + '|');
  for (const round of rounds) for (const lane of ['folge', 'series', 'alle']) {
    const set = rows.filter((r) => r.round === round && (lane === 'alle' || r.lane === lane) && r.grades[judge]).map((r) => r.grades[judge]);
    if (!set.length) continue;
    out.push(`| ${round} | ${lane} | ${set.length} | **${fmt(mean(set.map((g) => g.gesamtnote)), 2)}** | ${fmt(mean(set.map((g) => g.kinderbuchnaehe)), 2)} | ${fmt(mean(set.map((g) => g.logikfehler)))} | ${fmt(mean(set.map((g) => g.sprachfehler)))} | ${CRITERIA.map((c) => fmt(mean(set.map((g) => g.scores[c])))).join(' | ')} |`);
  }
  out.push('');
}

out.push('## Geschichten', '', '| Runde | Szenario | Titel | Wörter | ' + judges.map((j) => `${j} (Nähe)`).join(' | ') + ' | Ø Satz | Dialog | Floskeln/1000 |', '|---|---|---|---:|' + judges.map(() => '---:').join('|') + '|---:|---:|---:|');
for (const r of rows) out.push(`| ${r.round} | ${r.scenario} | ${r.title} | ${r.words} | ${judges.map((j) => (r.grades[j] ? `${fmt(r.grades[j].gesamtnote)} (${fmt(r.grades[j].kinderbuchnaehe)})` : '–')).join(' | ')} | ${fmt(r.m.sentenceAvg)} | ${Math.round(r.m.dialogueShare * 100)} % | ${fmt(r.m.wornPer1000)} |`);
out.push('');

out.push('## Textmaße je Runde', '', '| Runde | Wörter | Ø Satzlänge | Sätze > 20 W. | Dialogabsätze | Floskeln/1000 W. | „sagte/fragte“-Anteil | ' + WORN.map(([k]) => k).join(' | ') + ' |', '|---|---:|---:|---:|---:|---:|---:|' + WORN.map(() => '---:').join('|') + '|');
for (const round of rounds) {
  const set = rows.filter((r) => r.round === round);
  if (!set.length) continue;
  out.push(`| ${round} | ${Math.round(mean(set.map((r) => r.words)))} | ${fmt(mean(set.map((r) => r.m.sentenceAvg)))} | ${Math.round(mean(set.map((r) => r.m.longShare)) * 100)} % | ${Math.round(mean(set.map((r) => r.m.dialogueShare)) * 100)} % | ${fmt(mean(set.map((r) => r.m.wornPer1000)))} | ${Math.round(mean(set.map((r) => r.m.saidShare).filter((x) => !Number.isNaN(x))) * 100)} % | ${WORN.map(([k]) => fmt(mean(set.map((r) => r.m.worn[k])))).join(' | ')} |`);
}
out.push('');

const compareRoot = join(root, 'compare');
if (existsSync(compareRoot)) {
  out.push('## Paarvergleiche (beide Reihenfolgen)', '', '| Vergleich | Jury | Urteile | Sieger | näher am Kinderbuch | gleicher Sieger in beiden Reihenfolgen | Kriterien (Siege b : a) |', '|---|---|---:|---|---|---|---|');
  for (const pair of readdirSync(compareRoot)) for (const judge of readdirSync(join(compareRoot, pair))) {
    const files = readdirSync(join(compareRoot, pair, judge)).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(compareRoot, pair, judge, f), 'utf8')));
    if (!files.length) continue;
    const [a, b] = [files[0].a, files[0].b];
    const count = (key: 'winner' | 'closer', who: string) => files.filter((f) => f[key] === who).length;
    const scenarios = [...new Set(files.map((f) => f.scenario))];
    const consistent = { a: 0, b: 0, split: 0 };
    for (const s of scenarios) {
      const both = files.filter((f) => f.scenario === s);
      if (both.length < 2) continue;
      if (both.every((f) => f.winner === a)) consistent.a++; else if (both.every((f) => f.winner === b)) consistent.b++; else consistent.split++;
    }
    const crit = CRITERIA.filter((c) => c !== 'vorlesefreude').map((c) => `${c} ${files.filter((f) => f.criteria?.[c] === b).length}:${files.filter((f) => f.criteria?.[c] === a).length}`).join(', ');
    out.push(`| ${b} gegen ${a} | ${judge} | ${files.length} | ${b} ${count('winner', b)} : ${count('winner', a)} ${a} (gleich ${count('winner', 'gleich')}) | ${b} ${count('closer', b)} : ${count('closer', a)} ${a} | ${b} ${consistent.b} : ${consistent.a} ${a} (geteilt ${consistent.split}) | ${crit} |`);
  }
  out.push('');
}
writeFileSync(join(root, 'report.md'), out.join('\n'));
console.log(out.join('\n'));
