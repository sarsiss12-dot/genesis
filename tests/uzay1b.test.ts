/** UZAY-ARAÇ-1 B: modules, figures, building and rebuilding designed craft, starlight, stores and what others may see. */
import { describe, expect, it } from 'vitest';
import { projectState } from '../src/net/view';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { validateCommand } from '../src/sim/commands';
import { lightAt, meanW, stepLife } from '../src/sim/craft';
import { mountOf } from '../src/sim/designCore';
import { bodyPositions, timeAt } from '../src/sim/orbit';
import { climbFit, kitOf, spaceStats, spaceTemplates } from '../src/sim/spaceDesign';
import { SPACE_PARTS, SPACE_WORK } from '../src/sim/spaceParts';
import { KG_PER_TONNE, powerMode, type Spaceflight } from '../src/sim/spaceflight';
import { watchBooks } from '../src/sim/stores';
import type { MaterialMap } from '../src/sim/types';
import { designIssues, designs, PARTS, spaceDesigns } from '../src/sim/vehicles';
import { spaceYard } from './spaceYard';

/** What the space yard took from and gave to the stores, read off the books. */
function tally() {
  const sum: MaterialMap = {};
  watchBooks((_c, why, m, t) => { if (why === 'probe') sum[m] = (sum[m] ?? 0) + t; });
  return { get: () => sum, stop: () => watchBooks(null) };
}

describe('UZA1-02 modules', () => {
  it('belong to spacecraft alone, and every slot has both families', () => {
    for (const p of SPACE_PARTS) {
      expect(p.classes).toEqual(['space']);
      expect(PARTS).toContain(p);
      if (!['hull', 'life'].includes(p.slot) && !p.sp!.exhaustKms) expect(mountOf(p.id), p.id).not.toBeNull();
      if (p.extra) expect(SPACE_WORK[p.id], p.id).toBeDefined();
    }
    for (const slot of ['hull', 'drive', 'power', 'tank', 'sensor', 'protect', 'life'] as const) for (const style of ['mechanical', 'biological'] as const) expect(SPACE_PARTS.some((p) => p.slot === slot && p.style === style), `${slot} ${style}`).toBe(true);
  });

  it('give figures in kg, N and km/s that follow from the parts', () => {
    const y = spaceYard();
    const t = Object.fromEntries(spaceTemplates(y.s.state, y.st, y.body, 'mechanical').map((x) => [x.id, x]));
    const probe = spaceStats({ parts: t.sp_probe!.parts, style: 'mechanical', ...(t.sp_probe!.pieces ? { pieces: t.sp_probe!.pieces } : {}) });
    expect(probe.dryKg).toBe(900 + 700 + 170 + 1600 + 60 + 260);
    expect(probe.dvKms).toBeCloseTo(5 * Math.log((probe.dryKg + 100_000) / probe.dryKg), 9);
    // A second tank carries more propellant and more weight; a load costs reach.
    const cargo = spaceStats({ parts: t.sp_cargo!.parts, style: 'mechanical', ...(t.sp_cargo!.pieces ? { pieces: t.sp_cargo!.pieces } : {}) });
    expect(cargo.tankKg).toBe(200_000);
    expect(cargo.dvLoadedKms).toBeLessThan(cargo.dvKms);
    // A lighter, stronger class is a lighter craft; a poorer quality a heavier one.
    const alloy = spaceStats({ parts: t.sp_probe!.parts, style: 'mechanical', ...(t.sp_probe!.pieces ? { pieces: t.sp_probe!.pieces } : {}), mats: { hull: 'highAlloy' } });
    expect(alloy.dryKg).toBeLessThan(probe.dryKg);
    expect(alloy.ratedKg).toBeGreaterThan(probe.ratedKg);
    expect(spaceStats({ parts: t.sp_probe!.parts, style: 'mechanical', ...(t.sp_probe!.pieces ? { pieces: t.sp_probe!.pieces } : {}) }, [1200, 900, 1000, 1200]).dryKg).toBeGreaterThan(probe.dryKg);
  });

  it('machines and grown craft differ on real figures, and neither wins them all', () => {
    const y = spaceYard();
    const of = (style: 'mechanical' | 'biological') => (['sp_probe', 'sp_cargo', 'sp_lander'] as const).map((id) => spaceTemplates(y.s.state, y.st, y.body, style).find((t) => t.id === id)!).map((t) => spaceStats({ parts: t.parts, style, ...(t.pieces ? { pieces: t.pieces } : {}) }));
    const [m, b] = [of('mechanical'), of('biological')];
    for (let i = 0; i < 3; i++) {
      expect(m[i]!.dvKms).toBeGreaterThan(b[i]!.dvKms);
      expect(b[i]!.maxG).toBeGreaterThan(m[i]!.maxG);
      expect(b[i]!.liftN).toBeGreaterThan(m[i]!.liftN);
      expect((b[i]!.cost.steel ?? 0) + (b[i]!.cost.components ?? 0)).toBeLessThan((m[i]!.cost.steel ?? 0) + (m[i]!.cost.components ?? 0));
    }
    expect(m[0]!.living).toBe(false);
    expect(b[0]!.living).toBe(true);
  });

  it('say what is wrong: an empty tank, no controller, people without a sealed hull, a frame that is too weak', () => {
    const y = spaceYard();
    const issues = (parts: Record<string, string>) => designIssues(y.s.state, y.st, 'space', 'mechanical', parts);
    const whole = { hull: 's_frame', drive: 's_engine', power: 's_cells', tank: 's_tank_l', sensor: 's_eye' };
    expect(issues(whole)).toEqual([]);
    const { sensor: _s, ...blind } = whole;
    expect(issues(blind).join()).toMatch(/kumanda/);
    expect(issues({ ...whole, tank: 's_bay' }).join()).toMatch(/itici deposu yok/);
    expect(issues({ ...whole, life: 's_cabin' }).join()).toMatch(/basınçlı gövde/);
    expect(issues({ ...whole, hull: 's_tough' }).join()).toMatch(/kalkış ağırlığı/);
    expect(issues({ ...whole, drive: 'm_wheels' }).join()).toMatch(/uymaz|uzay/i);
    expect(designIssues(y.s.state, y.st, 'land', 'mechanical', { ...whole }).length).toBeGreaterThan(0);
  });

  it('a stronger world needs more: the same craft leaves a moon that it could not leave a giant rock from', () => {
    const y = spaceYard();
    const s = spaceStats({ parts: { hull: 's_frame', drive: 's_engine', power: 's_cells', tank: 's_tank_l', sensor: 's_eye' }, style: 'mechanical' });
    expect(climbFit(s, y.body)).toMatchObject({ ok: true });
    expect(climbFit(s, { ...y.body, radiusKm: 14_000 }).ok).toBe(false);
    const kick = spaceStats({ parts: { hull: 's_frame', drive: 's_kick', power: 's_cells', tank: 's_tank', sensor: 's_eye' }, style: 'mechanical' });
    expect(climbFit(kick, y.body).why).toMatch(/yerden kalkamaz/);
  });
});

