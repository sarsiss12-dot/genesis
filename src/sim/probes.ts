/** One early probe assembly bench and launch per colony. Uses the ordinary local stores and grid. */
import { atan2Turns } from './dmath';
import { isOcean, sectorCenter } from './coords';
import { POWER_KW, powerAt, type GridResult } from './economy';
import { findBody, timeAt } from './orbit';
import { preflight, probeAtSite, probeEnvironment, PROBE_BATTERY_WH, PROBE_FUEL_T } from './probeFlight';
import { hasTech } from './researchState';
import { askAt, book, lies, pairs, useAt } from './stores';
import type { Spaceflight } from './spaceflight';
import type { Body, Colony, GameState, Id, MaterialMap, PoliticalState, Sector } from './types';

export const PROBE_COST: MaterialMap = Object.freeze({ steel: 5, components: 1, fuel: PROBE_FUEL_T });
export const PROBE_WORK = 1200;
export interface ProbeOrder {
  sector: number;
  work: number;
  launch?: true;
  wait?: string;
}

export type ProbeCommand = { type: 'probe'; bodyId: Id; sector: number; op: 'assemble' | 'cancel' | 'launch' };

function padIssue(st: PoliticalState, body: Body, sec: Sector): string | null {
  if (!hasTech(st, 'C_LAUNCH')) return 'Fırlatma araştırması gerekli';
  if (body.surfaceKind !== 'rocky' || sec.owner !== st.id) return 'size ait bir kara veya sıvı kaidesi gerekli';
  if (sec.damage > 250) return 'fırlatma tesisi hasarlı, onarım gerekli';
  if (!sec.buildings.launchpad) return 'fırlatma rampası gerekli';
  if (!sec.buildings.workshop) return 'rampa ile aynı sektörde çalışan atölye gerekli';
  return null;
}

function localIssue(col: Colony, sec: Sector): string | null {
  const missing = pairs(PROBE_COST).filter(([material, amount]) => lies(col, sec.index, material) < amount);
  return missing.length ? 'yerel depodan sonda malzemesi ve itici bekleniyor' : null;
}

function launchElevation(body: Body, sec: Sector): number {
  return Math.max(0, (isOcean(body, sec) ? body.seaLevelM : sec.elevationM) + 5);
}

function launchState(state: GameState, body: Body, sec: Sector): Spaceflight {
  return probeAtSite(body, sectorCenter(sec.index, body.sectors.length), launchElevation(body, sec), timeAt(state.tick));
}

export function probeIssue(state: GameState, issuer: Id, cmd: ProbeCommand): string | null {
  const st = state.states.find((x) => x.id === issuer);
  const body = findBody(state, cmd.bodyId);
  const sec = body?.sectors[cmd.sector];
  const col = st?.life?.colonies.find((x) => x.bodyId === cmd.bodyId);
  if (!st || !body || !sec || !col || sec.owner !== issuer) return 'size ait sonda tesisi yok';
  const order = col.probeOrder;
  if (cmd.op === 'cancel') return order?.sector === sec.index && order.work < PROBE_WORK ? null : 'bu sektörde iptal edilebilir montaj yok';
  const blocked = padIssue(st, body, sec);
  if (blocked) return blocked;
  if (cmd.op === 'assemble') return order ? 'kolonide bir sonda zaten hazırlanıyor' : null;
  if (order?.sector !== sec.index || order.work !== PROBE_WORK) return 'atölyedeki sonda henüz tamamlanmadı';
  if (order.launch) return 'kalkış emri zaten verildi';
  const result = preflight(launchState(state, body, sec), probeEnvironment(body));
  return result.ok ? null : result.reason;
}

export function applyProbe(state: GameState, issuer: Id, cmd: ProbeCommand): void {
  const col = state.states.find((x) => x.id === issuer)!.life!.colonies.find((x) => x.bodyId === cmd.bodyId)!;
  if (cmd.op === 'assemble') col.probeOrder = { sector: cmd.sector, work: 0 };
  else if (cmd.op === 'cancel') delete col.probeOrder;
  else col.probeOrder!.launch = true;
}

export function probeHour(state: GameState, st: PoliticalState, body: Body, col: Colony, staffing: number, grid: GridResult): void {
  const order = col.probeOrder;
  if (!order) return;
  const sec = body.sectors[order.sector]!;
  const blocked = padIssue(st, body, sec);
  if (blocked) {
    order.wait = blocked;
    return;
  }
  // The pad has a dedicated industry crew and its own metered power use. A local workshop prepares the parts.
  const power = Math.min(powerAt(grid, sec.index, 'workshop'), powerAt(grid, sec.index, 'launchpad'));
  if (staffing < 50 || power < 100) {
    order.wait = staffing < 50 ? 'rampa işçi bekliyor' : 'rampa ve atölye enerji bekliyor';
    return;
  }
  if (order.work < PROBE_WORK) {
    const missing = localIssue(col, sec);
    if (missing) {
      for (const [material, amount] of pairs(PROBE_COST)) askAt(st, body, col, sec.index, material, Math.max(0, amount - lies(col, sec.index, material)));
      order.wait = missing;
      return;
    }
    order.work = Math.min(PROBE_WORK, order.work + Math.max(1, Math.floor((200 * staffing * power * (1000 - sec.damage)) / 1e9)));
    if (order.work === PROBE_WORK) {
      for (const [material, amount] of pairs(PROBE_COST)) useAt(col, sec.index, material, amount);
      // The prepared hull and its packaged propellant become one physical probe. Both were debited from stores.
      book(col, 'probe', PROBE_COST, -1);
    }
    delete order.wait;
    return;
  }
  if (!order.launch) return;
  const padPowerWh = Math.floor((POWER_KW.launchpad * staffing * powerAt(grid, sec.index, 'launchpad')) / 1000);
  if (padPowerWh < PROBE_BATTERY_WH) {
    order.wait = 'sonda bataryası için yeterli şebeke enerjisi bekleniyor';
    return;
  }
  const craft = launchState(state, body, sec);
  const result = preflight(craft, probeEnvironment(body));
  if (!result.ok) {
    order.wait = result.reason;
    delete order.launch;
    return;
  }
  state.units.push({
    id: state.nextId++, owner: st.id, kind: 'satellite', bodyId: body.id, layer: 'orbit', speed: 0,
    orbitPeriodS: 0, targetAngle: null, status: 'moving', stallReason: null, explore: false, surveyEnd: -1,
    angle: atan2Turns(craft.position.y, craft.position.x), altitudeKm: launchElevation(body, sec) / 1000, spaceflight: craft,
  });
  delete col.probeOrder;
}
