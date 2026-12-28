/** UZAY-ARAÇ-1.1 E: what the two layers of "Faaliyet" cost when they are reckoned anew (sky: every 10 game minutes, mines: every hour). Same world as `uzay11watch`. */
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { standingFields } from '../src/sim/skyField';
import { standingMines } from '../src/sim/minePreview';
import { load, q } from './uzay11watch.bench';

it('layers', () => {
  const s = load(1, true).state;
  const st = s.states[0]!;
  const id = st.life!.colonies[0]!.bodyId;
  const ms = (f: () => unknown): number[] =>
    Array.from({ length: 300 }, (_, i) => {
      s.tick = 60 + i * 10;
      const t = performance.now();
      f();
      return performance.now() - t;
    }).slice(50);
  let n = 0;
  const sky = ms(() => (n = standingFields(s, st, id, null).length));
  let m = 0;
  const mine = ms(() => (m = standingMines(s, st, id).length));
  const out = { observatories: n, skyP50: q(sky, 0.5), skyP95: q(sky, 0.95), mines: m, mineP50: q(mine, 0.5), mineP95: q(mine, 0.95) };
  console.log(out);
  if (process.env.UZ_OUT) writeFileSync(process.env.UZ_OUT, JSON.stringify(out, null, 1));
}, 600_000);
