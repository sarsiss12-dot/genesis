/**
 * KOLONİ-1: states for the cost of several settlements. Declared fixture: one settlement founded by an ordinary voyage from given stores
 * (tests/koloniYard), then copied to further bodies with its people, stores and kit. This measures time only and proves no play.
 * PL_OUT: folder for places-<n>.json (n settlements away from home) and p<n>.save (the same for e2e/ab.mjs).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { colonyOf } from '../src/sim/life';
import { ferryFor } from '../src/sim/voyages';
import { koloniYard } from '../tests/koloniYard';

it.runIf(process.env.PL_OUT)('places', () => {
  const out = process.env.PL_OUT!;
  mkdirSync(out, { recursive: true });
  const w = koloniYard({ population: 50_000 });
  const load = { folk: 8, food: 800, liquid: 300, cargo: { components: 1 } };
  const fit = ferryFor(w.S, w.st, w.body, w.moon, 'settle', w.style, load);
  if (typeof fit === 'string') throw new Error(fit);
  const save = (n: number) => {
    expect(validateState(w.S)).toEqual([]);
    writeFileSync(`${out}/places-${n}.json`, JSON.stringify(w.S));
    writeFileSync(`${out}/p${n}.save`, createSave(w.S, []));
  };
  save(0);
  const bp = w.st.vehicles?.nextId ?? 1;
  w.must({ type: 'vehicle', op: 'design', name: 'P', cls: 'space', role: 'scout', parts: { ...fit.t.parts }, ...(fit.t.mats ? { mats: { ...fit.t.mats } } : {}), tpl: fit.t.id, pieces: structuredClone(fit.t.pieces) } as never);
  w.must({ type: 'voyage', op: 'start', job: 'settle', from: w.body.id, to: w.moon.id, bp, ...load, risk: true });
  w.until(() => !w.st.voyages?.length, 2500);
  const at = w.moon.sectors.find((q) => q.camp)!;
  const col = colonyOf(w.st, w.moon.id)!;
  save(1);
  const free = w.S.bodies.filter((b) => b.kind !== 'star' && b.surfaceKind !== 'gas' && b.id !== w.moon.id && b.id !== w.body.id && b.sectors.length > at.index);
  let n = 1;
  for (const b of free.slice(0, 15)) {
    const q = b.sectors[at.index]!;
    b.sectors[at.index] = { ...structuredClone(at), index: q.index, elevationM: q.elevationM };
    w.st.life!.colonies.push({ ...structuredClone(col), bodyId: b.id });
    w.st.life!.colonies.sort((a, c) => a.bodyId - c.bodyId);
    if (++n === 6 || n === 16) save(n);
  }
  expect(n).toBeGreaterThanOrEqual(6);
}, 900_000);
