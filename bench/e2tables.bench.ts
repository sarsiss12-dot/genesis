/** ENDÜSTRİ-2: the process table and the surroundings of sample worlds as Markdown, straight from the code (OUT=dir). */
import { writeFileSync, mkdirSync } from 'node:fs';
import { it } from 'vitest';
import { ENV, ENV_IDS, envGrade } from '../src/sim/environs';
import { MATERIAL_LABEL, POWER_KW } from '../src/sim/economy';
import { BUILDING_JOBS } from '../src/sim/life';
import { costOf, energyKwh, labourH, PROCESSES } from '../src/sim/processes';
import { TECH } from '../src/sim/research';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { createWorld, DEFAULT_CONFIG } from '../src/sim/worldgen';

const n = (v: number) => (Math.round(v * 10) / 10).toLocaleString('tr-TR');
it('tables', () => {
  const dir = process.env.OUT ?? 'bench/e2';
  mkdirSync(dir, { recursive: true });
  const l = ['| Sınıf | Tarif | Girdi (t) | Çıktı (t) | Artık (t) | kWh/t | kişi-sa/t | Maliyet | Kütle / dayanım / ısı / kayıp (‰) | Teknoloji |', '|---|---|---|---:|---:|---:|---:|---:|---|---|'];
  for (const p of PROCESSES) {
    const crew = BUILDING_JOBS[p.facility]![1];
    const q = p.quality;
    l.push(`| ${MATERIAL_LABEL[p.out]} | ${p.name}${p.stopgap ? ' *' : ''} | ${[...p.list.map(([m, v]) => `${v} ${MATERIAL_LABEL[m].toLocaleLowerCase('tr')}`), ...(p.fluid ? [`${p.fluid.t} ${p.fluid.kind === 'water' ? 'su' : p.fluid.kind === 'ammonia' ? 'amonyak' : 'metan'}`] : [])].join(' + ')} | ${p.amount} | ${p.waste} | ${n(energyKwh(p, POWER_KW[p.facility]) / p.amount)} | ${n(labourH(p, crew) / p.amount)} | ${n(costOf(p))} | ${q.mass} / ${q.strength} / ${q.heat} / ${q.loss} | ${p.tech ? TECH.get(p.tech)!.name : '—'} |`);
  }
  const w = ['| Dünya | Karo | ' + ENV_IDS.map((i) => ENV[i].name).join(' | ') + ' |', `|---|---:|${ENV_IDS.map(() => '---:').join('|')}|`];
  const D = DEFAULT_SPECIES;
  const kinds = { 'kara, karbon, su': D, 'sucul, silisyum, metan': { ...D, biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...D.anatomy, legs: 0, fins: 4 } }, 'amfibi, bor, amonyak': { ...D, biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', anatomy: { ...D.anatomy, fins: 2 } } } as const;
  for (const [k, d] of Object.entries(kinds)) for (const seed of ['a', 'b']) {
    const s = createWorld({ ...DEFAULT_CONFIG, seed, species: structuredClone(d) as typeof D, demoAssets: false, homeworld: 'fitted' });
    for (const b of s.bodies.filter((x) => x.surfaceKind === 'rocky' && (d === D || x.id === s.homeBodyId))) {
      const mean = (id: (typeof ENV_IDS)[number]) => b.sectors.reduce((a, q) => a + envGrade(b, q, id), 0) / b.sectors.length;
      w.push(`| ${b.id === s.homeBodyId ? `**ana gezegen** (${k}, ${seed})` : `${b.name} (${seed})`} | ${b.sectors.length} | ${ENV_IDS.map((i) => { const v = mean(i); return v > 0 ? n(v) : '—'; }).join(' | ')} |`);
    }
  }
  writeFileSync(`${dir}/processes.md`, l.join('\n') + '\n');
  writeFileSync(`${dir}/surroundings.md`, w.join('\n') + '\n');
});
