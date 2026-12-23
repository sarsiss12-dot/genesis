/** KOMPLEKS-3 K3-1: units look the way they really move, and keep that side while they stand. */
import { describe, expect, it } from 'vitest';
import { BiotaArt } from '../src/app/biota';
import { Camera } from '../src/app/camera';
import { render } from '../src/app/render';
import { layoutSystem, renderTime } from '../src/app/scale';
import { projectState } from '../src/net/view';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { findBody } from '../src/sim/orbit';
import { turnDiff, wrapTurns } from '../src/sim/dmath';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { Session } from '../src/sim/session';
import { updateUnits } from '../src/sim/units';
import { spawnVehicle, template } from '../src/sim/vehicles';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import type { Blueprint, Body, GameState, Unit, VehicleClass } from '../src/sim/types';

const world = (species: SpeciesDesign = structuredClone(DEFAULT_SPECIES)) => Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'k3-face', species, demoAssets: false, homeworld: 'fitted', startPopulation: 50000 });
const homeOf = (g: GameState) => findBody(g, g.homeBodyId)!;
const flat = (b: Body, liquid: boolean) => {
  // Isolation: one medium all round, so every region of the ring can be driven through.
  for (const s of b.sectors) s.elevationM = b.seaLevelM + (liquid ? -500 : 500);
};
const bp = (cls: VehicleClass): Blueprint => ({ id: 1, rev: 1, name: 't', cls, role: 'scout', style: 'mechanical', parts: template(cls, 'scout', 'mechanical'), seed: 1, catalog: 1, schema: 2, tick: 0 });
/** One tick toward `d` turns from here; returns the signed way really gone. */
const step = (g: GameState, u: Unit, d: number) => {
  u.targetAngle = wrapTurns(u.angle + d);
  u.status = 'moving';
  const a = u.angle;
  updateUnits(g, []);
  return turnDiff(u.angle, a);
};
const west = (u: Unit) => u.west === true;

describe('K3-1 facing', () => {
  it.each([['scout', false], ['scout', true], ['land', false], ['sea', true], ['sub', true], ['air', false]] as const)('%s (liquid %s): the side is the sign of the movement in every region, at the seam and after retargeting', (kind, liquid) => {
    const d = structuredClone(DEFAULT_SPECIES);
    if (liquid) Object.assign(d, { habitat: 'amphibious', anatomy: { ...d.anatomy, fins: 2 } });
    const g = world(d).state;
    const b = homeOf(g);
    flat(b, liquid);
    const me = g.states[0]!;
    let u = g.units.find((x) => x.kind === 'scout' && x.owner === me.id)!;
    if (kind !== 'scout') {
      u = spawnVehicle(g, me.id, b, bp(kind), 0);
      u.vehicle!.fuel = 1e9;
    }
    g.units = [u];
    for (const at of [0.0001, 0.13, 0.37, 0.5, 0.77, 0.9999]) {
      u.angle = at;
      for (const way of [0.2, -0.2, 0.05, -0.05, -0.2]) {
        const moved = step(g, u, way);
        expect(Math.abs(moved)).toBeGreaterThan(0);
        expect(west(u)).toBe(moved < 0);
        // Standing still, waiting and a new order without movement keep the side.
        u.status = 'idle';
        u.targetAngle = null;
        updateUnits(g, []);
        expect(west(u)).toBe(way < 0);
      }
    }
    if (kind === 'scout') expect(validateState(g)).toEqual([]);
  });

  it('a blocked unit keeps its side; the side survives save and load and reaches other players without the target', () => {
    const s = world();
    const g = s.state;
    const b = homeOf(g);
    flat(b, false);
    const me = g.states[0]!;
    const u = g.units.find((x) => x.kind === 'scout' && x.owner === me.id)!;
    step(g, u, -0.1);
    expect(u.west).toBe(true);
    const back = loadSave(createSave(g, [])).state;
    expect(back.units.find((x) => x.id === u.id)!.west).toBe(true);
    // A vehicle of the player seen by a neighbour: no target, but the way it faces.
    const v = spawnVehicle(g, me.id, b, bp('land'), 3);
    v.vehicle!.fuel = 1e6;
    step(g, v, -0.1);
    const other = g.states[1]!;
    const near = structuredClone(v);
    near.id = g.nextId++;
    const spot = b.sectors.findIndex((q) => q.owner === other.id);
    if (spot >= 0) near.angle = (spot + 0.5) / b.sectors.length;
    else {
      b.sectors[3]!.owner = other.id;
      near.angle = 3.5 / b.sectors.length;
    }
    g.units.push(near);
    if (other.known) other.known[String(b.id)] = b.sectors.map((q) => q.index);
    const seen = projectState(g, other.id).units.find((x) => x.id === near.id)!;
    expect([seen.targetAngle, seen.west]).toEqual([null, true]);
    flat(b, true);
    for (let k = 0; k < 400 && u.status !== 'stalled'; k++) step(g, u, -0.3);
    expect(u.status).toBe('stalled');
    expect(u.west).toBe(true);
  });

  it('the map mirrors a west-bound unit and leaves an east-bound one as drawn', () => {
    const g = world().state;
    const b = homeOf(g);
    flat(b, false);
    const u = g.units.find((x) => x.kind === 'scout' && x.owner === g.states[0]!.id)!;
    g.units = [u];
    const art = new BiotaArt(() => ({ width: 1, height: 1, getContext: () => ctx }) as unknown as HTMLCanvasElement);
    let flips = 0;
    let mirror: string[] = [];
    const ctx = new Proxy({} as Record<string, unknown>, {
      get(t, k) {
        if (k in t) return t[k as string];
        if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => ({ addColorStop() {} });
        if (k === 'measureText') return () => ({ width: 10 });
        if (k === 'scale') return (x: number) => void (x < 0 && (flips++, mirror.push('m')));
        return () => undefined;
      },
      set: (t, k, v) => ((t[k as string] = v), true),
    }) as unknown as CanvasRenderingContext2D;
    const draw = () => {
      const cam = new Camera();
      cam.resize(800, 400);
      const layout = layoutSystem(g, renderTime(g, 0));
      const vis = layout.get(b.id)!;
      const a = (u.angle + vis.rotation) * Math.PI * 2;
      cam.focus({ x: vis.x + Math.cos(a) * vis.r, y: vis.y + Math.sin(a) * vis.r }, 1500 / vis.r);
      flips = 0;
      mirror = [];
      // The colony's own strollers and the fauna mirror by the clock: at the same moment they are the same in both frames.
      render(ctx, g, cam, { alpha: 0, now: 0, selectedUnit: null, selectedSector: null, flashes: [], biota: art, viewer: u.owner, symbols: false });
      return flips;
    };
    const east = draw();
    u.west = true;
    expect(draw()).toBe(east + 1);
  });
});
