/** BİLİM-1 stage A: three trees, three pools, real unlocks, equipment as orders, teams with a physical limit, lossless old saves. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { projectState } from '../src/net/view';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { envLock } from '../src/sim/collect';
import { validateCommand, type Command } from '../src/sim/commands';
import { gridHour, labInput, minableFor, planHour, scienceRate, storageCap, surveyTicks, deepScanLock, fullDepth } from '../src/sim/economy';
import { sightSectors } from '../src/sim/explore';
import { colonyRate, equipAll, FIT, FITS, fitKnown, fittedUnits, gearRate, hasFit, tileRate } from '../src/sim/fits';
import { planFit, planRole, ROLE_COST } from '../src/sim/fitOrders';
import { colonyFlows } from '../src/sim/life';
import { newComplex, newModule, project, widthLock } from '../src/sim/macro';
import { findBody } from '../src/sim/orbit';
import { processLock, PROCESS } from '../src/sim/processes';
import { BRANCHES, BUILDING_TECH, buildingLock, canCrossBuild, canExcavate, capacityFor, chainFor, CIVIL_WORK, closePrereqs, LAB_WORK, labOutput, leftOf, newResearch, prereqsMet, researchHour, TEAMS_MAX, TEAM_WORK, TEAM_WORK_MAX, TECH, TECHS, TREE_POOL, TREES, validateCatalog, wantsPool, zeroPoints } from '../src/sim/research';
import { hasTech } from '../src/sim/researchState';
import { hashState, Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { layOut } from '../src/sim/stores';
import { SCIENCE_POOLS, type GameState, type PoliticalState, type SciencePoints, type Sector } from '../src/sim/types';
import { ABILITIES, unlocksOf, type Ability } from '../src/sim/unlocks';
import { PART, VEHICLE_TECH } from '../src/sim/vehicles';
import { ORNAMENT } from '../src/sim/pieces';
import { testConfig } from './helpers';

const world = (seed = 'bilim-a', people = 50_000) => {
  const s = Session.fromConfig(testConfig({ seed, species: { ...structuredClone(DEFAULT_SPECIES), name: 'T' }, demoAssets: false, homeworld: 'fitted', startPopulation: people }));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const body = findBody(s.state, col.bodyId)!;
  return { s, st, col, body, rs: st.research!, own: () => body.sectors.filter((q) => q.owner === st.id) };
};
type W = ReturnType<typeof world>;
/** Test set-up (declared): everything needed lies in the stores. */
const rich = (w: W, t = 4000) => {
  const all = Object.fromEntries(['silicate', 'iron', 'copper', 'carbon', 'steel', 'wire', 'components', 'aluminum', 'alloy', 'highAlloy', 'semiconductor', 'cell', 'biomass'].map((m) => [m, t]));
  w.col.stores = [];
  (w.col as { stock: object }).stock = {};
  layOut(w.st, w.body, w.col, { stock: all });
};
const send = (w: W, cmd: Command) => {
  const v = validateCommand(w.s.state, { issuer: w.st.id, cmd });
  if (v.ok) {
    w.s.submit({ issuer: w.st.id, cmd });
    w.s.tick();
  }
  return v.ok ? null : v.reason;
};
const sum = (p: Partial<SciencePoints>) => SCIENCE_POOLS.reduce((a, k) => a + (p[k] ?? 0), 0);

