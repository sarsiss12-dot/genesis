// HUD.1-02 resource summaries and HUD.1-04 style families (pure, no DOM).
import { isAssayed } from '../src/sim/economy';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { Session } from '../src/sim/session';
import { aiStyle, defaultStyle, familyOf, OFFERED_STYLES, STYLE_FAMILIES } from '../src/sim/architecture';
import { compact, summary, type ResKind } from '../src/app/hudData';
import { testConfig } from './helpers';
import { isKnown } from '../src/sim/explore';

const sp = (over: Partial<SpeciesDesign> = {}): SpeciesDesign => {
  const d = { ...structuredClone(DEFAULT_SPECIES), name: 'Test', ...over };
  if (!('diet' in over)) d.diet = d.metabolism === 'heterotroph' ? 'omnivore' : null;
  return d;
};
const COAST = sp({ name: 'Kıyı', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', metabolism: 'heterotroph', diet: 'carnivore', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2 } });
const game = (d: SpeciesDesign, pop = 50000) => Session.fromConfig(testConfig({ seed: 'f40', species: d, demoAssets: false, homeworld: 'fitted', startPopulation: pop }));
const KINDS: ResKind[] = ['energy', 'materials', 'food', 'people'];

describe('style families (HUD.1-04)', () => {
  it('three offered families, legacy fiber maps to A, AI picks a habitat-suitable family', () => {
    expect(OFFERED_STYLES).toEqual(['lattice', 'strata', 'shell']);
    expect(familyOf('fiber').id).toBe('A');
    expect(familyOf('shell').id).toBe('C');
    expect(OFFERED_STYLES).not.toContain('fiber');
    expect(OFFERED_STYLES).toContain(defaultStyle(sp()));
    for (let i = 1; i < 8; i++) {
      for (const habitat of ['terrestrial', 'aquatic', 'amphibious', 'subterranean'] as const) {
        const d = sp({ habitat });
        const s = aiStyle('lattice', i, d);
        const fam = familyOf(s);
        expect(fam.suits, `${habitat} ${s}`).toContain(habitat);
        if (STYLE_FAMILIES.filter((f) => f.suits.includes(habitat)).length > 1) expect(fam.id).not.toBe('A');
      }
    }
    // Deterministic: same inputs, same answer.
    expect(aiStyle('strata', 3, COAST)).toBe(aiStyle('strata', 3, COAST));
  });
});

describe('resource summaries (HUD.1-02)', () => {
  it('local scope on a body without a colony is an honest empty state; global sums own colonies', () => {
    const s = game(COAST);
    const st = s.state.states[0]!;
    const home = st.life!.colonies[0]!.bodyId;
    const other = s.state.bodies.find((b) => b.id !== home && !st.life!.colonies.some((c) => c.bodyId === b.id))!;
    for (const k of KINDS) {
      const e = summary(k, s.state, st, 'local', other.id);
      expect(e.empty).toContain('koloniniz yok');
      expect(e.rows).toHaveLength(0);
      const l = summary(k, s.state, st, 'local', home);
      const g = summary(k, s.state, st, 'global', other.id);
      expect(l.empty).toBeNull();
      // One colony: local at home equals global.
      expect(g.chip).toBe(l.chip);
    }
    const ppl = summary('people', s.state, st, 'global', home);
    expect(ppl.rows[0]!.label).toBe('Nüfus');
    expect(Number(ppl.chip.replace(/\D/g, ''))).toBeGreaterThan(40000);
  });

  it('energy lists fuels separately (kW and t never summed); food lists only categories the species has', () => {
    const s = game(COAST);
    const st = s.state.states[0]!;
    const home = st.life!.colonies[0]!.bodyId;
    const en = summary('energy', s.state, st, 'local', home);
    expect(en.chip).toMatch(/kW$/);
    const fuelHead = en.rows.findIndex((r) => r.head && r.label === 'Yakıtlar');
    expect(fuelHead).toBeGreaterThan(0);
    expect(en.rows.slice(0, fuelHead).every((r) => /kW|kWh|^\d+$/.test(r.value))).toBe(true);
    expect(en.rows.slice(fuelHead + 1).some((r) => r.label.includes('Amonyak') && r.value.endsWith(' t'))).toBe(true);
    expect(en.rows.some((r) => r.value.includes('kilitli'))).toBe(true);
    const food = summary('food', s.state, st, 'local', home);
    const labels = food.rows.map((r) => r.label);
    const ranches = s.state.bodies.find((b) => b.id === home)!.sectors.reduce((a, x) => a + (x.owner === st.id ? (x.buildings.ranch ?? 0) : 0), 0);
    expect(labels.includes('Kapalı yetiştirme')).toBe(ranches > 0);
    expect(labels).not.toContain('Ekili tarlalar');
    expect(labels.some((l) => l.includes('yaşam sıvısı'))).toBe(true);
    // A herbivore never sees a husbandry row; a water species has no fuel reserve row.
    const h = game(sp({ diet: 'herbivore' }));
    const hst = h.state.states[0]!;
    const hf = summary('food', h.state, hst, 'global', 0);
    expect(hf.rows.map((r) => r.label)).not.toContain('Kapalı yetiştirme');
    const he = summary('energy', h.state, hst, 'global', 0);
    expect(he.rows.some((r) => r.label.includes('yakıt rezervi'))).toBe(false);
    expect(compact(2400)).toBe('2,4k');
    expect(compact(1_250_000)).toBe('1,3M');
  });
});

import { buildOverlay } from '../src/app/overlays';
import { cleanPins, loadPins, savePins, togglePin, MAX_PINS } from '../src/app/pins';
import { solarKw } from '../src/sim/economy';
import { underHud } from '../src/app/render';

describe('map overlays, quick-select pins, label rule (F4.1-04, HUD.1-03/04)', () => {
  it('overlay: own zones and grid marks; survey only for known sectors (strict for unknown bodies), estimates until assayed', () => {
    const s = game(COAST);
    const st = s.state.states[0]!;
    const col = st.life!.colonies[0]!;
    const home = s.state.bodies.find((b) => b.id === col.bodyId)!;
    const own = home.sectors.filter((x) => x.owner === st.id).map((x) => x.index);
    s.submit({ issuer: st.id, cmd: { type: 'zone', bodyId: home.id, op: 'add', from: own[0]!, to: own[0]!, kind: 'mining' } });
    s.tick();
    const o = buildOverlay(s.state, st.id, home.id, { zones: true, grid: true, survey: true });
    expect(o.zones).toHaveLength(1);
    expect(o.zones[0]!.sectors).toEqual([own[0]]);
    expect([...o.grid.values()]).toContain('node');
    expect(o.survey.length).toBeGreaterThan(0);
    for (const x of o.survey) expect(st.known ? isKnown(st, home.id, x.sector) : true).toBe(true);
    // F5.0-02 (changed requirement): unanalysed deposits show only an anonymous '?' signal (no type, no
    // amount); analysed ones an estimate with two significant digits; exact only after measuring research.
    for (const x of o.survey) {
      const analysed = isAssayed(st, home.id, x.sector);
      if (!analysed) expect([x.material, x.amount, /^\?+$/.test(x.glyph)]).toEqual([null, null, true]);
      else expect(x.exact).toBe(false);
      if (x.amount !== null) expect(String(x.amount)).toMatch(/^\d{1,2}0*$/);
    }
    // A body the player has never seen: nothing.
    const other = s.state.bodies.find((b) => b.surfaceKind === 'rocky' && b.id !== home.id && !(String(b.id) in (st.known ?? {})));
    if (other) expect(buildOverlay(s.state, st.id, other.id, { zones: true, grid: true, survey: true }).survey).toHaveLength(0);
    // Flags off: empty.
    const none = buildOverlay(s.state, st.id, home.id, { zones: false, grid: false, survey: false });
    expect(none.zones.length + none.grid.size + none.survey.length).toBe(0);
  });

  it('pins: per world, cleaned of foreign/missing ids, bounded', () => {
    const mem = new Map<string, string>();
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    const s = game(COAST);
    const st = s.state.states[0]!;
    const mine = s.state.units.filter((u) => u.owner === st.id).map((u) => u.id);
    const foreign = s.state.units.find((u) => u.owner !== st.id)?.id ?? 99998;
    let pins = togglePin([], mine[0]!);
    pins = togglePin(pins, 99999);
    pins = togglePin(pins, foreign);
    savePins(store, 'w1', pins);
    expect(loadPins(store, 'w1')).toEqual(pins);
    expect(loadPins(store, 'w2')).toEqual([]);
    expect(cleanPins(loadPins(store, 'w1'), s.state, st.id)).toEqual([mine[0]]);
    expect(togglePin(pins, mine[0]!)).not.toContain(mine[0]);
    let many: number[] = [];
    for (let i = 0; i < 20; i++) many = togglePin(many, i);
    expect(many).toHaveLength(MAX_PINS);
    mem.set('genesis.pins.v1', '{bad');
    expect(loadPins(store, 'w1')).toEqual([]);
  });

  it('solar gives nothing at night, never a negative output (bug found by the energy dropdown)', () => {
    const s = game(sp());
    const home = s.state.bodies.find((b) => b.id === s.state.homeBodyId)!;
    let min = 0;
    let max = 0;
    for (let t = 0; t < 1440; t += 120)
      for (const sec of home.sectors) {
        const v = solarKw(home, sec, t);
        min = Math.min(min, v);
        max = Math.max(max, v);
      }
    expect(min).toBe(0);
    expect(max).toBeGreaterThan(0);
  });

  it('world labels are not drawn under HUD rectangles', () => {
    const rects = [{ x0: 0, y0: 0, x1: 640, y1: 48 }];
    expect(underHud(100, 20, rects)).toBe(true);
    expect(underHud(100, 52, rects)).toBe(true);
    expect(underHud(100, 80, rects)).toBe(false);
  });
});