describe('UZA1-02 building', () => {
  it.each(['mechanical', 'biological'] as const)('a %s craft is designed, built, filled, loaded and flown by ordinary orders', (style) => {
    const y = spaceYard({ style });
    const { bp, r } = y.design('sp_cargo', 'Kervan');
    expect(r.ok).toBe(true);
    expect(designs(y.st.vehicles)).toEqual([]);
    expect(spaceDesigns(y.st.vehicles).map((b) => b.name)).toEqual(['Kervan']);
    // It is no local vehicle: the assembly line of those refuses it.
    expect(validateCommand(y.s.state, { issuer: y.st.id, cmd: { type: 'vehicle', op: 'produce', bodyId: y.body.id, bp } })).toMatchObject({ ok: false });
    expect(y.send({ ...y.base, op: 'build', sector: y.at.index, bp }).ok).toBe(true);
    expect(y.until(() => !!y.col.yard?.ready.length)).toBe(true);
    const c = () => y.col.yard!.ready[0]!;
    expect(c()).toMatchObject({ fuelKg: 0, craft: { name: 'Kervan', rev: 1 } });
    const cap = c().kit!.tankKg / KG_PER_TONNE;
    expect(y.send({ ...y.base, op: 'load', craft: c().id, fuelT: cap + 1, cargo: {} }).ok).toBe(false);
    const paid = tally();
    expect(y.send({ ...y.base, op: 'load', craft: c().id, fuelT: cap, cargo: { steel: 4 } }).ok).toBe(true);
    expect(y.until(() => c().craft!.cargo.steel === 4 && c().fuelKg === cap * KG_PER_TONNE, 48)).toBe(true);
    // Exactly what is aboard left the stores.
    expect(paid.get()).toEqual({ steel: -4, [style === 'mechanical' ? 'fuel' : 'biomass']: -cap });
    paid.stop();
    const save = loadSave(createSave(y.s.state, []));
    expect(save.state).toEqual(y.s.state);
    expect(y.send({ ...y.base, op: 'launch', craft: c().id }).ok).toBe(true);
    expect(y.until(() => y.flying().length === 1, 48)).toBe(true);
    const u = y.flying()[0]!;
    expect(u.craft).toMatchObject({ name: 'Kervan', cargo: { steel: 4 }, home: y.body.id });
    expect(y.until(() => u.spaceflight!.ascentS === undefined, 3)).toBe(true);
    expect(u.spaceflight!.impact).toBeUndefined();
    expect(u.altitudeKm).toBeGreaterThan(y.body.atmosphereKm + 20);
    expect(validateState(y.s.state)).toEqual([]);
  });

  it('a rebuild pays only what changed, and cancelling it gives the old craft back', () => {
    const y = spaceYard();
    const { bp, t } = y.design('sp_probe', 'Gözcü');
    y.send({ ...y.base, op: 'build', sector: y.at.index, bp });
    expect(y.until(() => !!y.col.yard?.ready.length)).toBe(true);
    y.send({ type: 'vehicle', op: 'design', bp, name: 'Gözcü', cls: 'space', role: 'scout', parts: { ...t.parts, sensor: 's_scope' }, pieces: structuredClone(t.pieces!) });
    y.s.tick();
    const craft = y.col.yard!.ready[0]!;
    // The craft that stands there is still what it was built as.
    expect(craft.craft).toMatchObject({ rev: 1, look: { parts: { sensor: 's_eye' } } });
    expect(y.send({ ...y.base, op: 'refit', craft: craft.id, bp }).ok).toBe(true);
    y.s.tick();
    expect(y.col.yard!.orders[0]).toMatchObject({ cost: { components: 2, ceramic: 1 } });
    expect(validateState(y.s.state)).toEqual([]);
    y.send({ ...y.base, op: 'cancel', order: craft.id });
    y.s.tick();
    expect(y.col.yard!.ready[0]).toMatchObject({ id: craft.id, craft: { rev: 1 } });
    y.send({ ...y.base, op: 'refit', craft: craft.id, bp });
    expect(y.until(() => y.col.yard?.ready[0]?.craft?.rev === 2)).toBe(true);
    expect(y.col.yard!.ready[0]!.kit!.houseW).toBeGreaterThan(craft.kit!.houseW);
  });

  it('a scrapped craft gives back what was in its tank and part of itself, never more than was paid', () => {
    const y = spaceYard();
    const paid = tally();
    const { bp } = y.design('sp_probe', 'Deneme');
    y.send({ ...y.base, op: 'build', sector: y.at.index, bp });
    y.until(() => !!y.col.yard?.ready.length);
    const id = y.col.yard!.ready[0]!.id;
    y.send({ ...y.base, op: 'load', craft: id, fuelT: 50, cargo: {} });
    y.until(() => y.col.yard!.ready[0]!.fuelKg === 50_000, 24);
    y.send({ ...y.base, op: 'scrap', craft: id });
    y.s.tick();
    expect(y.col.yard).toBeUndefined();
    const net = paid.get();
    paid.stop();
    expect(net.fuel).toBe(0);
    expect(net.components!).toBeLessThan(0);
    expect(net.steel!).toBeLessThan(0);
  });
});