describe('BİLİM-1 A: catalogue', () => {
  it('is valid; three trees with their own branches and start regions; ids of version 24 are all there', () => {
    expect(validateCatalog()).toEqual([]);
    // 41 of BİLİM-1/2 and the mining of small bodies (ASTEROİT-1).
    expect(TECHS).toHaveLength(42);
    for (const t of TREES) {
      const roots = TECHS.filter((x) => x.tree === t && !x.req.length && !x.anyOf.length);
      expect(roots.length, t).toBeGreaterThan(0);
      expect(new Set(TECHS.filter((x) => x.tree === t).map((x) => x.branch)).size).toBeGreaterThanOrEqual(3);
    }
    for (const x of TECHS) expect(BRANCHES[x.branch].tree).toBe(x.tree);
    const old = JSON.parse(readFileSync('tests/fixtures/save-v24-l11-species.json', 'utf8')) as { state: GameState };
    for (const st of old.state.states) for (const id of [...st.research!.done, ...st.research!.projects.map((p) => p.tech)]) expect(TECH.has(id), id).toBe(true);
    // The trees are linked: each has a technology that needs one of another.
    for (const t of TREES) expect(TECHS.some((x) => x.tree === t && [...x.req, ...x.anyOf].some((r) => TECH.get(r)!.tree !== t)), t).toBe(true);
  });
  it('the own science leads the price: 60 to 100 %, the one exception says why; a third kind is never put in for show', () => {
    for (const t of TECHS) {
      const own = (t.cost[TREE_POOL[t.tree]] ?? 0) / sum(t.cost);
      if (t.mixed) expect(own).toBeLessThan(0.6);
      else expect(own, t.id).toBeGreaterThanOrEqual(0.6);
      expect(Object.values(t.cost).filter((v) => v! > 0).length, t.id).toBeLessThanOrEqual(2);
      for (const v of Object.values(t.cost)) expect(v!, t.id).toBeGreaterThanOrEqual(sum(t.cost) * 0.1);
    }
    expect(TECHS.filter((t) => t.mixed).map((t) => t.id)).toEqual(['B_MATERIALS']);
    // Every kind of point is asked for by more than one tree.
    for (const p of SCIENCE_POOLS) expect(new Set(TECHS.filter((t) => (t.cost[p] ?? 0) > 0).map((t) => t.tree)).size).toBeGreaterThanOrEqual(2);
  });
  it('every researchable technology opens something real; those of later packages open nothing and are closed', () => {
    for (const t of TECHS) {
      if (t.future) expect(unlocksOf(t.id), t.id).toEqual([]);
      else expect(unlocksOf(t.id).length, t.id).toBeGreaterThan(0);
    }
    // No equipment hangs on nothing, each is bought with real material and work.
    for (const f of FITS) {
      expect(TECH.has(f.tech), f.id).toBe(true);
      expect(Object.values(f.cost).reduce((a, v) => a + v, 0), f.id).toBeGreaterThan(0);
      expect(f.work).toBeGreaterThan(0);
    }
  });
  it('OR ways: a species without mines, fields or vehicles reaches industry and flight by its own science', () => {
    expect(prereqsMet(['A_ECOLOGY', 'A_SOLVENT', 'B_GEOLOGY'], TECH.get('B_REFINING')!)).toBe(true);
    expect(prereqsMet(['B_EXTRACTION', 'B_GEOLOGY'], TECH.get('B_REFINING')!)).toBe(true);
    expect(prereqsMet(['C_OPTICS', 'C_VEHICLES', 'A_BIOMASS'], TECH.get('C_FLIGHT')!)).toBe(true);
    // The way of a water species to every technology of its medium asks for neither land building nor the land power source.
    const have = ['B_SUBSEA_BUILD', 'B_GEOTHERMAL', 'A_ECOLOGY', 'A_AQUA_LIFE'];
    for (const id of ['A_BIOMASS', 'A_EXOBIO', 'B_STORAGE', 'C_SONAR', 'C_VEHICLES', 'B_UNDERGROUND', 'B_REFINING', 'B_ALLOYS', 'B_MATERIALS']) {
      expect(chainFor({ done: have, projects: [], queue: [] }, id), id).not.toBeNull();
      const known = [...have];
      for (let more = true; more; ) {
        const next = TECHS.find((t) => !t.future && !known.includes(t.id) && !['B_LAND_BUILD', 'B_SOLAR', 'B_PHOTOVOLTAIC', 'A_LAND_LIFE'].includes(t.id) && prereqsMet(known, t));
        more = !!next;
        if (next) known.push(next.id);
      }
      expect(known, id).toContain(id);
    }
  });
});

