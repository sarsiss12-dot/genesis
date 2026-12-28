import type { Envelope } from '../sim/commands';
import { isOcean, sectorOf } from '../sim/coords';
import { isSmall } from '../sim/approach';
import { TICK_SECONDS } from '../sim/constants';
import { atan2Turns, wrapTurns } from '../sim/dmath';
import { meanW, STORES_LOW_DAYS } from '../sim/craft';
import { findBody, rotationAt, timeAt } from '../sim/orbit';
import { coastPreview, engineOf } from '../sim/orbitManeuver';
import { MAX_NODE_DELAY_TICKS, orbitDecision, orbitShape, type OrbitCommand } from '../sim/orbitOrders';
import { craftEnvironment } from '../sim/probeFlight';
import { hasTech } from '../sim/researchState';
import { availableDeltaV, flightEnvironment, flightOrbit, flightStatus, powerReport, type FlightResult } from '../sim/spaceflight';
import type { Body, GameState, Id, Sector, Unit } from '../sim/types';
import { renderMission } from './missionPanel';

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

/** The space line of an own tile: what its workshop or pad is doing for spacecraft, and the way to the whole screen. */
export function renderSpaceTile(root: HTMLElement, state: GameState, owner: Id, body: Body, sector: Sector, open: (sector: number) => void): void {
  const st = state.states.find((s) => s.id === owner);
  const yard = st?.life?.colonies.find((c) => c.bodyId === body.id)?.yard;
  const orders = yard?.orders.filter((o) => o.sector === sector.index) ?? [];
  const ready = yard?.ready.filter((c) => c.sector === sector.index) ?? [];
  if (!st || !(sector.buildings.launchpad || orders.length || ready.length || (sector.buildings.workshop && hasTech(st, 'C_LAUNCH')))) return;
  const pad = root.appendChild(document.createElement('section'));
  pad.dataset.role = 'probe-pad';
  const o = orders[0];
  line(pad, `${sector.buildings.launchpad ? (isOcean(body, sector) ? 'Yüzer fırlatma rampası' : 'Fırlatma rampası') : 'Uzay aracı montajı'}${o ? ` · montaj %${Math.floor((100 * o.work) / o.need)}` : ''}${ready.length ? ` · ${ready.length} hazır araç` : ''}`);
  const wait = o?.wait ?? ready.find((c) => c.wait)?.wait;
  if (wait) line(pad, wait, 'hint');
  button(pad, 'tile-space', ready.length ? 'Uzay: fırlat ›' : 'Uzay: araç üret ›', () => open(sector.index));
}

const STATUS = { impact: 'Çarpıştı', burn: 'İtki açık', entry: 'Atmosferde', orbit: 'Kararlı yörünge', escape: 'Kaçış', coast: 'Süzülüyor' } as const;
const fmt = (x: number, digits = 0) => x.toLocaleString('tr-TR', { maximumFractionDigits: digits });

export function probeStatus(unit: Unit, body: Body): string {
  const craft = unit.spaceflight!;
  if (craft.landed) return isSmall(body) ? 'Tutundu' : craft.landed.liquid ? 'Yüzüyor' : 'İndi';
  if (craft.land) return isSmall(body) ? 'Yaklaşıyor' : 'İniş';
  return craft.ascentS !== undefined ? 'Kalkış' : body.kind === 'star' && !craft.burn ? 'Gezegenler arası' : STATUS[flightStatus(craft, flightEnvironment(body))];
}

/** What a flying craft is called. */
export const craftName = (u: Pick<Unit, 'id'> & { craft?: Unit['craft'] | { look: unknown } }): string => (u.craft && 'name' in u.craft ? `${u.craft.name} #${u.id}` : `Sonda #${u.id}`);