describe('UZA1-02 electricity and stores in flight', () => {
  it('cells give less further out, nothing in the shadow, and the night side is in the average', () => {
    const y = spaceYard();
    const kit = kitOf({ parts: { hull: 's_frame', drive: 's_engine', power: 's_solar', tank: 's_tank_l', sensor: 's_eye' }, style: 'mechanical' });
    const t = timeAt(1000);
    const at = bodyPositions(y.s.state.bodies, t).get(y.body.id)!;
    const d = Math.hypot(at.x, at.y);
    const r = y.body.radiusKm + 400;
    const sunny = { x: (-at.x / d) * r, y: (-at.y / d) * r };
    expect(lightAt(y.s.state.bodies, y.body, sunny, t)).toBeGreaterThan(0.1);
    expect(lightAt(y.s.state.bodies, y.body, { x: -sunny.x, y: -sunny.y }, t)).toBe(0);
    const near = meanW(kit, y.s.state.bodies, y.body, r, t);
    expect(near).toBeGreaterThan(0);
    expect(near).toBeLessThan(600 * lightAt(y.s.state.bodies, y.body, sunny, t));
    const far = y.s.state.bodies.find((b) => b.kind === 'planet' && b.orbit!.radiusKm > y.body.orbit!.radiusKm)!;
    expect(meanW(kit, y.s.state.bodies, far, far.radiusKm + 400, t)).toBeLessThan(near);
  });

  it('a winged craft works on past the day a battery alone ends', () => {
    const y = spaceYard();
    const { bp } = y.design('sp_probe', 'Uzun');
    y.send({ ...y.base, op: 'build', sector: y.at.index, bp });
    y.until(() => !!y.col.yard?.ready.length);
    y.send({ ...y.base, op: 'launch', craft: y.col.yard!.ready[0]!.id });
    expect(y.until(() => y.flying().length === 1 && y.flying()[0]!.spaceflight!.ascentS === undefined, 72)).toBe(true);
    const u = y.flying()[0]!;
    let least = Infinity;
    for (let h = 0; h < 24 * 3; h++) {
      y.s.run(60);
      least = Math.min(least, u.spaceflight!.powerWh!);
    }
    expect(powerMode(u.spaceflight!)).toBe('normal');
    expect(least).toBeGreaterThan(u.spaceflight!.kit!.capWh * 0.8);
  });

  it('people and grown craft live on their stores, machines do not; danger comes in steps', () => {
    const kit = { ...kitOf({ parts: { hull: 's_sealed', drive: 's_engine', power: 's_solar', tank: 's_tank_l', sensor: 's_eye', life: 's_cabin' }, style: 'mechanical' }) };
    expect(kit).toMatchObject({ crew: 2, lifeDays: 40 });
    let s: Spaceflight = { position: { x: 7000, y: 0 }, velocity: { x: 0, y: 7 }, fuelKg: 0, dryKg: 5000, powerWh: kit.capWh, kit, life: { days: 1, health: 1000 } };
    for (let i = 0; i < 1440; i++) s = stepLife(s);
    expect(s.life!.days).toBeLessThan(1e-6);
    expect(s.life!.health).toBeGreaterThan(990);
    for (let i = 0; i < 3 * 1440; i++) s = stepLife(s);
    expect(s.life!.health).toBeGreaterThan(450);
    expect(s.life!.health).toBeLessThan(550);
    for (let i = 0; i < 4 * 1440; i++) s = stepLife(s);
    expect(s.life!.health).toBe(0);
    const machine = kitOf({ parts: { hull: 's_frame', drive: 's_engine', power: 's_cells', tank: 's_tank_l', sensor: 's_eye' }, style: 'mechanical' });
    expect(machine.crew).toBe(0);
    expect(machine.living).toBeUndefined();
  });

  it('a crewed launch takes its people and stores from the colony', () => {
    const y = spaceYard();
    const { bp, r } = y.design('sp_lander', 'Konuk');
    expect(r.ok).toBe(true);
    y.send({ ...y.base, op: 'build', sector: y.at.index, bp });
    expect(y.until(() => !!y.col.yard?.ready.length)).toBe(true);
    y.send({ ...y.base, op: 'launch', craft: y.col.yard!.ready[0]!.id });
    expect(y.until(() => y.flying().length === 1, 72)).toBe(true);
    const u = y.flying()[0]!;
    expect(u.crew).toBe(2);
    expect(u.spaceflight!.life).toMatchObject({ health: 1000 });
    expect(u.spaceflight!.life!.days).toBeGreaterThan(39);
  });
});

