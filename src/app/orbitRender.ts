/** UZAY-ARAÇ-1: the way of a selected own craft on the map: its orbit now, the flight ahead, its burns and where it arrives. */
import { TAU } from '../sim/dmath';
import type { Well } from '../sim/gravity';
import type { FlightNode, Goal, Trace } from '../sim/mission';
import { forecast } from '../sim/missionOrders';
import { rotationAt, timeAt, type Vec2 } from '../sim/orbit';
import { flightEnvironment, flightOrbit } from '../sim/spaceflight';
import type { Body, GameState, Id, Unit } from '../sim/types';
import type { Camera } from './camera';
import { probeAnchor, type VisualBody } from './scale';
import { localPlace, NEAR_RADII, wellFor, wellPlace } from './spaceView';

const PLANNED = 'rgba(255, 196, 92, 0.95)';
const FLOWN = 'rgba(115, 214, 235, 0.75)';

/** A way that is only looked at in the flight card, not ordered. */
export interface Preview {
  unitId: Id;
  trace: Trace[];
  nodes: FlightNode[];
  goal?: Goal;
  /** Moment of the slider (game s): the craft is shown there too. */
  at?: number;
}
let preview: Preview | null = null;
export const showPreview = (p: Preview | null): void => void (preview = p);
export const previewOf = (id: Id): Preview | null => (preview?.unitId === id ? preview : null);

/** The way ahead is worked out once per change of plan, frame or burn, not per frame of the screen. */
const AHEAD = new WeakMap<Unit, { key: string; trace: Trace[]; made: number }>();
function ahead(state: GameState, u: Unit, now: number): Trace[] {
  const s = u.spaceflight!;
  const m = s.mission;
  // While an engine burns the way changes with every minute: looked at again twice a second at most.
  const busy = !!s.burn || !!s.land;
  const key = `${u.bodyId}:${m?.nodes.map((n) => `${n.id}@${n.t}:${n.along}:${n.out}`).join() ?? ''}:${m?.goal?.body}:${busy ? state.tick : ''}:${s.fuelKg}`;
  const had = AHEAD.get(u);
  if (had && (had.key === key || (busy && now - had.made < 500))) return had.trace;
  const st = state.states.find((q) => q.id === u.owner);
  const f = forecast(state, st, u, m ?? null, m ? 0 : 200 * 86_400);
  const trace = f?.trace ?? [];
  AHEAD.set(u, { key, trace, made: now });
  return trace;
}

const nearOf = (b: Body, t: number, zoom: number) => (angle: number, km: number): number => {
  // Round a place of its own: only the distance from the middle counts.
  const v: VisualBody = { id: b.id, x: 0, y: 0, r: RADIUS.get(b.id)!, rotation: rotationAt(b, t) };
  const p = probeAnchor(b, v, angle, km, zoom);
  return Math.hypot(p.x, p.y);
};
const RADIUS = new Map<Id, number>();