/** Whether it still obeys and sees: apart from where it flies. */
export function workLine(unit: Unit): string {
  const craft = unit.spaceflight!;
  if (craft.impact) return 'kayıp';
  const r = powerReport(craft, 0);
  return !r || r.mode === 'normal' ? 'çalışıyor' : r.mode === 'safe' ? 'güç tasarrufunda: algılayıcı kapalı, emir alır' : craft.landed ? 'enerjisi bitti: emir almaz' : 'enerjisi bitti: yörüngede kalır, emir almaz';
}
/** Electricity it makes on average on its orbit (W). */
const madeNow = (state: GameState, unit: Unit): number => {
  const { x, y } = unit.spaceflight!.position;
  return meanW(unit.spaceflight!.kit, state.bodies, findBody(state, unit.bodyId)!, Math.hypot(x, y), timeAt(state.tick));
};
/** Who is aboard and for how long. */
export function lifeLine(unit: Unit): string {
  const { kit, life } = unit.spaceflight!;
  if (!kit || !life) return '';
  const who = kit.crew ? `${kit.crew} mürettebat` : 'canlı araç';
  return life.health === 0 ? `Yaşam desteği: ${who} hayatta değil` : `Yaşam desteği: ${who} · ${span(life.days)} kumanya${life.health < 1000 ? ` · sağlık %${fmt(life.health / 10)}` : ''}`;
}
const span = (days: number): string => (days < 2 ? `~${fmt(days * 24)} saat` : `~${fmt(days)} gün`);
/** What is left in the battery, what is made and used, and how long that lasts. */
export function energyLine(unit: Unit, state?: GameState): string {
  const craft = unit.spaceflight!;
  const r = powerReport(craft, state ? madeNow(state, unit) : 0);
  if (!r) return 'Enerji: sınırsız (eski kayıt)';
  if (craft.impact) return '';
  return `Enerji ${fmt(r.wh / 1000, 1)}/${fmt(r.capWh / 1000, 1)} kWh (%${fmt((100 * r.wh) / r.capWh)}) · üretim ${fmt(r.inW, 1)} W · tüketim ${fmt(r.outW, 1)} W · ${r.days === null ? (r.inW < (craft.kit?.houseW ?? r.outW) ? 'güç tasarrufuyla süresiz' : 'süresiz') : r.mode === 'flat' ? 'bitti' : `${span(r.days)} yeter`}`;
}
const OUTCOME = { done: 'tamamlandı', missed: 'hedefe ulaşmadı', cancelled: 'iptal edildi', power: 'enerji bitti', lost: 'araç kayboldu' } as const;
export function resultText(r: FlightResult, state?: GameState): string {
  if (r.op === 'land' || r.op === 'transfer') {
    const to = r.body === undefined ? undefined : state && findBody(state, r.body);
    return `Son görev ${OUTCOME[r.outcome]}: ${to?.name ?? 'hedef'} ${r.op === 'land' ? 'inişi' : 'yörüngesi'} · ${fmt(r.usedKg)} kg, Δv ${fmt(1000 * r.dvKms)} m/s`;
  }
  const ends = r.periKm !== null && r.apoKm !== null ? ` · gerçekleşen ${fmt(r.periKm)} × ${fmt(r.apoKm)} km` : '';
  return `Son manevra ${OUTCOME[r.outcome]}: hedef ${fmt(r.targetKm)} km${ends} · ${fmt(r.usedKg)} kg, Δv ${fmt(1000 * r.dvKms)} m/s`;
}

