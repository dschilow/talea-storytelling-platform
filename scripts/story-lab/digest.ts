/**
 * The judges' diagnosis of one round in one file: per story the grade, the three differences to a published
 * children's book (with quote and proposed fix), the machine-sounding phrases and the pipeline's own editorial findings.
 * The lab's authors read this before deciding what to change.
 *
 *   bun run scripts/story-lab/digest.ts --round r0 [--judges sol,opus]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { SCENARIOS } from './scenarios';

const args = process.argv.slice(2);
const opt = (name: string, fallback = '') => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const root = resolve(opt('--root', 'Logs/story-lab-2026-12-04'));
const round = opt('--round', 'r0');
const judges = opt('--judges', 'sol,opus').split(',');
const mapping: Record<string, { round: string; scenario: string }> = JSON.parse(readFileSync(join(root, 'judging/mapping.json'), 'utf8'));
const out: string[] = [`# Befunde ${round}`, ''];
for (const s of SCENARIOS) {
  const file = join(root, round, s.id, 'result.json');
  if (!existsSync(file)) continue;
  const r = JSON.parse(readFileSync(file, 'utf8'));
  const id = Object.entries(mapping).find(([, m]) => m.round === round && m.scenario === s.id)?.[0];
  out.push(`## ${s.id} – „${r.title}“ (${r.totalWords} Wörter, ${r.calls.length} Aufrufe${r.revised ? ', überarbeitet' : ''})`);
  const editorial = Object.entries(r.stages || {}).filter(([k]) => /editorial-review$|editorial-review-findings|editorial-recheck|editorial-repair\b|repair-rejected|patch-/.test(k))
    .map(([k, v]: [string, any]) => `${k}: ${JSON.stringify(v?.issues?.map?.((i: any) => `${i.severity}: ${i.problem}`) ?? v?.accepted ?? v?.reason ?? '').slice(0, 400)}`);
  if (editorial.length) out.push(`- Lektorat der Pipeline: ${editorial.join(' · ')}`);
  for (const judge of judges) {
    const g = id && existsSync(join(root, 'judging', judge, `${id}.json`)) ? JSON.parse(readFileSync(join(root, 'judging', judge, `${id}.json`), 'utf8')) : null;
    if (!g) continue;
    out.push(`- **${judge}: ${g.gesamtnote} (Kinderbuchnähe ${g.kinderbuchnaehe}, Logikfehler ${g.logikfehler}, Sprachfehler ${g.sprachfehler})** – ${g.fazit}`);
    for (const u of g.unterschiede || []) out.push(`  - Unterschied: ${u.punkt} — „${u.zitat}“${u.zitatGefunden ? '' : ' (Zitat nicht gefunden)'} → ${u.wie_beheben}`);
    for (const k of g.ki_spuren || []) out.push(`  - KI-Spur: „${k.zitat}“ — ${k.warum}`);
    for (const st of g.staerken || []) out.push(`  - Stärke: ${st.punkt} — „${st.zitat}“`);
  }
  out.push('');
}
writeFileSync(join(root, `befunde-${round}.md`), out.join('\n'));
console.log(out.join('\n'));
