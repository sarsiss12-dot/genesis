/**
 * ENDÜSTRİ-2.1: what it costs a player to get exploration vehicles: the old way (own design, direct orders that are refused
 * while anything is missing) against one final order with its proposals. Same world, same rules, no zone, nothing granted in
 * the natural case; READY grants the technology and stands the plants (declared). The model player looks every six hours.
 * Counted: commands, refused attempts, recipe choices, hours until the first and the last vehicle.
 * Usage: OUT=x.json npx vitest run --config bench/vitest.config.ts bench/e21load.bench.ts
 */
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { Session } from '../src/sim/session';
import { buildPreview, reconcileAll } from '../src/sim/economy';
import { finalView, placeFor, techPath } from '../src/sim/finals';
import { colonyFlows } from '../src/sim/life';
import { planHour } from '../src/sim/economy';
import { facilities, facilityOf, newBook, spawnSector, styleOf, usableTemplate, produceBlock } from '../src/sim/vehicles';
import { BIOCHEM_SOLVENTS, DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { validateCommand } from '../src/sim/commands';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { validateState } from '../src/persist/validate';

const sp = (o: Partial<SpeciesDesign>): SpeciesDesign => ({ ...structuredClone(DEFAULT_SPECIES), ...o });
const LAND = sp({});
const AQUA = sp({ biochem: 'silicon', solvent: BIOCHEM_SOLVENTS.silicon[0]!, habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2, legs: 0 } });
const DAYS = Number(process.env.DAYS ?? 40);
const LOOK = 6;
const WORLDS = [3000, 50_000, 500_000].flatMap((pop) => [['land', LAND, false], ['aquatic', AQUA, false], ['land-bio', LAND, true]].map(([name, species, bio]) => ({ name: name as string, species: species as SpeciesDesign, bio: bio as boolean, pop })));

function play(w: (typeof WORLDS)[number], ready: boolean, units: number, way: 'direct' | 'final') {
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'e21', species: w.species, demoAssets: false, homeworld: 'fitted', startPopulation: w.pop });
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
  if (w.bio) st.vehicles = newBook('biological');
  st.vehicles ??= newBook('mechanical');
  const cls = w.species.habitat === 'aquatic' ? ('sub' as const) : ('land' as const);
  const fac = facilityOf(styleOf(st));
  const techs = techPath(st, ['C_VEHICLES', ...(w.bio ? ['A_BIOMASS'] : [])]);
  if (ready) {
    st.research!.done = [...new Set([...st.research!.done, ...techs])].sort();
    const home = body.sectors.find((q) => q.owner === st.id && (q.buildings.storage ?? 0) > 0 && spawnSector(body, cls, q.index) !== null)!;
    home.buildings.refinery = (home.buildings.refinery ?? 0) + 1;
    if (!facilities(body, st.id, styleOf(st), cls).length) home.buildings[fac] = (home.buildings[fac] ?? 0) + 1;
    reconcileAll(s.state);
    s.run(1);
  }
  const seen = { commands: 0, refused: 0, orders: 0, builds: 0, research: 0, design: 0, looks: 0 };
  const cmd = (c: Parameters<Session['submit']>[0]['cmd'], k: 'orders' | 'builds' | 'research' | 'design') => {
    // The rules of the tick it is carried out on, not only its shape: a refused order is seen as one.
    const ok = validateCommand(s.state, { issuer: st.id, cmd: c }).ok && s.submit({ issuer: st.id, cmd: c }).ok;
    seen.commands++;
    if (ok) s.run(1);
    if (ok) seen[k]++;
    else seen.refused++;
    return ok;
  };
  const mine = () => s.state.units.filter((u) => u.kind === 'vehicle' && u.owner === st.id).length;
  let first = -1;
  let last = -1;
  if (way === 'final') cmd({ type: 'final', op: 'add', bodyId: body.id, cls, role: 'scout', count: units }, 'orders');
  s.run(1);
  for (let h = 0; h < DAYS * 24 && last < 0; h++) {
    if (h % LOOK === 0) {
      seen.looks++;
      if (way === 'final') {
        const f = colonyFlows(s.state, st, col);
        for (const o of col.finals ?? []) for (const g of finalView(s.state, st, col, o, f, planHour(s.state, st, col, f, s.state.tick, false)).gaps) {
          if (g.act?.kind === 'research' && !g.act.running) g.act.techs.forEach((t, k) => cmd({ type: 'research', op: !k && !st.research!.projects.length ? 'start' : 'queue', tech: t }, 'research'));
          if (g.act?.kind === 'build' && g.act.ok) cmd({ type: 'build', bodyId: body.id, sector: g.act.sector, building: g.act.building }, 'builds');
        }
      } else {
        const miss = techs.filter((t) => !st.research!.done.includes(t) && !st.research!.projects.some((p) => p.tech === t) && !st.research!.queue.includes(t));
        if (miss.length) miss.forEach((t) => cmd({ type: 'research', op: st.research!.projects.length < 1 ? 'start' : 'queue', tech: t }, 'research'));
        else if (techs.every((t) => st.research!.done.includes(t))) {
          if (!st.vehicles.blueprints.length) cmd({ type: 'vehicle', op: 'design', name: 'Kaşif', cls, role: 'scout', parts: usableTemplate(s.state, st, cls, 'scout', styleOf(st)) }, 'design');
          else if (mine() + (col.vehicleOrders?.length ?? 0) < units) {
            const bp = st.vehicles.blueprints[0]!;
            const why = produceBlock(s.state, st, col, bp);
            // One order per look and vehicle; a refused one is looked into.
            if (!cmd({ type: 'vehicle', op: 'produce', bodyId: body.id, bp: bp.id }, 'orders')) {
              // The player reads the reason and builds what it names; for a lack of steel, wire or components a refinery.
              const need = why?.startsWith('uygun') ? fac : why?.startsWith('malzeme') && !w.bio ? 'refinery' : null;
              const has = need && (body.sectors.some((q) => q.owner === st.id && (q.buildings[need] ?? 0) > 0) || col.orders.some((o) => o.building === need));
              if (need && !has) {
                const p = placeFor(s.state, st, col, need, (i) => need === 'refinery' || spawnSector(body, cls, i) !== null);
                if (p.kind === 'build' && buildPreview(s.state, st.id, body.id, p.sector, need).ok) cmd({ type: 'build', bodyId: body.id, sector: p.sector, building: need }, 'builds');
              }
            }
          }
        }
      }
    }
    s.run(60);
    if (first < 0 && mine() > 0) first = h + 1;
    if (mine() >= units) last = h + 1;
  }
  const f = colonyFlows(s.state, st, col);
  return { world: `${w.name}-${w.pop}`, ready, units, way, first, last, ...seen, errors: validateState(s.state).slice(0, 2), left: last < 0 ? (way === 'final' ? (col.finals ?? []).map((o) => finalView(s.state, st, col, o, f).gaps.map((g) => g.text)) : [String(st.vehicles.blueprints[0] && produceBlock(s.state, st, col, st.vehicles.blueprints[0]))]) : [], stock: { steel: col.stock.steel ?? 0, wire: col.stock.wire ?? 0, components: col.stock.components ?? 0, biomass: col.stock.biomass ?? 0 } };
}

it('management load', () => {
  const out = [];
  for (const w of WORLDS) for (const ready of [false, true]) for (const units of [1, 5]) for (const way of ['direct', 'final'] as const) out.push(play(w, ready, units, way));
  writeFileSync(process.env.OUT ?? 'bench/e21/load.json', JSON.stringify(out, null, 1));
}, 1e9);
