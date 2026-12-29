/** KOLONİ-1: what a settlement, an outpost and a supply trip cost (ready designs, all sizes), and what their kits need and give. COST_OUT: a JSON file. */
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { campFig, kitPower } from '../src/sim/camps';
import { SPACE_PARTS } from '../src/sim/spaceParts';
import { sizesOf, spaceStats, spaceTemplates } from '../src/sim/spaceDesign';
import { koloniYard } from '../tests/koloniYard';

it.runIf(process.env.COST_OUT)('cost', () => {
  const ships: unknown[] = [];
  for (const style of ['mechanical', 'biological'] as const) {
    const w = koloniYard({ style });
    for (const id of ['sp_settle', 'sp_outpost', 'sp_supply'] as const)
      for (let k = 0; k < sizesOf(id, style); k++) {
        const t = spaceTemplates(w.S, w.st, w.body, style, { [id]: k }).find((x) => x.id === id)!;
        const q = spaceStats({ ...t, style } as never);
        ships.push({ style, id, size: k, cost: q.cost, work: q.work, dryKg: Math.round(q.dryKg), tankT: q.tankKg / 1000, boostT: Math.round(((q.boost as { propKg?: number } | undefined)?.propKg ?? 0) / 1000), cargoT: q.cargoKg / 1000, seats: q.seats, lifeDays: q.lifeDays });
      }
  }
  const kits = SPACE_PARTS.filter((p) => campFig(p.id)).map((p) => { const f = campFig(p.id)!; return { id: p.id, cost: p.cost, ...f, power: [500, 1000, 2000].map((x) => [x, Math.round(kitPower(f, x, false).got), kitPower(f, x, false).need]) }; });
  writeFileSync(process.env.COST_OUT!, JSON.stringify({ ships, kits }, null, 1));
}, 300_000);