function drawRoute(ctx: CanvasRenderingContext2D, cam: Camera, state: GameState, layout: Map<Id, VisualBody>, trace: Trace[], nodes: readonly FlightNode[], goal: Goal | undefined, color: string, at?: number): void {
  const now = timeAt(state.tick);
  const wells = new Map<Id, Well>();
  for (const p of trace) if (!wells.has(p.well)) {
    const w = wellFor(state.bodies, p.well);
    if (!w) return;
    wells.set(p.well, w);
  }
  if (!wells.size) return;
  for (const w of wells.values()) RADIUS.set(w.id, layout.get(w.id)!.r);
  // Drawn seen from the body all legs turn round; the others stand where they will be when the craft gets there.
  const lines = [...wells.values()].map((w) => {
    const l: Well[] = [];
    for (let c: Well | null = w; c; c = c.up) l.unshift(c);
    return l;
  });
  let root = lines[0]![0]!;
  for (let i = 0; lines.every((l) => l[i] && l[i] === lines[0]![i]); i++) root = lines[0]![i]!;
  const base = root.up ? layout.get(root.id)! : { x: 0, y: 0 };
  const place = (p: Trace): Vec2 => {
    const w = wells.get(p.well)!;
    const o = wellPlace(w, root, p.t);
    const l = localPlace(w, p, p.t, nearOf(w.body, p.t, cam.zoom));
    return cam.worldToScreen({ x: base.x + o.x + l.x, y: base.y + o.y + l.y });
  };
  ctx.save();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = color;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  let pen = false;
  let last: Trace | null = null;
  const marks: { t: number; p: Vec2 }[] = [];
  const pts: { t: number; p: Vec2 }[] = [];
  for (const p of trace) {
    if (p.t < now) continue;
    const q = place(p);
    pts.push({ t: p.t, p: q });
    // After many turns the pen is lifted: the next point has nothing to do with the last.
    if (!pen || (last && last.well === p.well && p.t - last.t > 86_400 * 3 && wells.get(p.well)!.up)) ctx.moveTo(q.x, q.y);
    else ctx.lineTo(q.x, q.y);
    pen = true;
    last = p;
  }
  ctx.stroke();
  ctx.setLineDash([]);
  const near = (t: number) => pts.reduce<{ t: number; p: Vec2 } | null>((a, x) => (!a || Math.abs(x.t - t) < Math.abs(a.t - t) ? x : a), null);
  for (const n of nodes) {
    const q = near(n.t);
    if (q) marks.push(q);
  }
  ctx.font = 'bold 10px system-ui';
  marks.forEach((m, i) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(m.p.x, m.p.y, 4, 0, TAU);
    ctx.fill();
    ctx.fillText(String(i + 1), m.p.x + 6, m.p.y - 5);
  });
  // The bodies on the way, where they will be then.
  const seen = new Set<Id>();
  for (const p of [...trace].reverse()) {
    const w = wells.get(p.well)!;
    if (w === root || seen.has(w.id) || p.t < now) continue;
    seen.add(w.id);
    const o = wellPlace(w, root, p.t);
    const q = cam.worldToScreen({ x: base.x + o.x, y: base.y + o.y });
    ctx.strokeStyle = 'rgba(230, 230, 230, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(q.x, q.y, Math.max(3, RADIUS.get(w.id)! * cam.zoom), 0, TAU);
    ctx.stroke();
  }
  const end = pts.at(-1);
  if (end && goal) {
    const { x, y } = end.p;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (goal.op === 'land') {
      ctx.moveTo(x - 6, y - 9);
      ctx.lineTo(x, y);
      ctx.lineTo(x + 6, y - 9);
    } else ctx.arc(x, y, 6, 0, TAU);
    ctx.stroke();
  }
  if (at !== undefined && at >= now) {
    const q = near(at);
    if (q) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(q.p.x, q.p.y, 3.5, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** The selected, owned craft: its present orbit, the way ahead and the way that is being looked at. */
export function drawFlight(ctx: CanvasRenderingContext2D, camera: Camera, state: GameState, layout: Map<Id, VisualBody>, body: Body, vis: VisualBody, unit: Unit, now: number): void {
  const flight = unit.spaceflight;
  if (!flight || flight.impact || flight.ascentS !== undefined) return;
  const look = previewOf(unit.id);
  if (look) drawRoute(ctx, camera, state, layout, look.trace, look.nodes, look.goal, PLANNED, look.at);
  if (flight.landed) return;
  const env = flightEnvironment(body);
  const o = body.kind === 'star' ? null : flightOrbit(flight, env.gm);
  const well = wellFor(state.bodies, body.id);
  const bound = o?.apoapsisKm != null && o.eccentricity < 1 && o.apoapsisKm < (well?.soiKm ?? Infinity);
  if (flight.mission || flight.land || !bound || !o) {
    drawRoute(ctx, camera, state, layout, ahead(state, unit, now), flight.mission?.nodes ?? [], flight.mission?.goal, FLOWN);
    return;
  }
  if (o.periapsisKm <= env.atmosphereTopKm || vis.r * camera.zoom < 12) return;
  drawEllipse(ctx, camera, state, body, vis, o, well);
}

function drawEllipse(ctx: CanvasRenderingContext2D, camera: Camera, state: GameState, body: Body, vis: VisualBody, o: NonNullable<ReturnType<typeof flightOrbit>>, well: Well | undefined): void {
  const semiLatus = o.periapsisKm * (1 + o.eccentricity);
  RADIUS.set(body.id, vis.r);
  const t = timeAt(state.tick);
  const near = nearOf(body, t, camera.zoom);
  ctx.save();
  ctx.strokeStyle = FLOWN;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 72; i++) {
    const phase = i / 72;
    const radius = semiLatus / (1 + o.eccentricity * Math.cos(TAU * phase));
    const a = TAU * (o.apsis + phase);
    let at: Vec2;
    if (well && radius > NEAR_RADII * body.radiusKm) {
      const p = localPlace(well, { x: radius * Math.cos(a), y: radius * Math.sin(a) }, t, near);
      at = { x: vis.x + p.x, y: vis.y + p.y };
    } else at = probeAnchor(body, vis, o.apsis + phase, radius - body.radiusKm, camera.zoom);
    const point = camera.worldToScreen(at);
    if (i === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

/** A craft too far out for its picture: a point with its nose the way it flies. */
export function drawCraftDot(ctx: CanvasRenderingContext2D, camera: Camera, at: Vec2, unit: Unit, color: string, selected: boolean): void {
  const p = camera.worldToScreen(at);
  const v = unit.spaceflight!.velocity;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.atan2(v.y, v.x) + camera.rot);
  ctx.fillStyle = color;
  ctx.strokeStyle = selected ? '#ffffff' : 'rgba(0,0,0,0.6)';
  ctx.lineWidth = selected ? 2 : 1;
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-5, 4);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-5, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
