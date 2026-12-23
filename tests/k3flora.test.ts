/** KOMPLEKS-3 K3-3: native growth: template families by chemistry and climate, stands and clearings, stable places. */
import { describe, expect, it } from 'vitest';
import { drawHabit, ecologyOf, HABITS, PLANTS_PER_SECTOR, plantsOf, SEA_HABITS, type Ecology, type Habit } from '../src/app/flora';
import { floraFamily, isLiquidSector } from '../src/sim/biosphere';
import { createSave, loadSave } from '../src/persist/save';
import { Session, hashState } from '../src/sim/session';
import { DEFAULT_SPECIES, type Biochem, type Solvent } from '../src/sim/species';
import { testConfig } from './helpers';

const eco = (life: Biochem, liquid: Solvent, tempK: number, id = 3, pressureMbar = 1000): Ecology => ecologyOf({ id, climate: { life, liquid, tempK, pressureMbar, fluxPermille: 1000, greenhouseK: 0 } })!;
const all = (e: Ecology) => new Set(Object.values(e.habits).flat());
/** Every path call with its numbers, without colours: the silhouette. */
function shape(e: Ecology, h: Habit, v: number): string {
  const out: string[] = [];
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (o, k) => (k in o ? o[k as string] : (...a: unknown[]) => { if (/To$|arc|ellipse|rect/i.test(String(k))) out.push(`${String(k)}(${a.map((x) => (typeof x === 'number' ? x.toFixed(2) : '')).join()})`); }),
    set: (o, k, x) => ((o[k as string] = x), true),
  }) as unknown as CanvasRenderingContext2D;
  drawHabit(ctx, e, h, v, 40);
  return out.join(';');
}
const kinds = (s: string) => s.replace(/\([^)]*\)/g, '');

describe('K3-3 native growth', () => {
  it('each template is a geometry of its own, not a recolour, and its variants differ', () => {
    const e = eco('carbon', 'water', 300);
    const list = Object.keys(HABITS) as Habit[];
    const s = list.map((h) => shape(e, h, 0));
    expect(new Set(s).size).toBe(list.length);
    expect(new Set(s.map(kinds)).size).toBeGreaterThan(list.length * 0.8);
    for (const h of list) {
      expect(shape(e, h, 1), h).not.toBe(shape(e, h, 0));
      expect(shape(e, h, 1), h).toBe(shape(e, h, 1));
      expect(s.every((q) => !/NaN|Infinity/.test(q))).toBe(true);
    }
  });

  it('base elements share no land template (the hybrid borrows), land and sea never do', () => {
    const land = (e: Ecology) => [...all({ ...e, habits: { ...e.habits, sea: [] } })];
    const of = (b: Biochem, l: Solvent, t: number) => new Set(Array.from({ length: 24 }, (_, id) => land(eco(b, l, t, id + 1))).flat());
    const [c, si, bo] = [of('carbon', 'water', 300), of('silicon', 'methane', 100), of('boron', 'ammonia', 215)];
    for (const h of c) expect(si.has(h) || bo.has(h), h).toBe(false);
    for (const h of si) expect(bo.has(h), h).toBe(false);
    for (const b of ['carbon', 'silicon', 'boron', 'carbonSilicon'] as const)
      for (let id = 1; id < 20; id++) {
        const e = eco(b, 'formamide', 330, id);
        for (const h of land(e)) expect(SEA_HABITS.includes(h), `${b} ${h}`).toBe(false);
        for (const h of e.habits.sea) expect(SEA_HABITS.includes(h), `${b} ${h}`).toBe(true);
      }
  });

  it('a world keeps its ecology; solvent, warmth and air change it; two worlds of one chemistry speak differently', () => {
    expect(eco('carbon', 'water', 300).key).toBe(eco('carbon', 'water', 300).key);
    const dialects = new Set(Array.from({ length: 12 }, (_, id) => JSON.stringify(eco('carbon', 'water', 300, id + 1).habits)));
    expect(dialects.size).toBeGreaterThan(5);
    expect(eco('carbon', 'ammonia', 215).leaf).not.toEqual(eco('carbon', 'water', 300).leaf);
    expect([eco('carbon', 'water', 276).warmth, eco('carbon', 'water', 350).warmth]).toEqual([0, 2]);
    expect(shape(eco('carbon', 'ammonia', 215), 'branch', 0)).not.toBe(shape(eco('carbon', 'methane', 100), 'branch', 0));
    expect(ecologyOf({ id: 3, climate: { life: null, liquid: null, tempK: 200, pressureMbar: 0, fluxPermille: 900, greenhouseK: 0 } })).toBeNull();
  });

  it('zooming in only adds plants; stands have one leading template and there are clearings; more cover, more plants', () => {
    const e = eco('carbon', 'water', 300);
    const at = (share: number, cover = 600) => Array.from({ length: 64 }, (_, i) => plantsOf(e, 3, 64, i, 'tree', cover, share)).flat();
    const far = at(4 / PLANTS_PER_SECTOR);
    const near = new Set(at(1).map((p) => JSON.stringify(p)));
    for (const p of far) expect(near.has(JSON.stringify(p))).toBe(true);
    const turns = at(1).map((p) => p.turns).sort((a, b) => a - b);
    const gaps = turns.slice(1).map((t, i) => (t - turns[i]!) * 64);
    expect(Math.max(...gaps)).toBeGreaterThan(0.35);
    expect(at(1, 900).length).toBeGreaterThan(at(1, 300).length * 1.4);
    expect(at(1, 300).length).toBeGreaterThan(64);
    const tall = at(1).filter((p) => e.habits.tall.includes(p.habit));
    // Neighbours of one stand mostly share the template: far fewer changes than a random mix would have.
    const changes = tall.filter((p, i) => i > 0 && p.habit !== tall[i - 1]!.habit).length;
    expect(changes).toBeLessThan(tall.length * 0.35);
  });

  it('a save keeps the look; drawing plants touches neither the state nor the terrain; owners do not matter', () => {
    const s = Session.fromConfig(testConfig({ seed: 'k3-flora', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50000 }));
    const look = (st: typeof s.state) => {
      const b = st.bodies.find((q) => q.id === st.homeBodyId)!;
      const e = ecologyOf(b)!;
      return JSON.stringify(b.sectors.map((sec) => { const f = floraFamily(b, sec); return f ? [isLiquidSector(b, sec), plantsOf(e, b.id, b.sectors.length, sec.index, f, sec.flora, 1)] : null; }));
    };
    const before = hashState(s.state);
    const a = look(s.state);
    expect(hashState(s.state)).toBe(before);
    expect(look(loadSave(createSave(s.state, [])).state)).toBe(a);
    const b = s.state.bodies.find((q) => q.id === s.state.homeBodyId)!;
    for (const sec of b.sectors) sec.owner = null;
    expect(look(s.state)).toBe(a);
  });
});
