import type { Envelope } from '../sim/commands';
import { probeIssue, PROBE_COST, PROBE_WORK, type ProbeCommand } from '../sim/probes';
import { isOcean, sectorOf } from '../sim/coords';
import { TICK_SECONDS } from '../sim/constants';
import { atan2Turns, wrapTurns } from '../sim/dmath';
import { rotationAt, timeAt } from '../sim/orbit';
import { coastPreview } from '../sim/orbitManeuver';
import { MAX_NODE_DELAY_TICKS, orbitDecision, orbitShape, type OrbitCommand } from '../sim/orbitOrders';
import { probeEnvironment, PROBE_EXHAUST_KMS } from '../sim/probeFlight';
import { hasTech } from '../sim/researchState';
import { availableDeltaV, flightEnvironment, flightOrbit, flightStatus } from '../sim/spaceflight';
import type { Body, GameState, Id, Sector, Unit } from '../sim/types';

function line(root: HTMLElement, text: string, className?: string): HTMLElement {
  const p = root.appendChild(document.createElement('p'));
  p.textContent = text;
  if (className) p.className = className;
  return p;
}

function button(root: HTMLElement, role: string, label: string, action: () => void, why?: string | null): void {
  const b = root.appendChild(document.createElement('button'));
  b.type = 'button';
  b.dataset.role = role;
  b.textContent = label;
  b.onclick = action;
  if (why) {
    b.disabled = true;
    b.title = why;
  }
}

export function renderProbePad(root: HTMLElement, state: GameState, owner: Id, body: Body, sector: Sector, submit: (env: Envelope) => void): void {
  const record = state.states.find((s) => s.id === owner)?.life?.colonies.find((c) => c.bodyId === body.id)?.probeOrder;
  if (!sector.buildings.launchpad && record?.sector !== sector.index) return;
  const pad = root.appendChild(document.createElement('section'));
  pad.dataset.role = 'probe-pad';
  line(pad, isOcean(body, sector) ? 'Yüzer sonda rampası' : 'Sonda rampası');
  const order = record?.sector === sector.index ? record : undefined;
  const op = (action: ProbeCommand['op']): ProbeCommand => ({ type: 'probe', op: action, bodyId: body.id, sector: sector.index });
  const submitOp = (action: ProbeCommand['op']) => submit({ issuer: owner, cmd: op(action) });
  if (!order) {
    line(pad, `${PROBE_COST.steel} t çelik · ${PROBE_COST.components} t bileşen · ${PROBE_COST.fuel} t yakıt`, 'hint');
    const why = probeIssue(state, owner, op('assemble'));
    button(pad, 'probe-assemble', 'Sondayı hazırla', () => submitOp('assemble'), why);
    if (why) line(pad, why, 'hint');
  } else if (order.work < PROBE_WORK) {
    line(pad, `Montaj %${Math.floor(100 * order.work / PROBE_WORK)}`);
    button(pad, 'probe-cancel', 'Montajı iptal et', () => submitOp('cancel'));
  } else {
    line(pad, order.launch ? 'Bir sonraki uygun şebeke saatinde kalkış' : 'Sonda hazır');
    if (!order.launch) {
      const why = probeIssue(state, owner, op('launch'));
      button(pad, 'probe-launch', 'Park yörüngesine fırlat', () => submitOp('launch'), why);
      if (why) line(pad, why, 'hint');
    }
  }
  if (order?.wait) line(pad, order.wait, 'hint');
}

const STATUS = { impact: 'Çarpıştı', burn: 'İtki açık', entry: 'Atmosferde', orbit: 'Kararlı yörünge', escape: 'Kaçış', coast: 'Süzülüyor' } as const;
const fmt = (x: number, digits = 0) => x.toLocaleString('tr-TR', { maximumFractionDigits: digits });

export function probeStatus(unit: Unit, body: Body): string {
  const craft = unit.spaceflight!;
  return craft.ascentS !== undefined ? 'Kalkış' : STATUS[flightStatus(craft, flightEnvironment(body))];
}

export function probeTelemetry(unit: Unit, body: Body): string {
  const craft = unit.spaceflight!;
  const o = flightOrbit(craft, flightEnvironment(body).gm);
  const apsides = o?.apoapsisKm != null && !craft.impact
    ? ` · En yakın ${fmt(o.periapsisKm - body.radiusKm)} / en uzak ${fmt(o.apoapsisKm - body.radiusKm)} km`
    : '';
  const power = craft.powerWh === undefined ? '' : ` · ${fmt(craft.powerWh)} Wh`;
  return `${probeStatus(unit, body)} · ${fmt(unit.altitudeKm)} km · ${fmt(craft.fuelKg)} kg yakıt${power}${apsides}`;
}

function numberField(root: HTMLElement, name: string, role: string, value: number, min: number, max: number, type = 'number'): HTMLInputElement {
  const label = root.appendChild(document.createElement('label'));
  label.textContent = name;
  const input = label.appendChild(document.createElement('input'));
  input.type = type;
  input.dataset.role = role;
  input.min = String(min);
  input.max = String(max);
  input.value = String(value);
  return input;
}

