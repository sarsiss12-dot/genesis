/**
 * ASTEROİT-1.1 B: what the sizes of the miner cost, in tonnes, work and hours, beside a mine module at home. No prices: raw tonnes are the
 * recipes' own (design.ts rawBill). The load is not decided here: AC_OUT gets each size's bill, the loads come from the flown runs.
 */
import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { rawBill } from '../src/sim/design';
import { BUILD_COST_V2, BUILD_WORK, MINE_RATE, POWER_KW } from '../src/sim/economy';
import type { MaterialMap } from '../src/sim/types';
import { sizesOf, spaceStats, spaceTemplates } from '../src/sim/spaceDesign';
import { tripCost } from '../src/sim/tripCost';
import { stoneYard } from '../tests/stoneYard';

/** rawBill counts in tenths of a tonne. */
const raw = (m: MaterialMap): MaterialMap => Object.fromEntries(Object.entries(rawBill(m)).map(([k, t]) => [k, t! / 10]));

it('cost', () => {
  const out: unknown[] = [];
  for (const style of ['mechanical', 'biological'] as const) {
    const y = stoneYard({ style });
    for (let k = 0; k < sizesOf('sp_miner', style); k++) {
      const t = spaceTemplates(y.s.state, y.st, y.body, style, { sp_miner: k }).find((x) => x.id === 'sp_miner')!;
      const look = { ...t, style };
      const c = tripCost(look);
      const q = spaceStats(look);
      const sum = (m: object) => Math.round(Object.values(m).reduce((a: number, b) => a + Number(b), 0));
      const propRaw = raw({ [c.propellant]: c.propT });
      out.push({ style, size: k, startT: c.startT, holdT: q.cargoKg / 1000, prop: { [c.propellant]: c.propT }, propRaw, stage: c.stage, stageRaw: sum(raw(c.stage)), stageWork: c.stageWork, craft: c.craft, craftRaw: sum(raw(c.craft)), craftWork: c.craftWork, mineHoursForProp: Math.round((10 * sum(propRaw)) / MINE_RATE) / 10 });
    }
  }
  const mine = { tPerHour: MINE_RATE, kW: POWER_KW.mine, cost: BUILD_COST_V2.mine, raw: raw(BUILD_COST_V2.mine), work: BUILD_WORK.mine };
  writeFileSync(process.env.AC_OUT ?? 'bench/ast11/B/cost.json', `${JSON.stringify({ mine, out }, null, 1)}\n`);
  expect(out.length).toBeGreaterThan(0);
});
