/** ASTEROİT-1.1: rich lodes on some stones, what home can give against what a stone gives, the cost of a trip, and an AI that weighs it. */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { againLine, costLine, homeLine, thereLine } from '../src/app/mineCompare';
import { stoneSteps } from '../src/sim/aiSpace';
import { abilityOf } from '../src/sim/missionFit';
import { softLoad } from '../src/sim/missionOrders';
import { HOME_T, homeOres, missingOres, oreNeeds, plentyAtHome, unreadOwn } from '../src/sim/oreSupply';
import { nearShop, pickLode, promise, worthIt } from '../src/sim/mineRuns';
import { usualGrade } from '../src/sim/ores';
import { createSave, loadSave } from '../src/persist/save';
import { hashState } from '../src/sim/session';
import { CORE_LODES, rockClass } from '../src/sim/smallBodies';
import { kitOf, spaceStats, spaceTemplates, withoutBoost } from '../src/sim/spaceDesign';
import { lodesAt } from '../src/sim/spaceMining';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { takeAny } from '../src/sim/stores';
import { retrofitCost } from '../src/sim/vehicles';
import { drillPower, tripCost } from '../src/sim/tripCost';
import { projectState } from '../src/net/view';
import { validateState } from '../src/persist/validate';
import type { Body, Resource, Sector } from '../src/sim/types';
import { createWorld, validateConfig } from '../src/sim/worldgen';
import { testConfig } from './helpers';
import { at, stoneYard } from './stoneYard';

const world = (seed: string, over: object = {}) => createWorld(testConfig({ seed, species: structuredClone(DEFAULT_SPECIES), demoAssets: false, ...over }));
const sha = (v: unknown) => createHash('sha1').update(JSON.stringify(v)).digest('hex');
/** Everything of a body but the numbers its deposits are filed under. */
const ground = (b: Body) => ({ s: b.sectors.map((q) => [q.surface, q.underground]), v: (b.veins ?? []).map(({ id: _i, ...v }) => v) });

describe('rich lodes: some stones, new worlds only', () => {
  it('without the setting every body, deposit and id is what ASTEROİT-1 laid', () => {
    // Fingerprints of all bodies taken with the code of a939aba.
    const was: [string, string][] = [['k6', 'f9b7c26cec76f3ae66736fff9187c148ad082c36'], ['s28', '4078587c1a21e34eeba71c9e4f7f41310d14495e'], ['q38', '6cbfe1574e429cf1a7be9d1d6a566effd11755da'], ['k7', '5a5aed3b9d9fb56651261b186f06a44dea967ad9']];
    for (const [seed, print] of was) expect(sha(world(seed, { richStones: false }).bodies), seed).toBe(print);
  });
  it('with it, the start world and every other deposit are the same; a stone has at most one more, of its own class and grade', () => {
    let near = 0;
    let rich = 0;
    for (let k = 0; k < 40; k++) {
      const a = world(`w${k}`, { richStones: false });
      const b = world(`w${k}`);
      a.bodies.forEach((old, i) => {
        const now = b.bodies[i]!;
        if (!old.family) return expect(ground(now)).toEqual(ground(old));
        near++;
        const more = (now.veins ?? []).slice(old.veins?.length ?? 0);
        expect(ground({ ...now, veins: (now.veins ?? []).slice(0, old.veins?.length ?? 0) }).v).toEqual(ground(old).v);
        expect(more.length).toBeLessThanOrEqual(1);
        const lode = more[0];
        if (!lode) return expect(ground(now).s).toEqual(ground(old).s);
        rich++;
        const kind = CORE_LODES[rockClass(now.traits!)].ores.find((o) => o[0] === lode.resource)!;
        expect(lode.ore!.g).toBeGreaterThanOrEqual(kind[2]);
        expect(lode.ore!.g).toBeLessThanOrEqual(kind[3]);
        expect(lode.ore!.g).toBeGreaterThan(1.5 * usualGrade(lode.resource));
        // A real, finite reserve in the one ledger that mining debits; what lay in those tiles before still does.
        const t = lode.sectors.reduce((s, q) => s + ((lode.layer === 'surface' ? now.sectors[q]!.surface : now.sectors[q]!.underground)[lode.resource] ?? 0), 0);
        expect(t).toBeGreaterThan(50);
        expect(t).toBeLessThan(6000);
        now.sectors.forEach((q, n) => {
          for (const l of ['surface', 'underground'] as const) for (const [r, x] of Object.entries(old.sectors[n]![l]) as [Resource, number][]) if (r !== lode.resource) expect(q[l][r]).toBe(x);
        });
      });
      expect(validateState(b)).toEqual([]);
    }
    // Neither none nor all.
    expect(rich / near).toBeGreaterThan(0.3);
    expect(rich / near).toBeLessThan(0.7);
  }, 60_000);
  it('the setting is judged, saved and laid the same again; a world saved without it stays without', () => {
    expect(validateConfig(testConfig({ richStones: 1 as unknown as boolean })).length).toBeGreaterThan(0);
    expect(hashState(world('s28'))).toBe(hashState(world('s28')));
    for (const over of [{}, { richStones: false }]) {
      const w = world('s28', over);
      const back = loadSave(createSave(w, [])).state;
      expect(hashState(back)).toBe(hashState(w));
    }
    const { richStones: _r, ...before } = testConfig({ seed: 's28', species: structuredClone(DEFAULT_SPECIES), demoAssets: false });
    expect(sha(createWorld(before).bodies)).toBe(sha(world('s28', { richStones: false }).bodies));
  });
});

