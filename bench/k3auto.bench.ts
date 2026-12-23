/**
 * KOMPLEKS-3 K3-6: how automation builds. One player with full-automation zones on every own tile (and the suggested
 * research) beside AI states, DAYS days, nothing injected. For every colony: complexes by width, how full they are,
 * each hull ordered (found / grow, function, why no complex of that function was enlarged instead), modules ordered,
 * switched or taken down, crises and idle industry.
 * Usage: POP=50000 KIND=land DAYS=40 AI=1 OUT=x.json npx vitest run --config bench/vitest.config.ts bench/k3auto.bench.ts
 */
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { capacityOf, complexAtSlot, FAMILY, familyOf, macroSlots } from '../src/sim/macro';
import { planGrow, widthNeed } from '../src/sim/complexes';
import { colonyFlows } from '../src/sim/life';
import { scienceRate, suggestBuild } from '../src/sim/economy';
import { suggestResearch } from '../src/sim/research';
import { validateState } from '../src/persist/validate';

const KINDS: Record<string, SpeciesDesign> = {
  land: structuredClone(DEFAULT_SPECIES),
  aquatic: { ...structuredClone(DEFAULT_SPECIES), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2, legs: 0 } } as SpeciesDesign,
};
it('auto', () => {
  const DAYS = Number(process.env.DAYS ?? 40);
  const pop = Number(process.env.POP ?? 50000);
  const kind = process.env.KIND ?? 'land';
  const ai = Number(process.env.AI ?? 1);
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: process.env.SEED ?? 'k3-auto', species: KINDS[kind]!, demoAssets: false, homeworld: 'fitted', startPopulation: pop, stateCount: 1 + ai, ...(process.env.STYLE === 'biological' ? { vehicleStyle: 'biological' as const } : {}) });
  const me = s.state.states[0]!;
  const log = new Map<number, Record<string, number>>();
  const bump = (k: number, key: string) => { const m = log.get(k) ?? {}; m[key] = (m[key] ?? 0) + 1; log.set(k, m); };
  const seen = new Set<number>(s.state.states.flatMap((st) => (st.life?.colonies ?? []).flatMap((c) => c.orders.map((o) => o.id))));
  const hulls: string[] = [];
  const says: string[][] = [];
  const techDay: Record<string, number> = {};
  for (let d = 1; d <= DAYS; d++) {
    const col = me.life!.colonies[0]!;
    const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
    if (process.env.ZONES !== '0') for (const q of body.sectors) if (q.owner === me.id && !col.zones.some((z) => z.from === q.index)) s.submit({ issuer: me.id, cmd: { type: 'zone', bodyId: body.id, op: 'add', from: q.index, to: q.index, kind: 'mixed', auto: 'full', budget: 20000 } });
    const sug = suggestResearch(me.research!, me.research!.focus, scienceRate(s.state, me), new Set(widthNeed(s.state, me)));
    if (sug && !me.research!.projects.length) s.submit({ issuer: me.id, cmd: { type: 'research', op: 'start', tech: sug.id } });
    for (let k = 0; k < 1440; k++) {
      for (const e of s.tick()) if (/crisis|starv|famine|commandRejected/i.test(e.type)) {
        bump(-1, e.type);
        if (e.type === 'commandRejected' && hulls.length < 400 && !String(e.reason).includes('bölge')) hulls.push(`d${d} REJECTED ${e.issuer} ${e.commandType}: ${e.reason}`);
      }
      if (k % 30 !== 0 && k % 30 !== 1) continue;
      s.state.states.forEach((st, i) => {
        for (const c of st.life?.colonies ?? []) for (const o of c.orders) {
          if (seen.has(o.id)) continue;
          seen.add(o.id);
          if (o.kind !== 'hull') { bump(i, `${o.kind}:${o.building ?? '-'}`); continue; }
          const b = s.state.bodies.find((x) => x.id === c.bodyId)!;
          const x = b.sectors[o.sector]!.macro!.find((q) => q.id === o.complex)!;
          if (x.want && x.width > 0) { bump(i, `GROW:${x.family}`); hulls.push(`d${d} ${i} grow ${x.family} s${o.sector} w${x.width}`); continue; }
          const others = b.sectors.filter((q) => q.owner === st.id).flatMap((q) => (q.macro ?? []).filter((m) => m.id !== x.id && m.family === x.family && m.width > 0).map((m) => ({ q, m })));
          const why = others.map(({ q, m }) => `s${q.index}:${m.modules.length}/${capacityOf(m)}:${planGrow(s.state, st.id, b.id, q.index, m.id).reason ?? 'OK'}`);
          bump(i, `FOUND:${x.family}`);
          hulls.push(`d${d} ${i} found ${x.family} s${o.sector} | ${why.join(' ; ')}`);
        }
      });
    }
    s.state.states.forEach((st, i) => {
      for (const c of st.life?.colonies ?? []) {
        const b = s.state.bodies.find((x) => x.id === c.bodyId)!;
        const f = colonyFlows(s.state, st, c);
        const g = suggestBuild(s.state, st, c, f, b.sectors.filter((q) => q.owner === st.id).map((q) => q.index), i > 0 ? 'ai' : 'mixed');
        const line = 'none' in g ? `- ${g.none}` : `+ ${g.building} s${g.sector} ${g.reason}`;
        const l = (says[i] ??= []);
        const free = f.workforce - f.coreCap - f.upkeep - Math.ceil(f.demand.service / 2) - f.demand.mining - f.demand.industry - f.demand.science;
        if (l.at(-1)?.slice(l.at(-1)!.indexOf(':') + 1) !== line) l.push(`d${d} free ${free}:${line}`);
      }
    });
    s.state.states.forEach((st, i) => { for (const t of ['B_LOGISTICS', 'B_MATERIALS', 'C_VEHICLES']) if (st.research?.done.includes(t) && techDay[`${i}:${t}`] === undefined) techDay[`${i}:${t}`] = d; });
  }
  const rows = s.state.states.map((st, i) => {
    const cols = st.life?.colonies ?? [];
    return cols.map((c) => {
      const b = s.state.bodies.find((x) => x.id === c.bodyId)!;
      const own = b.sectors.filter((q) => q.owner === st.id);
      const all = own.flatMap((q) => q.macro ?? []);
      const f = colonyFlows(s.state, st, c);
      return {
        i, tiles: own.length, people: own.reduce((a, q) => a + q.population, 0),
        widths: [0, 1, 2, 3].map((w) => all.filter((x) => x.width === w).length),
        families: Object.fromEntries(Object.keys(FAMILY).map((k) => [k, all.filter((x) => x.family === k).map((x) => `${x.modules.length}/${capacityOf(x)}`).join(' ')])),
        freeSlots: own.reduce((a, q) => a + macroSlots(b, q).filter((v, j) => v.usable && !complexAtSlot(q, j)).length, 0),
        food: [f.foodProd, f.foodUse], workforce: f.workforce, jobs: [f.demand.mining, f.demand.industry, f.demand.science], build: own.reduce((a, q) => { for (const [k, v] of Object.entries(q.buildings)) a[k] = (a[k] ?? 0) + (v ?? 0); return a; }, {} as Record<string, number>),
        stock: Object.fromEntries(Object.entries(c.stock).map(([k, v]) => [k, v])), log: log.get(i) ?? {},
      };
    });
  });
  void familyOf;
  writeFileSync(process.env.OUT ?? 'bench/k3/auto.json', JSON.stringify({ pop, kind, days: DAYS, events: log.get(-1) ?? {}, techDay, invalid: validateState(s.state), rows, hulls, says }, null, 1));
}, 1e9);