describe('BİLİM-1 A: each technology works (the rule before and after it)', () => {
  const st = (done: string[]) => ({ research: newResearch(done, 'planet') }) as unknown as PoliticalState;
  const can: Record<Ability, (s: PoliticalState) => boolean> = {
    dig: (s) => canExcavate(s),
    seaDig: (s) => hasTech(s, 'B_SUBSEA_BUILD'),
    deepScan: (s) => deepScanLock(s) === null,
    fullDepth: (s) => fullDepth(s),
    measure: (s) => hasTech(s, 'B_GEO_SURVEY'),
    landLife: (s) => canCrossBuild(s, 'land'),
    aquaLife: (s) => canCrossBuild(s, 'liquid'),
    orbits: (s) => hasTech(s, 'C_CELESTIAL'),
    spectra: (s) => hasTech(s, 'C_ASTRONOMY'),
    vehicles: (s) => hasTech(s, VEHICLE_TECH),
    grown: (s) => hasTech(s, 'A_BIOMASS'),
    aircraft: (s) => hasTech(s, 'C_FLIGHT'),
    probeOrbit: (s) => hasTech(s, 'C_ORBIT'),
  };
  for (const t of TECHS.filter((x) => !x.future))
    it(`${t.id}: ${t.name}`, () => {
      // The widest hull needs the middle one too: known on both sides.
      const with2 = closePrereqs(new Set([t.id, ...(t.id === 'B_MATERIALS' ? ['B_LOGISTICS'] : [])]));
      const before = st(with2.filter((x) => x !== t.id));
      const after = st(with2);
      for (const u of unlocksOf(t.id)) {
        const open = (s: PoliticalState): boolean => {
          switch (u.kind) {
            case 'building': return buildingLock(s, u.building) === null;
            case 'fit': return fitKnown(s, FIT.get(u.fit)!);
            case 'recipe': return processLock(s, PROCESS.get(u.process)!) === null;
            case 'part': return hasTech(s, (PART.get(u.part) ?? ORNAMENT.get(u.part))!.tech!);
            case 'ore': return minableFor(s).includes(u.res);
            case 'source': return envLock(s, u.env as never) === null;
            case 'hull': return !(widthLock(s, u.width) ?? '').includes(t.name);
            case 'ability': return can[u.id](s);
          }
        };
        expect(open(before), `${t.id} ${JSON.stringify(u)} before`).toBe(false);
        expect(open(after), `${t.id} ${JSON.stringify(u)} after`).toBe(true);
      }
    });
  it('the abilities are the ones the simulation asks for', () => {
    for (const a of Object.values(ABILITIES)) expect(readFileSync(`src/sim/${a.rule.split('.')[0]}.ts`, 'utf8')).toContain(a.rule.split('.')[1]!);
    expect(Object.values(BUILDING_TECH).every((t) => unlocksOf(t!).some((u) => u.kind === 'building'))).toBe(true);
  });
});

/** A module of the wanted kind on the first own tile (test set-up). */
  const plant = (w: W, type: Parameters<typeof newModule>[3], n = 2): { sec: Sector; c: number; m: number[] } => {
    const sec = w.own().find((q) => q.population > 0) ?? w.own()[0]!;
    sec.macro = [];
    const c = newComplex(w.s.state, w.body, sec, 'life', [0, 1], true);
    c.legacy = true;
    c.width = 1;
    const m = Array.from({ length: n }, () => newModule(w.body, sec, w.s.state.nextId++, type, 's', 1));
    c.modules = m;
    if (!sec.macro.includes(c)) sec.macro.push(c);
    project(sec);
    return { sec, c: c.id, m: m.map((x) => x.id) };
  };