// Its stone is a rocky one with a lode of ilmenite at the surface.
const yard = stoneYard({ seed: 's16' });
const id = yard.stone.id;
const fed = { foodProd: 10, foodUse: 1, liquidProd: 10, liquidUse: 1 };
/** Fixture: the state has read all of the stone. */
const read = (h: ReturnType<typeof at>, bodyId = id) => {
  const all = h.s.state.bodies.find((b) => b.id === bodyId)!.sectors.map((q) => q.index);
  for (const k of ['assayed', 'deep', 'deepest', 'sounded', 'known'] as const) (h.st[k] ??= {} as never)[String(bodyId)] = [...all];
};
/** Fixture: own ground without, or with much, of some ores. */
const lay = (h: ReturnType<typeof at>, ores: Partial<Record<Resource, number>>) => {
  for (const q of h.body.sectors as Sector[]) for (const [r, t] of Object.entries(ores) as [Resource, number][]) {
    delete q.surface[r];
    delete q.underground[r];
    if (t && q.owner === h.st.id) q.surface[r] = t;
  }
};
/** Fixture: none of these in any store. */
const empty = (h: ReturnType<typeof at>) => {
  for (const r of ['titanium', 'nickel', 'tungsten', 'rareEarth', 'highAlloy'] as const) {
    const t = h.col.stock[r] ?? 0;
    if (t) takeAny(h.col, r, t);
  }
};
const drill = { drill: { kgH: 420 }, scanW: 100 };

describe('what home can give, by what was read', () => {
  it('counts own and unowned read ground apart, and nothing that was not read', () => {
    const h = at(yard.s.state, id);
    lay(h, { titanium: 0 });
    expect(homeOres(h.st, h.body).titanium).toBeUndefined();
    const far = h.body.sectors.find((q) => q.owner === null && !h.st.assayed![String(h.body.id)]?.includes(q.index))!;
    far.surface.titanium = 9000;
    expect(homeOres(h.st, h.body).titanium).toBeUndefined();
    h.st.assayed![String(h.body.id)] = [...(h.st.assayed![String(h.body.id)] ?? []), far.index].sort((a, b) => a - b);
    expect(homeOres(h.st, h.body).titanium).toEqual({ own: 0, free: 9000 });
    expect(homeLine(h.st, h.body, 'titanium')).toMatch(/sahipsiz karoda/);
    const n = unreadOwn(h.st, h.body);
    h.st.assayed![String(h.body.id)] = [];
    expect(unreadOwn(h.st, h.body)).toBeGreaterThanOrEqual(n);
    // What nobody read is said to be open, never told.
    expect(homeLine(h.st, h.body, 'titanium')).toMatch(/belirsiz/);
    expect(homeLine(h.st, h.body, 'titanium')).not.toMatch(/9\.?000/);
  });
  it('an ore is missing when no recipe for a known product can do without it', () => {
    const h = at(yard.s.state, id);
    const alloy = { titanium: 0, nickel: 0, tungsten: 0, rareEarth: 0 } as const;
    empty(h);
    lay(h, { ...alloy, iron: 20_000, carbon: 20_000, aluminum: 20_000 });
    const none = missingOres(h.st, h.col, homeOres(h.st, h.body));
    expect([...none]).toEqual(expect.arrayContaining(['titanium', 'nickel']));
    expect(none.has('iron')).toBe(false);
    // One of them at home is enough: high alloy can be made, and the others hold nothing up.
    lay(h, { ...alloy, iron: 20_000, carbon: 20_000, aluminum: 20_000, nickel: HOME_T });
    h.st.assayed![String(h.body.id)] = h.body.sectors.map((q) => q.index);
    const some = missingOres(h.st, h.col, homeOres(h.st, h.body));
    expect(some.has('titanium')).toBe(false);
    expect(plentyAtHome(oreNeeds(h.st, h.col, h.body), 'nickel')).toBe(true);
  });
});

