/** ARAÇ-TASARIM-1: figures of every ready template (all vehicle research done, 290 K and 400 K), as a Markdown table. env: OUT. */
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { readyTemplates, TEMPLATE_LABEL } from '../src/sim/design';
import { VALUE } from '../src/sim/processes';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { TECHS } from '../src/sim/research';
import type { Material } from '../src/sim/types';
import { designStats, newBook } from '../src/sim/vehicles';
import { createWorld, DEFAULT_CONFIG } from '../src/sim/worldgen';

it('templates', () => {
  const out = ['| Family, class, role | K | Template | Role % | Speed | Range km | Mass t | Strength % | Heat K | Cargo t | Relative cost | Bill |', '|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---|'];
  for (const style of ['mechanical', 'biological'] as const) for (const [cls, role] of [['land', 'scout'], ['land', 'transport'], ['sub', 'scout']] as const) for (const k of [290, 400]) {
    const s = createWorld({ ...DEFAULT_CONFIG, seed: 'v1', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50000 });
    const st = s.states[0]!;
    const b = s.bodies.find((x) => x.id === s.homeBodyId)!;
    b.climate!.tempK = k;
    st.vehicles = newBook(style);
    st.research!.done = TECHS.map((t) => t.id).sort();
    for (const t of readyTemplates(s, st, b, cls, role)) {
      const f = designStats({ parts: t.parts, style, ...(t.mats ? { mats: t.mats } : {}) });
      const cost = (Object.entries(f.cost) as [Material, number][]).reduce((a, [m, v]) => a + (VALUE[m] ?? 1) * v, 0);
      out.push(`| ${style} ${cls} ${role} | ${k} | ${TEMPLATE_LABEL[t.id]}${t.issues.length ? ' (✗)' : ''} | ${Math.round(t.score / 10)} | ${f.speedKmh} | ${f.rangeKm} | ${f.massT} | ${Math.round(f.strength / 10)} | ${f.heatK} | ${f.cargoT} | ${Math.round(cost)} | ${Object.entries(f.cost).map(([m, v]) => `${v} ${m}`).join(', ')} |`);
    }
  }
  writeFileSync(process.env.OUT!, out.join('\n') + '\n');
});