describe('BİLİM-1 A: equipment is built, not given', () => {
  for (const f of FITS)
    it(`${f.name} (${f.tech}): nothing on the day of the technology; ordered, paid and built it works in its plant only`, () => {
      const w = world(`fit-${f.id}`);
      w.rs.done = w.rs.done.filter((t) => t !== f.tech);
      for (const q of w.own()) for (const c of q.macro ?? []) for (const m of c.modules) delete m.fits;
      delete w.rs.gear;
      rich(w);
      const p = plant(w, f.types[0]!);
      const at = { bodyId: w.body.id, sector: p.sec.index } as const;
      const cmd: Command = { type: 'complex', ...at, op: 'fit', complex: p.c, module: p.m[0]!, fit: f.id };
      expect(send(w, cmd)).toMatch(/araştırma gerekli/);
      w.rs.done = [...w.rs.done, f.tech].sort();
      const value = () => (f.scope === 'plant' ? (f.use === 'separate' ? fittedUnits(p.sec, f.types[0]!, f.id) : tileRate(p.sec, f.types[0]!, f.use)) : f.scope === 'colony' ? colonyRate(w.body.sectors, w.st.id, f.use) : gearRate(w.st, f.use as 'survey'));
      const plain = f.use === 'separate' ? 0 : 1000;
      w.s.run(120);
      expect(value()).toBe(plain);
      const stock = { ...w.col.stock };
      expect(send(w, cmd)).toBeNull();
      const o = w.col.orders.find((x) => x.kind === 'fit')!;
      expect(o.module).toBe(p.m[0]);
      expect(send(w, cmd)).toMatch(/zaten iş var/);
      expect(Object.keys(o.cost).some((m) => (w.col.stock[m as 'steel'] ?? 0) < (stock[m as 'steel'] ?? 0))).toBe(true);
      expect(value()).toBe(plain);
      o.done = o.work - 1; // test set-up: the long part of the work is done
      o.held = {};
      o.cost = {};
      for (let h = 0; h < 48 && w.col.orders.some((x) => x.id === o.id); h++) w.s.run(60);
      expect(w.col.orders.some((x) => x.id === o.id)).toBe(false);
      w.s.run(60);
      const mods = p.sec.macro!.flatMap((c) => c.modules);
      expect(hasFit(mods.find((m) => m.id === p.m[0])!, f.id)).toBe(true);
      expect(hasFit(mods.find((m) => m.id === p.m[1])!, f.id)).toBe(false);
      // One of two units carries it: half its gain, no more; machines and gear serve everyone.
      expect(value()).toBe(f.use === 'separate' ? 1 : f.scope === 'plant' ? 1000 + f.gain / 2 : 1000 + f.gain);
      expect(send(w, cmd)).toMatch(/zaten takılı/);
      expect(validateState(w.s.state)).toEqual([]);
    });
  it('the underground plants of a tile are equipped by number and lose it with the plants', () => {
    const w = world('fit-deep');
    w.rs.done = closePrereqs(new Set([...w.rs.done, 'B_EXTRACTION', 'B_UNDERGROUND']));
    rich(w);
    const sec = w.own().find((q) => q.buildings.admin)!;
    sec.excavatedSlots = 3;
    sec.undergroundBuildings = { mine: 2 };
    expect(send(w, { type: 'complex', bodyId: w.body.id, sector: sec.index, op: 'fit', complex: null, fit: 'drill' })).toBeNull();
    const o = w.col.orders.find((x) => x.kind === 'fit')!;
    expect([o.layer, o.units, o.complex]).toEqual(['underground', 2, undefined]);
    o.done = o.work - 1;
    for (let h = 0; h < 72 && w.col.orders.some((x) => x.id === o.id); h++) w.s.run(60);
    expect(sec.deepFits).toEqual({ drill: 2 });
    expect(tileRate(sec, 'mine', 'mine', 'underground')).toBe(1250);
    expect(validateState(w.s.state)).toEqual([]);
    expect(send(w, { type: 'demolish', bodyId: w.body.id, from: sec.index, to: sec.index, layer: 'underground', building: 'mine', count: 1, confirm: true })).toBeNull();
    w.col.orders.find((x) => x.kind === 'demolish')!.done = w.col.orders.find((x) => x.kind === 'demolish')!.work - 1;
    for (let h = 0; h < 72 && w.col.orders.length; h++) w.s.run(60);
    expect(sec.deepFits).toEqual({ drill: 1 });
    expect(validateState(w.s.state)).toEqual([]);
  });
  it('changing the science of a laboratory costs material and work, keeps what still fits and gives half of the rest back', () => {
    const w = world('role');
    w.rs.done = closePrereqs(new Set([...w.rs.done, 'C_INSTRUMENTS', 'A_EXOBIO', 'C_OBSERVATION']));
    rich(w);
    const p = plant(w, 'biolab', 1);
    p.sec.macro![0]!.modules[0]!.fits = ['incubator', 'gauges'];
    const plan = planRole(w.s.state, w.st.id, w.body.id, p.sec.index, p.c, p.m[0]!, 'techlab');
    expect([plan.ok, plan.lost]).toEqual([true, ['incubator']]);
    expect(Object.values(plan.cost).reduce((a, v) => a + v, 0)).toBeGreaterThan(0);
    expect(ROLE_COST).toBeGreaterThanOrEqual(500);
    expect(send(w, { type: 'complex', bodyId: w.body.id, sector: p.sec.index, op: 'role', complex: p.c, module: p.m[0]!, to: 'farm' })).toMatch(/yalnız laboratuvar/);
    expect(send(w, { type: 'complex', bodyId: w.body.id, sector: p.sec.index, op: 'role', complex: p.c, module: p.m[0]!, to: 'techlab' })).toBeNull();
    expect(p.sec.buildings.biolab).toBe(1);
    const o = w.col.orders.find((x) => x.kind === 'role')!;
    o.done = o.work - 1;
    for (let h = 0; h < 72 && w.col.orders.length; h++) w.s.run(60);
    expect([p.sec.buildings.biolab ?? 0, p.sec.buildings.techlab]).toEqual([0, 1]);
    expect(p.sec.macro![0]!.modules[0]!.fits).toEqual(['gauges']);
    expect(validateState(w.s.state)).toEqual([]);
  });
  it('a wish for the whole colony stays within the stores; what is not paid is not promised', () => {
    const w = world('fit-all');
    w.rs.done = closePrereqs(new Set([...w.rs.done, 'A_HUSBANDRY']));
    rich(w, 60);
    const p = planFit(w.s.state, w.st.id, w.body.id, { sector: null }, 'greenhouse');
    expect(p.ok).toBe(true);
    for (const [m, v] of Object.entries(p.cost)) expect(v).toBeLessThanOrEqual(w.col.stock[m as 'steel'] ?? 0);
    const n = w.col.orders.length;
    expect(send(w, { type: 'fitAll', bodyId: w.body.id, fit: 'greenhouse' })).toBeNull();
    expect(w.col.orders.length - n).toBe(p.targets.length);
    for (const v of Object.values(w.col.stock)) expect(v).toBeGreaterThanOrEqual(0);
  });
});