describe('a run left to choose, and an AI, weigh home against the stone', () => {
  const scarce = () => {
    const h = at(yard.s.state, id);
    delete h.st.runs;
    lay(h, { titanium: 0, nickel: 0, tungsten: 0, rareEarth: 0 });
    empty(h);
    read(h);
    read(h, h.body.id);
    return h;
  };
  it('goes for the ore home lacks before a faster one home has', () => {
    const h = scarce();
    const q = h.stone.veins!.find((v) => v.resource === 'titanium' && v.ore!.g > 150_000)!.sectors[0]!;
    // Fixture: iron at the same place, digging three times as fast.
    h.stone.sectors[q]!.surface.iron = 5000;
    h.stone.veins!.push({ id: h.s.state.nextId++, resource: 'iron', layer: 'surface', sectors: [q], form: { kind: 'lens', d0: 0, d1: 50, s: [1] }, ore: { g: 700_000 } } as never);
    lay(h, { iron: 20_000 });
    const l = pickLode(h.s.state, h.st, h.col, h.stone, q, 420)!;
    expect(l.res).toBe('titanium');
    expect(pickLode(h.s.state, h.st, h.col, h.stone, q, 420, 'iron')!.res).toBe('iron');
    expect(promise(h.s.state, h.st, h.col, h.stone, drill)).toBe('ore');
    const miner = h.col.yard!.ready.find((r) => r.kit?.anchorN)!;
    expect(stoneSteps(h.s.state, h.st, h.col, fed).at(-1)).toMatchObject({ type: 'run', op: 'start', craft: miner.id, to: id, repeat: true });
  });
  it('sends nobody for what a mine at home brings up, and ends the repeat of a run that only brings that', () => {
    const h = scarce();
    const there = [...new Set(h.stone.veins!.map((v) => v.resource))].filter((r) => r !== 'water');
    lay(h, Object.fromEntries(there.map((r) => [r, 20_000])));
    expect(promise(h.s.state, h.st, h.col, h.stone, drill)).toBe('plain');
    expect(stoneSteps(h.s.state, h.st, h.col, fed).some((c) => c.type === 'run')).toBe(false);
    // The player may send one all the same.
    const miner = h.col.yard!.ready.find((r) => r.kit?.anchorN)!;
    expect(worthIt(h.s.state, h.st, h.col, h.stone, drill, {})).toBe(true);
    expect(h.send({ type: 'run', op: 'start', craft: miner.id, from: h.body.id, to: id, minT: 1, repeat: true })).toEqual({ ok: true });
    h.s.tick();
    const off = stoneSteps(h.s.state, h.st, h.col, fed);
    expect(off).toEqual([{ type: 'run', op: 'repeat', run: h.run()!.id, on: false }]);
    expect(h.judge(off[0]!)).toEqual({ ok: true });
  });
});

describe('the cost of a trip and the comparison on the screen', () => {
  it('is the yard\'s own bill: full tanks and a new take-off stage; the craft is paid once', () => {
    for (const style of ['mechanical', 'biological'] as const) {
      const w = stoneYard({ style });
      const look = w.craft.craft!.look;
      const k = tripCost(look);
      expect(k.propT).toBe(Math.floor(spaceStats(look).tankKg / 1000));
      expect(k.stage).toEqual(retrofitCost(withoutBoost(look), look).cost);
      expect(Object.keys(k.stage).length).toBeGreaterThan(0);
      expect(k.propellant).toBe(style === 'mechanical' ? 'fuel' : 'biomass');
      expect(costLine(k, 5)).toMatch(/tahmin/);
      expect(costLine(k, null)).not.toMatch(/ton başına/);
    }
  });
  it('tells grade and tonnes only of what was read', () => {
    const h = at(yard.s.state, id);
    const v = h.stone.veins!.find((x) => x.ore!.g > 150_000)!;
    expect(lodesAt(h.s.state, h.st, h.stone, v.sectors[0]!, 420).some((l) => l.vein === v.id)).toBe(false);
    expect(thereLine(null, null, 420, 6, 0)).toMatch(/belirsiz/);
    expect(thereLine(null, 'titanium', 420, 6, 3)).toMatch(/keşif/);
    read(h);
    const l = lodesAt(h.s.state, h.st, h.stone, v.sectors[0]!, 420).find((x) => x.vein === v.id)!;
    expect(thereLine(l, l.res, 420, 6, 12)).toMatch(/tenör %.*kazı/);
    // Half the light: twice the time, and it says so; none: what the battery it brought does, and no span.
    const days = (x: string) => Number(/~([\d.,]+) gün kazı/.exec(x)?.[1]?.replace(',', '.') ?? NaN);
    const slow = { ...l, ore: { ...l.ore!, g: 60_000 } };
    expect(days(thereLine(slow, l.res, 420, 6, 12, { share: 0.5, hours: 9 })) / days(thereLine(slow, l.res, 420, 6, 12))).toBeCloseTo(2, 0);
    expect(thereLine(slow, l.res, 420, 6, 12, { share: 0.5, hours: 9 })).toMatch(/zamanın %50/);
    expect(thereLine(slow, l.res, 420, 6, 12, { share: 0, hours: 14 })).toMatch(/bataryasıyla ~14 sa/);
    const p = drillPower(h.s.state, h.stone, yard.craft.craft!.look);
    expect(p.share).toBeGreaterThan(0);
    expect(p.hours).toBeGreaterThan(0);
    const n = oreNeeds(h.st, h.col, h.body);
    expect(againLine(n, null, null)).toMatch(/tek sefer/);
    expect(againLine({ home: { [l.res]: { own: 9000, free: 0 } }, missing: new Set() }, l, 6)).toMatch(/önerilmez/);
    expect(againLine({ home: {}, missing: new Set([l.res]) }, l, 6)).toMatch(/uygun/);
  });
  it('the grown miner with one large tank and one veil is never said to carry more than it can set down softly', () => {
    const w = stoneYard({ style: 'biological' });
    for (const k of [3, 5]) {
      const x = spaceTemplates(w.s.state, w.st, w.body, 'biological', { sp_miner: k }).find((q) => q.id === 'sp_miner')!;
      const landed = { ...x, style: 'biological' as const, pieces: withoutBoost(x).pieces! };
      const soft = softLoad(w.st, { kit: kitOf(landed) } as never, spaceStats(landed).dryKg, w.body);
      const a = abilityOf(w.s.state, w.st, w.body, { ...x, style: 'biological' }, w.stone, { load: true });
      expect(a.loadT ?? 0).toBeLessThanOrEqual(Math.max(0, soft));
    }
  });
});