export function renderOrbitCard(root: HTMLElement, state: GameState, owner: Id, body: Body, unit: Unit, submit: (env: Envelope) => void): void {
  const craft = unit.spaceflight!;
  const box = root.appendChild(document.createElement('section'));
  box.className = 'orbit-card';
  line(box, probeTelemetry(unit, body)).dataset.role = 'probe-telemetry';
  if (craft.impact || craft.ascentS !== undefined) return;
  if (!hasTech(state.states.find((s) => s.id === owner)!, 'C_ORBIT')) {
    line(box, 'Manevra için Yörünge prensibi araştırılmalı.', 'hint');
    return;
  }
  if (craft.plan || craft.burn) {
    if (craft.plan) line(box, `Hedef ${fmt(craft.plan.targetAltitudeKm)} km · bekleme ${fmt(craft.plan.waitS / 60, 1)} dk`, 'hint');
    button(box, 'orbit-cancel', 'Manevrayı iptal et', () => submit({ issuer: owner, cmd: { type: 'orbit', op: 'cancel', unitId: unit.id, atTick: state.tick } }));
    return;
  }
  const status = line(box, '', 'hint');
  status.dataset.role = 'orbit-preview';
  status.setAttribute('aria-live', 'polite');
  const altitude = numberField(box, 'Hedef irtifa (km)', 'orbit-altitude', Math.min(2500, Math.round(unit.altitudeKm + 125)), Math.ceil(body.atmosphereKm + 21), 2500);
  const advanced = box.appendChild(document.createElement('details'));
  advanced.appendChild(document.createElement('summary')).textContent = 'Manevra düğümü';
  const along = numberField(advanced, 'Yörünge yönü (m/s)', 'orbit-along', 30, -1000, 1000);
  const radial = numberField(advanced, 'Dışa doğru (m/s)', 'orbit-radial', 0, -1000, 1000);
  const later = numberField(advanced, 'Gelecek (dakika)', 'orbit-wait', 0, 0, MAX_NODE_DELAY_TICKS, 'range');
  const future = line(advanced, '', 'hint');
  future.dataset.role = 'orbit-future';
  const showFuture = () => {
    const dt = later.valueAsNumber;
    const env = probeEnvironment(body);
    const prediction = coastPreview(unit.spaceflight!, env, dt * TICK_SECONDS);
    const a = rotationAt(body, timeAt(state.tick + dt));
    if (!prediction) {
      future.textContent = `+${dt} dk · güvenli konum hesaplanamadı`;
      return;
    }
    const h = Math.hypot(prediction.position.x, prediction.position.y) - body.radiusKm;
    const sectorTurn = wrapTurns(atan2Turns(prediction.position.y, prediction.position.x) - a);
    future.textContent = `+${dt} dk · ${fmt(h)} km · izdüşüm s${sectorOf(sectorTurn, body.sectors.length)}`;
  };
  later.oninput = showFuture;
  advanced.ontoggle = () => { if (advanced.open) showFuture(); };

  let pending: { cmd: OrbitCommand; kg: number } | null = null;
  const apply = box.appendChild(document.createElement('button'));
  apply.type = 'button';
  apply.textContent = 'Manevrayı uygula';
  apply.dataset.role = 'orbit-apply';
  apply.hidden = true;
  const forget = () => { pending = null; apply.hidden = true; status.textContent = ''; };
  for (const input of [altitude, along, radial, later]) input.addEventListener('input', forget);
  const preview = (cmd: OrbitCommand) => {
    const result = orbitShape(cmd) ? orbitDecision(state, owner, cmd) : { ok: false as const, reason: 'Geçerli bir irtifa veya hız girin.' };
    if (!result.ok || !result.preview) {
      forget();
      status.textContent = result.ok ? 'Bu plan uygulanamıyor.' : result.reason;
      return;
    }
    const p = result.preview;
    const margin = (flightOrbit(p.arrived, probeEnvironment(body).gm)?.periapsisKm ?? body.radiusKm) - body.radiusKm - body.atmosphereKm;
    const available = availableDeltaV(unit.spaceflight!.dryKg, unit.spaceflight!.fuelKg, PROBE_EXHAUST_KMS);
    status.textContent = `Δv ${fmt(1000 * p.requiredKms)} / ${fmt(1000 * available)} m/s · kalan ${fmt(1000 * p.remainingKms)} m/s · ${fmt(p.usedKg)} kg · bekleme ${fmt(p.waitS / 60, 1)} dk · varış +${fmt(p.totalS / 60, 1)} dk · atmosfer payı ${fmt(margin)} km`;
    pending = { cmd, kg: p.usedKg };
    apply.hidden = false;
  };
  apply.onclick = () => {
    if (!pending) return;
    const prior = pending;
    const cmd = { ...prior.cmd, atTick: state.tick };
    if (cmd.atTick !== prior.cmd.atTick) {
      preview(cmd);
      if (!pending || Math.abs(pending.kg - prior.kg) > Math.max(5, prior.kg * 0.05)) return;
    }
    submit({ issuer: owner, cmd });
    forget();
  };
  const base = () => ({ type: 'orbit' as const, unitId: unit.id, atTick: state.tick });
  button(box, 'orbit-auto-preview', 'İrtifayı hesapla', () => preview({ ...base(), op: 'altitude', altitudeKm: altitude.valueAsNumber }));
  button(advanced, 'orbit-node-preview', 'Düğümü hesapla', () => preview({ ...base(), op: 'node', alongKms: along.valueAsNumber / 1000, radialKms: radial.valueAsNumber / 1000, delayTicks: later.valueAsNumber }));
}