describe('BİLİM-1 A: teams, laboratories and the one progress account', () => {
  const lab = (n: number) => capacityFor(n * 1000, true);
  const state = (projects: string[], pool: number, done = ['A_ECOLOGY', 'B_GEOLOGY', 'B_LAND_BUILD', 'C_OBSERVATION', 'B_SOLAR', 'A_HUSBANDRY']) => {
    const rs = newResearch(done, 'planet');
    rs.pool = { bio: pool, tech: pool, space: pool };
    rs.produced = { ...rs.pool };
    for (const tech of projects) rs.projects.push({ tech, paid: zeroPoints(), paused: false });
    return { st: { id: 1, research: rs } as unknown as PoliticalState, rs };
  };
  const paid = (rs: { projects: { paid: SciencePoints }[] }) => rs.projects.map((p) => sum(p.paid));

  it('points in stock are worked in by the hour: a team, the laboratories and the people each bound it', () => {
    const a = state(['A_BIOMASS'], 5000);
    researchHour(a.st, zeroPoints(), [], lab(1));
    expect(paid(a.rs)).toEqual([TEAM_WORK]);
    // Without a laboratory at work only the people do it: slower, never nothing.
    const b = state(['A_BIOMASS'], 5000);
    researchHour(b.st, zeroPoints(), [], lab(0));
    expect(paid(b.rs)).toEqual([CIVIL_WORK]);
    const c = state(['A_BIOMASS'], 5000);
    researchHour(c.st, zeroPoints(), [], capacityFor(0, false));
    expect(paid(c.rs)).toEqual([0]);
    // More laboratories give each team less and less more, up to a ceiling.
    const team = (n: number) => capacityFor(n * 1000, true).team;
    expect([team(1), team(4), team(9), team(16), team(25), team(400)]).toEqual([12, 24, 36, 48, 60, TEAM_WORK_MAX]);
    expect([1, 4, 8, 12, 400].map((n) => capacityFor(n * 1000, true).slots)).toEqual([3, 4, 5, 6, TEAMS_MAX]);
    expect(capacityFor(2000, true).cap).toBe(2 * LAB_WORK + CIVIL_WORK);
  });
  it('several branches move in the same hour, each from its own science; no point is counted twice', () => {
    const { st, rs } = state(['A_BIOMASS', 'B_EXTRACTION', 'C_CELESTIAL'], 400);
    for (let h = 0; h < 5; h++) researchHour(st, { bio: 3, tech: 2, space: 1 }, [], lab(3));
    expect(paid(rs).every((v) => v > 0)).toBe(true);
    for (const p of SCIENCE_POOLS) expect(rs.pool[p] + rs.projects.reduce((a, x) => a + x.paid[p], 0) + rs.used![p]).toBe(rs.produced[p]);
    expect(rs.projects[2]!.paid.bio).toBe(0);
    for (let h = 0; h < 60; h++) researchHour(st, zeroPoints(), [], lab(3));
    expect(rs.projects).toEqual([]);
    for (const p of SCIENCE_POOLS) expect(rs.pool[p] + rs.used![p]).toBe(rs.produced[p]);
  });
  it('a held team and a preferred tree come first, the others go on with what is left', () => {
    const { st, rs } = state(['A_BIOMASS', 'B_EXTRACTION', 'C_CELESTIAL'], 5000);
    rs.projects[2]!.lock = true;
    researchHour(st, zeroPoints(), [], { cap: 18, team: 12, slots: 3 });
    expect(paid(rs)).toEqual([3, 3, 12]);
    delete rs.projects[2]!.lock;
    rs.prio = 'planet';
    researchHour(st, zeroPoints(), [], { cap: 18, team: 12, slots: 3 });
    expect(paid(rs)).toEqual([6, 15, 15]);
  });
  it('pause keeps, cancel returns everything, the queue moves up, a goal brings its prerequisites in order', () => {
    const w = world('ops');
    const rs = w.rs;
    rs.done = ['A_ECOLOGY', 'A_LAND_LIFE', 'B_LAND_BUILD', 'B_SOLAR'];
    rs.granted = [...rs.done];
    const op = (o: string, tech?: string, focus?: string) => send(w, { type: 'research', op: o, ...(tech ? { tech } : {}), ...(focus ? { focus } : {}) } as Command);
    expect(TECH.get('C_ORBIT')?.req).toEqual(['C_LAUNCH', 'C_CELESTIAL']);
    expect(op('chain', 'B_ALLOYS')).toBeNull();
    // Of the two ways to refining one is taken, in an order that can be walked.
    expect([...rs.projects.map((p) => p.tech), ...rs.queue]).toEqual(['B_GEOLOGY', 'B_EXTRACTION', 'B_REFINING', 'B_ALLOYS']);
    expect(new Set([...rs.projects.map((p) => p.tech), ...rs.queue])).toEqual(new Set(chainFor({ done: ['A_ECOLOGY', 'A_LAND_LIFE', 'B_LAND_BUILD', 'B_SOLAR'], projects: [], queue: [] }, 'B_ALLOYS')));
    expect(op('chain', 'B_ALLOYS')).toMatch(/zaten/);
    expect(op('queue', 'C_OBSERVATION')).toBeNull();
    expect(op('up', 'C_OBSERVATION')).toBeNull();
    expect(rs.queue[0]).toBe('C_OBSERVATION');
    // An entry never overtakes what it depends on.
    expect(op('up', 'B_ALLOYS')).toBeNull();
    expect(rs.queue.indexOf('B_ALLOYS')).toBeGreaterThan(rs.queue.indexOf('B_REFINING'));
    w.s.run(600);
    const x = rs.projects[0]!;
    expect(sum(x.paid)).toBeGreaterThan(0);
    expect(op('lock', x.tech)).toBeNull();
    expect(op('lock', x.tech)).toMatch(/zaten/);
    expect(op('unlock', x.tech)).toBeNull();
    expect(op('pause', x.tech)).toBeNull();
    const kept = { ...x.paid };
    w.s.run(300);
    expect(x.paid).toEqual(kept);
    const pool = { ...rs.pool };
    const made = { ...rs.produced };
    expect(op('cancel', x.tech)).toBeNull();
    for (const p of SCIENCE_POOLS) expect(rs.pool[p] - pool[p]).toBeGreaterThanOrEqual(kept[p] - (rs.produced[p] - made[p]) - 60);
    expect(op('prio', undefined, 'space')).toBeNull();
    expect(rs.prio).toBe('space');
    expect(op('prio')).toBeNull();
    expect(rs.prio).toBeUndefined();
    expect(validateState(w.s.state)).toEqual([]);
  });
  it('a preferred tree seats the same people in its own laboratories first', () => {
    const { st, rs } = state([], 0);
    const inp = { labs: (['biolab', 'techlab', 'observatory'] as const).map((building) => ({ building, count: 2, power: 1000, condition: 1000 })), staffing: 500, population: 0, tick: 0 };
    expect(labOutput(st, inp)).toEqual({ bio: 8, tech: 8, space: 8 });
    rs.prio = 'life';
    expect(labOutput(st, inp)).toEqual({ bio: 16, tech: 4, space: 4 });
  });
  it('power cut, missing people, missing material: production and teams stand still, points stay', () => {
    const w = world('cut');
    rich(w);
    plant(w, 'techlab', 2);
    const f = colonyFlows(w.s.state, w.st, w.col);
    const g = gridHour(w.s.state, w.body, w.st, w.col, w.s.state.tick, false, f.staffing, f.powerStaff);
    const inp = labInput(w.body, w.st, w.col, g, f, 60);
    expect(inp.labs.length).toBeGreaterThan(0);
    const some = sum(labOutput(w.st, { ...inp, labs: inp.labs.map((l) => ({ ...l, power: 1000 })), staffing: 1000 }));
    const none = (over: object) => sum(labOutput(w.st, { ...inp, staffing: 1000, population: 0, labs: inp.labs.map((l) => ({ ...l, power: 1000, ...over })) }));
    expect(some).toBeGreaterThan(0);
    expect([none({ power: 0 }), none({ condition: 0 })]).toEqual([0, 0]);
    expect(sum(labOutput(w.st, { ...inp, population: 0, staffing: 0 }))).toBe(0);
  });
  it('laboratories nobody needs rest and come back when there is work', () => {
    const w = world('rest');
    plant(w, 'techlab', 2);
    w.rs.pool = { bio: 900, tech: 900, space: 900 };
    w.rs.projects = [];
    w.rs.queue = [];
    expect(wantsPool(w.rs, 'bio')).toBe(false);
    w.s.run(60 * 8);
    const labs = Object.keys(w.col.rest ?? {}).filter((k) => /lab:/.test(k));
    expect(labs.length).toBeGreaterThan(0);
    w.rs.pool.tech = 0;
    w.s.run(120);
    expect(Object.keys(w.col.rest ?? {}).filter((k) => /lab:/.test(k))).toEqual([]);
    expect(validateState(w.s.state)).toEqual([]);
  });
});