describe('the way home ends where the craft can go on', () => {
  it('own ground cut off from every facility by a neighbour is left out; with nothing cut off, or no facility, nothing is', () => {
    const w = stoneYard();
    const { st, body, s } = at(w.s.state, w.stone.id);
    const y = { s: s.state, st };
    for (const q of body.sectors) {
      q.owner = q.index < 6 ? y.st.id : null;
      delete q.buildings.workshop;
    }
    expect(nearShop(y.s, y.st, body, 'mechanical')).toBeNull();
    body.sectors[1]!.buildings.workshop = 1;
    expect(nearShop(y.s, y.st, body, 'mechanical')).toBeNull();
    // Tiles 10 and 11 are own too, with water on both sides that nobody owns and these people cannot build across.
    for (const q of body.sectors) if (q.index >= 6) q.elevationM = body.seaLevelM! - 3000;
    for (const i of [10, 11]) Object.assign(body.sectors[i]!, { owner: y.st.id, elevationM: body.seaLevelM! + 300 });
    st.research!.done = st.research!.done.filter((t) => t !== 'A_AQUA_LIFE' && t !== 'A_LAND_LIFE');
    expect([...nearShop(y.s, y.st, body, 'mechanical')!].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5]);
    body.sectors[11]!.buildings.workshop = 1;
    expect(nearShop(y.s, y.st, body, 'mechanical')).toBeNull();
  });
});

describe('what another player is sent of a rich lode', () => {
  it('a stone nobody measured is not there; a measured one comes without lode, ore or tonnes until its ground is read, and then only to the reader', () => {
    // q38: the stone by home has a titanium lode in new worlds.
    const s = world('q38', { stateCount: 2 });
    const stone = s.bodies.find((b) => b.family === 'captured' && (b.veins ?? []).some((v) => v.resource === 'titanium'))!;
    const [me, other] = s.states as [typeof s.states[0], typeof s.states[0]];
    const sent = (id: number) => { const v = projectState(s, id); return [...v.bodies, ...(v.sky ?? [])].find((b) => b.id === stone.id); };
    const looked = (st: typeof me, level: 3 | 4) => { st.sky = { ...st.sky, [stone.id]: { level, progress: 0 } }; };
    expect(sent(me.id)).toBeUndefined();
    for (const level of [3, 4] as const) {
      looked(me, level);
      expect(sent(me.id), String(level)).toBeDefined();
      expect(JSON.stringify(sent(me.id))).not.toMatch(/titanium|veins/);
    }
    for (const k of ['known', 'assayed', 'deep', 'deepest', 'sounded'] as const) (me[k] ??= {})[stone.id] = stone.sectors.map((q) => q.index);
    expect(JSON.stringify(sent(me.id))).toMatch(/titanium/);
    expect(sent(other.id)).toBeUndefined();
    looked(other, 4);
    expect(JSON.stringify(sent(other.id))).not.toMatch(/titanium|veins/);
  });
});
