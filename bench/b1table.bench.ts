/** BİLİM-1: the technology table of the report, written from the code itself. Usage: OUT=x.md npx vitest run --config bench/vitest.config.ts bench/b1table.bench.ts */
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { BRANCHES, TECHS, TECH } from '../src/sim/research';
import { unlocksOf, type Unlock } from '../src/sim/unlocks';
import { MATERIAL_LABEL } from '../src/sim/economy';
import { BUILDING_STYLE } from '../src/app/render';

const KIND = { building: 'bina', fit: 'donanım', recipe: 'üretim yöntemi', part: 'araç parçası', ore: 'maden', source: 'sıvı kaynağı', hull: 'gövde', ability: 'işlev' } as const;
const say = (u: Unlock): string => `${KIND[u.kind]}: ${u.kind === 'building' ? BUILDING_STYLE[u.building].label : u.kind === 'ore' ? MATERIAL_LABEL[u.res] : u.name}`;

it('table', () => {
  const out: string[] = [];
  const n = (id: string) => TECH.get(id)!.name;
  for (const tree of ['space', 'planet', 'life'] as const) {
    out.push(`### ${{ space: 'UZAY', planet: 'GEZEGEN', life: 'YAŞAM VE İLERİ BİLİMLER' }[tree]}`, '', '| Teknoloji | Dal | B / T / U | Baskın | Önkoşul | Açtığı |', '|---|---|---:|---:|---|---|');
    for (const t of TECHS.filter((x) => x.tree === tree)) {
      const c = [t.cost.bio ?? 0, t.cost.tech ?? 0, t.cost.space ?? 0];
      const sum = c.reduce((a, b) => a + b, 0);
      const own = { life: c[0], planet: c[1], space: c[2] }[tree]!;
      const what = t.future ? '**PLAN — kapalı** (F7)' : unlocksOf(t.id).map(say).join('; ');
      out.push(`| ${t.name} (\`${t.id}\`) | ${BRANCHES[t.branch].label} | ${c.join(' / ')} | %${sum ? Math.round((own * 100) / sum) : 0}${t.mixed ? '*' : ''} | ${[...t.req.map(n), ...(t.anyOf.length ? [t.anyOf.map(n).join(' **veya** ')] : [])].join(' + ') || '—'} | ${what} |`);
    }
    out.push('');
  }
  for (const t of TECHS.filter((x) => x.mixed)) out.push(`\\* ${t.name}: ${t.mixed}`, '');
  writeFileSync(process.env.OUT!, out.join('\n'));
});
