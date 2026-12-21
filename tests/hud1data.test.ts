// HUD.1-02 resource summaries and HUD.1-04 style families (pure, no DOM).
import { describe, expect, it } from 'vitest';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { Session } from '../src/sim/session';
import { aiStyle, defaultStyle, familyOf, OFFERED_STYLES, STYLE_FAMILIES } from '../src/sim/architecture';
import { compact, summary, type ResKind } from '../src/app/hudData';
import { testConfig } from './helpers';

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