export function probeTelemetry(unit: Unit, body: Body): string {
  const craft = unit.spaceflight!;
  const o = flightOrbit(craft, flightEnvironment(body).gm);
  const apsides = o?.apoapsisKm != null && !craft.impact && !craft.landed && !craft.land && body.kind !== 'star'
    ? ` · En yakın ${fmt(o.periapsisKm - body.radiusKm)} / en uzak ${fmt(o.apoapsisKm - body.radiusKm)} km`
    : '';
  return `${probeStatus(unit, body)} · ${workLine(unit)} · ${body.kind === 'star' ? `yıldızdan ${fmt(Math.hypot(craft.position.x, craft.position.y) / 1e6, 1)} milyon km` : craft.landed ? `${body.name} s${craft.landed.sector}` : `${fmt(unit.altitudeKm)} km`} · ${fmt(craft.fuelKg)} kg yakıt${craft.powerWh === undefined ? '' : ` · ${fmt(craft.powerWh)} Wh`}${apsides}`;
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

export function renderOrbitCard(root: HTMLElement, state: GameState, owner: Id, body: Body, unit: Unit, submit: (env: Envelope) => void, showWay?: (bodies: Id[]) => void): void {
  const craft = unit.spaceflight!;
  const box = root.appendChild(document.createElement('section'));
  box.className = 'orbit-card';
  line(box, probeTelemetry(unit, body)).dataset.role = 'probe-telemetry';
  line(box, energyLine(unit, state), 'hint').dataset.role = 'probe-energy';
  const alive = lifeLine(unit);
  if (alive) line(box, alive, craft.life!.days < STORES_LOW_DAYS || craft.life!.health < 1000 ? 'warn' : 'hint').dataset.role = 'craft-life';
  const mode = powerReport(craft, madeNow(state, unit));
  if (mode && !craft.impact && mode.days !== null && (mode.mode !== 'normal' || mode.days < 15)) line(box, mode.mode === 'flat' ? '⚠ Enerji bitti: araç uçmaya devam eder, komuta ve algılayıcı kapalı.' : `⚠ Enerji azalıyor: ${span(mode.days)} sonra komuta kapanır.`, 'warn').dataset.role = 'probe-warn';
  if (craft.result) line(box, resultText(craft.result, state), 'hint').dataset.role = 'probe-result';
  if (craft.impact || craft.ascentS !== undefined) return;
  if (!hasTech(state.states.find((s) => s.id === owner)!, 'C_ORBIT')) {
    line(box, 'Manevra için Yörünge prensibi araştırılmalı.', 'hint');
    return;
  }
  const mission = () => renderMission(box, { state, owner, unit, submit, name: craftName, ...(showWay ? { showWay } : {}) });
  if (craft.landed || craft.mission || body.kind === 'star') return mission();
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
    const env = craftEnvironment(body, unit.spaceflight!);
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
    const margin = (flightOrbit(p.arrived, craftEnvironment(body, unit.spaceflight!).gm)?.periapsisKm ?? body.radiusKm) - body.radiusKm - body.atmosphereKm;
    const available = availableDeltaV(unit.spaceflight!.dryKg, unit.spaceflight!.fuelKg, engineOf(unit.spaceflight!).exhaustKms);
    status.textContent = `Δv ${fmt(1000 * p.requiredKms)} / ${fmt(1000 * available)} m/s · kalan ${fmt(1000 * p.remainingKms)} m/s · ${fmt(p.usedKg)} kg · bekleme ${fmt(p.waitS / 60, 1)} dk · varış +${fmt(p.totalS / 60, 1)} dk · atmosfer payı ${fmt(margin)} km`;
    pending = { cmd, kg: p.usedKg };
    apply.hidden = false;
  };
  apply.onclick = () => {
    if (!pending) return;
    const prior = pending;
    // The clock may have run on: worked out anew from where the craft is now. Only a clearly dearer plan is asked again.
    const agreed = prior.kg + Math.max(5, prior.kg * 0.05);
    const cmd = { ...prior.cmd, atTick: state.tick };
    if (cmd.atTick !== prior.cmd.atTick) {
      preview(cmd);
      if (!pending) return;
      if ((pending as { kg: number }).kg > agreed) {
        status.textContent = `Süre geçti, plan pahalandı; yeniden onaylayın. ${status.textContent}`;
        return;
      }
    }
    submit({ issuer: owner, cmd: { ...cmd, maxKg: agreed } });
    forget();
  };
  const base = () => ({ type: 'orbit' as const, unitId: unit.id, atTick: state.tick });
  button(box, 'orbit-auto-preview', 'İrtifayı hesapla', () => preview({ ...base(), op: 'altitude', altitudeKm: altitude.valueAsNumber }));
  button(advanced, 'orbit-node-preview', 'Düğümü hesapla', () => preview({ ...base(), op: 'node', alongKms: along.valueAsNumber / 1000, radialKms: radial.valueAsNumber / 1000, delayTicks: later.valueAsNumber }));
  mission();
}