describe('BİLİM-1 A: a real LOJİSTİK-1.1 save (version 24, written by that code)', () => {
  const text = readFileSync('tests/fixtures/save-v24-l11-species.json', 'utf8');
  const exp = JSON.parse(readFileSync('tests/fixtures/save-v24-l11-species.expected.json', 'utf8')) as Record<string, unknown>[];
  it('keeps every technology, point, project, order, tonne and rate; a running project keeps its price', () => {
    const old = (JSON.parse(text) as { state: GameState }).state;
    const { state, migratedFrom } = loadSave(text);
    expect([migratedFrom, state.schema]).toEqual([24, 30]);
    state.states.forEach((st, i) => {
      const was = old.states[i]!;
      const col = st.life!.colonies[0]!;
      const b = findBody(state, col.bodyId)!;
      expect(st.research!.done).toEqual(was.research!.done);
      expect(st.research!.pool).toEqual(was.research!.pool);
      expect(st.research!.projects.map(({ cost: _c, ...p }) => p)).toEqual(was.research!.projects);
      expect(st.research!.queue).toEqual(was.research!.queue);
      expect(col.stores).toEqual(was.life!.colonies[0]!.stores);
      expect(col.loads).toEqual(was.life!.colonies[0]!.loads);
      expect(col.orders.map(({ fits: _f, ...o }) => o)).toEqual(was.life!.colonies[0]!.orders);
      const f = colonyFlows(state, st, col);
      const h = state.lifeNext!;
      const g = gridHour(state, b, st, col, h, false, f.staffing, f.powerStaff);
      const p = planHour(state, st, col, f, h, false);
      const now = { food: f.foodFull, wild: f.foodWild, liquid: f.liquidFull, cap: storageCap(b, st.id), sci: scienceRate(state, st), survey: surveyTicks(st), sightLand: sightSectors(state, st.id, 'land'), sightSea: sightSectors(state, st.id, 'liquid'), gen: g.components.map((c) => [c.genKw, c.capacity]), mines: p.mines.map((m) => m.rate ?? null), works: p.works.map((w) => w.rate), sep: p.sep, collect: p.collect.map((c) => c.milli) };
      expect(now).toEqual(exp[i]);
    });
    const p = state.states.flatMap((s) => s.research!.projects).find((x) => x.tech === 'B_PHOTOVOLTAIC')!;
    expect(p.cost).toEqual({ tech: 110 });
    expect(leftOf(p)).toEqual({ bio: 0, tech: 110 - p.paid.tech, space: 0 });
    expect(validateState(state)).toEqual([]);
  });
  it('plays on: old projects end at the old price, ordered modules arrive with what they had, twice the same', () => {
    const run = () => {
      const { state, log } = loadSave(text);
      const s = new Session(state, log);
      s.run(1440 * 6);
      return s.state;
    };
    const a = run();
    expect(hashState(run())).toBe(hashState(a));
    expect(validateState(a)).toEqual([]);
    for (const st of a.states) expect(st.research!.done.length).toBeGreaterThan(0);
    const again = loadSave(createSave(a, [])).state;
    expect(hashState(again)).toBe(hashState(a));
  });
});

