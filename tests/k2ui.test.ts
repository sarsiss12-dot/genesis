/** KOMPLEKS-2: what the screens derive: discovery cards and journal, vein marks, element filter. */
import { describe, expect, it } from 'vitest';
import { FindTracker, journal } from '../src/app/discovery';
import { buildOverlay, NO_OVERLAYS } from '../src/app/overlays';
import { assay, assayDeep, noteFound } from '../src/sim/economy';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { Session } from '../src/sim/session';
import { createSave, loadSave } from '../src/persist/save';

const world = () => Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'k1-ui', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50000 });
const F = { ...NO_OVERLAYS, survey: true };

describe('K2-1 discovery card and journal', () => {
  it('start knowledge is silent; one tick is one card; a repeat, a load and another player show nothing', () => {
    const s = world();
    for (let k = 0; k < 100; k++) s.tick();
    const now = s.state.tick;
    const [st, other] = s.state.states;
    const body = s.state.bodies.find((b) => b.id === s.state.homeBodyId)!;
    st!.found = { iron: { tick: -1, bodyId: body.id, sector: 0, layer: 'surface' } };
    const t = new FindTracker();
    expect(t.take(s.state, st!.id)).toEqual([]);
    expect(journal(s.state, st!.id)).toEqual([]);
    const sec = body.sectors[5]!;
    sec.surface = { gold: 100, titanium: 900 };
    assay(st!, body.id, 5);
    noteFound(st!, body, 5, 'surface', now);
    const g = t.take(s.state, st!.id);
    expect(g.map((x) => x.map((f) => f.res).sort())).toEqual([['gold', 'titanium']]);
    expect(t.take(s.state, st!.id)).toEqual([]);
    noteFound(st!, body, 5, 'surface', now);
    expect(t.take(s.state, st!.id)).toEqual([]);
    // The other player's registry never reaches this one's card or journal.
    other!.found = { uranium: { tick: now, bodyId: body.id, sector: 9, layer: 'surface' } };
    expect(t.take(s.state, st!.id)).toEqual([]);
    expect(journal(s.state, st!.id).map((f) => f.res).sort()).toEqual(['gold', 'titanium']);
    // A loaded game: history in the journal, no second celebration.
    const again = loadSave(createSave(s.state, [])).state;
    expect(t.take(again, st!.id)).toEqual([]);
    expect(journal(again, st!.id)).toHaveLength(2);
  });
});

describe('K2-1 vein marks', () => {
  it('unknown ground has no mark, detected ground is anonymous, analysed ground names its elements; layers and the filter are separate', () => {
    const s = world();
    const st = s.state.states[0]!;
    const body = s.state.bodies.find((b) => b.id === s.state.homeBodyId)!;
    const key = String(body.id);
    const own = body.sectors.filter((x) => x.owner === st.id).map((x) => x.index);
    const at = own.find((i) => !st.assayed![key]!.includes(i))!;
    const dark = body.sectors.find((x) => !st.known![key]!.includes(x.index))!;
    dark.surface = { gold: 9000 };
    const sec = body.sectors[at]!;
    sec.surface = { titanium: 9000, iron: 500 };
    sec.underground = { uranium: 7000 };
    const marks = (filter: 'iron' | null = null) => buildOverlay(s.state, st.id, body.id, F, filter).survey;
    expect(marks().some((m) => m.sector === dark.index)).toBe(false);
    const q = marks().filter((m) => m.sector === at);
    expect(q).toHaveLength(1);
    expect(q[0]).toMatchObject({ layer: 'surface', material: null, amount: null, items: [], glyph: '?' });
    expect(JSON.stringify(q)).not.toMatch(/titanium|iron|uranium|depth/);
    assay(st, body.id, at);
    const a = marks().filter((m) => m.sector === at);
    expect(a).toHaveLength(1);
    expect(a[0]!.items.map((x) => x.res)).toEqual(['titanium', 'iron']);
    expect(marks('iron').find((m) => m.sector === at)!.items.map((x) => x.res)).toEqual(['iron']);
    assayDeep(st, body.id, at);
    expect(marks().filter((m) => m.sector === at && m.layer === 'underground').map((m) => m.material)).toEqual(['uranium']);
  });
});