describe('UZA1-02 what others may know', () => {
  it('a foreign craft is a shape: no name, hold, revision, tank or stores', () => {
    const y = spaceYard();
    const { bp } = y.design('sp_cargo', 'GizliAd');
    y.send({ ...y.base, op: 'build', sector: y.at.index, bp });
    y.until(() => !!y.col.yard?.ready.length);
    y.send({ ...y.base, op: 'load', craft: y.col.yard!.ready[0]!.id, fuelT: 200, cargo: { steel: 3 } });
    y.send({ ...y.base, op: 'launch', craft: y.col.yard!.ready[0]!.id });
    y.until(() => y.flying().length === 1, 72);
    const u = y.flying()[0]!;
    const rival = structuredClone(y.s.state);
    rival.states.push({ ...structuredClone(rival.states[0]!), id: 999, name: 'Rakip', vehicles: undefined as never });
    // A rival's own scout stands right below it.
    rival.units.push({ id: rival.nextId++, owner: 999, kind: 'scout', bodyId: u.bodyId, layer: 'surface', angle: 0, altitudeKm: 0, speed: 0, orbitPeriodS: 0, targetAngle: null, status: 'idle', stallReason: null, explore: false, surveyEnd: -1 });
    const text = JSON.stringify(projectState(rival, 999));
    for (const secret of ['GizliAd', 'spaceflight', '"cargo"', 'lifeDays', 'tankKg']) expect(text, secret).not.toContain(secret);
    expect(JSON.stringify(projectState(rival, y.st.id))).toContain('GizliAd');
  });
});