describe('BİLİM-1 A: authority and secrecy', () => {
  it('a rival sees neither research nor equipment; the owner sees both', () => {
    const w = world('secret');
    const other = w.s.state.states[1]!;
    for (const q of w.own()) q.macro?.forEach((c) => c.modules.forEach((m) => (m.fits = ['gauges'])));
    w.own()[0]!.deepFits = { drill: 1 };
    const text = JSON.stringify(projectState(w.s.state, other.id).states.find((s) => s.id === w.st.id));
    expect(text).toContain('"research":null');
    const seen = projectState(w.s.state, other.id).bodies.flatMap((b) => b.sectors).filter((q) => q.owner === w.st.id);
    expect(JSON.stringify(seen)).not.toMatch(/gauges|deepFits/);
    const mine = projectState(w.s.state, w.st.id).bodies.flatMap((b) => b.sectors).filter((q) => q.owner === w.st.id);
    expect(JSON.stringify(mine)).toMatch(/gauges/);
    expect(JSON.stringify(mine)).toMatch(/deepFits/);
    // Orders for a foreign colony are refused.
    const col = other.life!.colonies[0]!;
    expect(validateCommand(w.s.state, { issuer: w.st.id, cmd: { type: 'fitAll', bodyId: col.bodyId + 9999, fit: 'drill' } }).ok).toBe(false);
  });
  it('the founders brought what they knew: a new world starts equipped, a technology learnt later is not', () => {
    const w = world('start');
    const mods = w.own().flatMap((q) => (q.macro ?? []).flatMap((c) => c.modules));
    for (const f of FITS) {
      const carries = mods.some((m) => hasFit(m, f.id));
      if (!fitKnown(w.st, f)) expect(carries, f.id).toBe(false);
    }
    const n = mods.filter((m) => m.fits?.length).length;
    w.rs.done = closePrereqs(new Set(TECHS.filter((t) => !t.future).map((t) => t.id)));
    expect(mods.filter((m) => m.fits?.length)).toHaveLength(n);
    equipAll(w.s.state, w.st);
    expect(mods.filter((m) => m.fits?.length).length).toBeGreaterThan(n);
    expect(validateState(w.s.state)).toEqual([]);
  });
});
