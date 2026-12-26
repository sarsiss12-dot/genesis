import { TAU } from '../sim/dmath';
import { flightEnvironment, flightOrbit } from '../sim/spaceflight';
import type { Body, Unit } from '../sim/types';
import type { Camera } from './camera';
import { probeAnchor, type VisualBody } from './scale';

/** Draw the selected, owned probe's current bound orbit in the same scale as its marker. */
export function drawProbeOrbit(ctx: CanvasRenderingContext2D, camera: Camera, body: Body, vis: VisualBody, unit: Unit): void {
  const flight = unit.spaceflight;
  if (!flight || flight.impact || flight.ascentS !== undefined || vis.r * camera.zoom < 12) return;
  const env = flightEnvironment(body);
  const o = flightOrbit(flight, env.gm);
  if (!o?.apoapsisKm || o.periapsisKm <= env.atmosphereTopKm || o.eccentricity >= 1) return;
  const semiLatus = o.periapsisKm * (1 + o.eccentricity);
  ctx.save();
  ctx.strokeStyle = 'rgba(115, 214, 235, 0.75)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 72; i++) {
    const phase = i / 72;
    const radius = semiLatus / (1 + o.eccentricity * Math.cos(TAU * phase));
    const point = camera.worldToScreen(probeAnchor(body, vis, o.apsis + phase, radius - body.radiusKm, camera.zoom));
    if (i === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}
