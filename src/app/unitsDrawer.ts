/**
 * F6.3-05 right "Üniteler" drawer (V1): one shared right panel with the selection card (the
 * drawer replaces the card while open, never two panels). Bodies with own units as an
 * accordion (the home body open by default), groups per kind (normal scout teams, land, air,
 * sea/sub vehicles, ground units, real vehicle groups with member counts), filters
 * (Tümü/Boşta/Görevde/İkmal) and the selected unit's detail with its valid orders: Hareket et
 * and Keşfet go through the map targeting mode, Geri dön and Odaklan act at once. Rebuilt
 * hourly through the in-place morph (scroll, open sections and selection survive 10x).
 * Own orbital probes can be selected for their individual maneuver card.
 */
import { sectorOf } from '../sim/coords';
import { autoExplore, autoExploreCommand, unitEtaH } from '../sim/assign';
import { exploreTip } from '../sim/advice';
import { effectiveSpeed, paceText } from '../sim/pace';
import { groupStatus, rangeNow, statsOf } from '../sim/vehicles';
import { morphInto } from './morph';
import { UNIT_LABEL } from './pins';
import { TASK_LABEL } from './vehiclePanel';
import { cargoText } from './designText';
import { goTo } from './materialLink';
import { craftName, probeStatus } from './orbitPanel';
import type { Envelope } from '../sim/commands';
import type { GameState, Id, Unit } from '../sim/types';

export type UnitsFilter = 'all' | 'idle' | 'task' | 'supply';
export interface UnitsUi {
  open: boolean;
  filter: UnitsFilter;
  /** Bodies whose section is open (absent entry: the home body is open). */
  bodies: Record<string, boolean>;
  sel: Id | null;
  /** F6.3-CLOSE-04: the drawer's scroll position while it is closed (restored on reopen). */
  scroll?: number;
}
export interface UnitsHost {
  readonly state: GameState;
  readonly player: Id;
  submit(env: Envelope): void;
  focusUnit(id: Id): void;
  startTargeting(unitIds: Id[], task: 'move' | 'explore'): void;
  readonly targeting: { unitIds: Id[]; task: 'move' | 'explore' } | null;
}
export const newUnitsUi = (): UnitsUi => ({ open: false, filter: 'all', bodies: {}, sel: null });

type Group = 'team' | 'land' | 'air' | 'water' | 'ground' | 'probe';
const GROUP_LABEL: Record<Group, string> = { team: 'Keşif ekipleri', land: 'Kara araçları', air: 'Hava araçları', water: 'Sucul araçlar', ground: 'Yer birimleri', probe: 'Yörünge sondaları' };
const FILTERS: readonly [UnitsFilter, string][] = [
  ['all', 'Tümü'],
  ['idle', 'Boşta'],
  ['task', 'Görevde'],
  ['supply', 'İkmal, yük'],
];

export function unitGroup(u: Unit): Group | null {
  if (u.spaceflight) return 'probe';
  if (u.kind === 'scout') return 'team';
  if (u.kind === 'ground') return 'ground';
  if (u.kind === 'vehicle' && u.vehicle && 'look' in u.vehicle) return u.vehicle.look.cls === 'air' ? 'air' : u.vehicle.look.cls === 'land' ? 'land' : 'water';
  return null;
}
/** Status bucket of a unit for the filters (real state only). */
export function unitBucket(u: Unit): Exclude<UnitsFilter, 'all'> {
  if (u.kind === 'vehicle' && u.vehicle && 'task' in u.vehicle) {
    const k = u.vehicle.task.kind;
    if (k === 'refuel' || k === 'return' || k === 'supply' || k === 'haul' || u.vehicle.rescue) return 'supply';
    return k === 'idle' && u.surveyEnd < 0 ? 'idle' : 'task';
  }
  return u.status === 'moving' || u.surveyEnd >= 0 || u.explore || u.surveyAt !== undefined ? 'task' : 'idle';
}
/** K2-0: the real remaining time of the current leg. */
const etaText = (state: GameState, u: Unit): string => {
  const h = unitEtaH(state, u);
  return h === null ? '' : ` · ~${h} sa`;
};
function statusText(state: GameState, u: Unit): string {
  const body = state.bodies.find((b) => b.id === u.bodyId);
  if (u.spaceflight && body) return probeStatus(u, body);
  const n = body?.sectors.length ?? 1;
  const here = `s${sectorOf(u.angle, n)}`;
  if (u.surveyEnd >= 0) return `${here} · ${u.surveyDeep ? 'derin tarama' : 'analiz'} (~${Math.max(0, Math.ceil((u.surveyEnd - state.tick) / 60))} sa)`;
  if (u.kind === 'vehicle' && u.vehicle && 'task' in u.vehicle) {
    const t = u.vehicle.task;
    return `${here} · ${TASK_LABEL[t.kind] ?? t.kind}${t.kind === 'move' ? ` → s${t.sector}` : ''}${u.surveyAt !== undefined ? ` (analiz s${u.surveyAt})` : ''}${etaText(state, u)}`;
  }
  if (u.status === 'moving' && u.targetAngle !== null) return `${here} → s${sectorOf(u.targetAngle, n)}${u.surveyAt !== undefined ? ' (analiz)' : u.explore ? ' (keşif)' : ''}${etaText(state, u)}`;
  if (u.status === 'stalled') return `${here} · durdu${u.stallReason ? `: ${u.stallReason}` : ''}`;
  return `${here} · ${u.explore ? 'keşif' : 'boşta'}`;
}

export function unitsSig(state: GameState, player: Id, ui: UnitsUi, targeting: UnitsHost['targeting']): string {
  const own = state.units.filter((u) => u.owner === player && (u.kind !== 'satellite' || !!u.spaceflight));
  return `${Math.floor(state.tick / 60)}|${ui.filter}|${JSON.stringify(ui.bodies)}|${ui.sel}|${targeting ? targeting.task + targeting.unitIds.join(',') : ''}|${own.length}`;
}

export function renderUnitsDrawer(box: HTMLElement, host: UnitsHost, ui: UnitsUi, rerender: () => void, close: () => void): void {
  morphInto(box, (root) => compose(root, host, ui, rerender, close));
}

function compose(root: HTMLElement, host: UnitsHost, ui: UnitsUi, rerender: () => void, close: () => void): void {
  const s = host.state;
  const mk = <K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement, text?: string, cls?: string) => {
    const e = document.createElement(tag);
    if (text !== undefined) e.textContent = text;
    if (cls) e.className = cls;
    parent.appendChild(e);
    return e;
  };
  const btn = (label: string, aria: string, fn: () => void, parent: HTMLElement, active = false) => {
    const b = mk('button', parent, label);
    b.setAttribute('aria-label', aria);
    b.title = aria;
    b.onclick = fn;
    if (active) b.classList.add('active');
    return b;
  };
  const head = mk('div', root, undefined, 'card-head');
  mk('strong', head, 'Üniteler');
  btn('', 'Üniteler panelini kapat', close, head).classList.add('close');
  const fr = mk('div', root, undefined, 'lp-row ud-filters');
  fr.dataset.role = 'ud-filters';
  for (const [f, label] of FILTERS) {
    const b = btn(label, `Filtre: ${label}`, () => ((ui.filter = f), rerender()), fr, ui.filter === f);
    b.dataset.filter = f;
    b.setAttribute('aria-pressed', String(ui.filter === f));
  }
  const list = mk('div', root, undefined, 'ud-list');
  list.dataset.role = 'ud-list';
  list.dataset.key = 'ud-list';
  const own = s.units.filter((u) => u.owner === host.player && (u.kind !== 'satellite' || !!u.spaceflight));
  const bodies = [...new Set(own.map((u) => u.bodyId))].sort((a, b) => Number(b === s.homeBodyId) - Number(a === s.homeBodyId) || a - b);
  if (!bodies.length) mk('p', list, 'Biriminiz yok. Bir sektör kartından "Keşif ekibi hazırla" veya Araçlar modülünden üretim.', 'hint');
  const me = s.states.find((x) => x.id === host.player);
  for (const bid of bodies) {
    const body = s.bodies.find((b) => b.id === bid);
    const mine = own.filter((u) => u.bodyId === bid);
    const shown = mine.filter((u) => ui.filter === 'all' || unitBucket(u) === ui.filter);
    const open = ui.bodies[String(bid)] ?? bid === s.homeBodyId;
    const sec = mk('div', list, undefined, 'ud-body');
    sec.dataset.key = `b:${bid}`;
    sec.dataset.body = String(bid);
    const h = btn(`${open ? '▾' : '▸'} ${body?.name ?? `#${bid}`} (${shown.length}/${mine.length})`, `${body?.name ?? bid} birimleri ${open ? 'kapat' : 'aç'}`, () => ((ui.bodies[String(bid)] = !open), rerender()), sec);
    h.dataset.role = 'ud-body-head';
    h.setAttribute('aria-expanded', String(open));
    if (!open) continue;
    // K2-1: one tap sends the idle unit that gets to new ground first; it maps, samples and refuels by itself.
    const ax = autoExplore(s, host.player, bid);
    const go = btn(ax.pick ? `Otomatik keşif · ${ax.pick.kind === 'vehicle' ? 'araç' : 'ekip'} #${ax.pick.unitId} → s${ax.pick.target} ~${ax.pick.travelH} sa` : `Otomatik keşif: ${ax.busy ? `${ax.busy} birim görevde` : 'birim yok'}`, ax.pick ? 'En yakın bilinmeyen alana otomatik keşif ve yüzey analizi' : `Başlatılamaz: ${ax.reason}`, () => ax.pick && host.submit({ issuer: host.player, cmd: autoExploreCommand(ax.pick) }), sec);
    go.dataset.role = 'ud-auto';
    go.disabled = !ax.pick;
    if (!ax.pick && ax.reason) mk('small', sec, ax.reason, 'hint').dataset.role = 'ud-auto-why';
    // KOMPLEKS-3.1: the surface in reach is read: what opens the next ground (the player decides).
    const tip = ax.spent && me && body ? exploreTip(s, me, body) : null;
    if (tip) {
      mk('small', sec, `Öneri: ${tip.text}`, 'hint').dataset.role = 'ud-tip';
      const cmd = tip.cmd;
      if (cmd) btn(tip.label!, `${tip.label}: ${tip.text}`, () => (host.submit({ issuer: host.player, cmd }), rerender()), sec).dataset.role = 'ud-tip-go';
    }
    for (const g of Object.keys(GROUP_LABEL) as Group[]) {
      const us = shown.filter((u) => unitGroup(u) === g).sort((a, b) => a.id - b.id);
      if (!us.length) continue;
      const grp = mk('div', sec, undefined, 'ud-group');
      grp.dataset.key = `g:${bid}:${g}`;
      mk('small', grp, `${GROUP_LABEL[g]} · ${us.length}`, 'ud-group-head');
      if (us.length >= 2 && g !== 'probe') groupActions(grp, g, us);
      // Real vehicle groups of this class (members + shortest range), no invented fleets.
      if (g !== 'team' && g !== 'ground')
        for (const vg of me?.vehicles?.groups ?? []) {
          const mem = vg.members.filter((id) => us.some((u) => u.id === id));
          if (!mem.length) continue;
          const gs = groupStatus(s, vg.members);
          mk('small', grp, `Filo "${vg.name}": ${gs.count} üye · en kısa menzil ${gs.minRangeKm} km${gs.lowFuel ? ` · ${gs.lowFuel} düşük yakıt` : ''}`, 'hint').dataset.role = 'ud-fleet';
        }
      for (const u of us) {
        const row = mk('div', grp, undefined, 'ud-row');
        row.dataset.key = `u:${u.id}`;
        row.dataset.unit = String(u.id);
        const name = u.spaceflight ? craftName(u) : u.kind === 'vehicle' && u.vehicle && 'look' in u.vehicle ? `Araç #${u.id}` : u.kind === 'scout' && u.crew ? `Ekip #${u.id} (${u.crew})` : `${UNIT_LABEL[u.kind]} #${u.id}`;
        const pick = btn(`${name} · ${statusText(s, u)}`, `${name} ayrıntısı`, () => ((ui.sel = ui.sel === u.id ? null : u.id), rerender()), row, ui.sel === u.id);
        pick.dataset.role = 'ud-unit';
        pick.dataset.bucket = unitBucket(u);
        if (ui.sel === u.id) detail(row, u);
      }
    }
  }
  /**
   * F6.3-CLOSE-04: commands for every listed unit of a group, only through the existing authorised
   * commands (map targeting validates each member; a refused member is named in the toast), and the
   * group's most limiting range (its shortest-range member) or why it cannot move.
   */
  function groupActions(grp: HTMLElement, g: Group, us: Unit[]): void {
    const ids = us.map((u) => u.id);
    const vehicles = us.filter((u) => u.kind === 'vehicle' && u.vehicle && 'fuel' in u.vehicle);
    if (vehicles.length) {
      let worst: Unit | null = null;
      let km = Infinity;
      for (const u of vehicles) {
        const r = rangeNow(u);
        if (r < km) {
          km = r;
          worst = u;
        }
      }
      const why = km <= 0 && worst ? (worst.vehicle!.warn ?? 'yakıt yok: önce ikmal') : null;
      mk('small', grp, why ? `Grup hareket edemez: #${worst!.id} ${why}` : `Grup menzili: ${km} km (en kısa: #${worst!.id})`, why ? 'warn' : 'hint').dataset.role = 'ud-group-range';
    }
    const acts = mk('div', grp, undefined, 'lp-row ud-group-acts');
    acts.dataset.role = 'ud-group-acts';
    const tgt = host.targeting;
    const aimAll = (task: 'move' | 'explore', label: string) => {
      const on = !!tgt && tgt.task === task && ids.every((id) => tgt.unitIds.includes(id));
      const b = btn(on ? `${label}: hedef seçin…` : `Hepsi: ${label}`, `${GROUP_LABEL[g]} (${ids.length}): ${label} — haritada hedef karoyu seçin`, () => host.startTargeting(ids, task), acts, on);
      b.dataset.role = `ud-group-${task}`;
    };
    aimAll('move', 'Hareket et');
    aimAll('explore', 'Keşfet');
    if (vehicles.length) {
      const vIds = vehicles.map((u) => u.id);
      btn('Hepsi: İkmal', `${GROUP_LABEL[g]}: en yakın limana ikmale gönder`, () => host.submit({ issuer: host.player, cmd: { type: 'vehicle', op: 'order', unitIds: vIds, task: 'refuel' } }), acts).dataset.role = 'ud-group-refuel';
      btn('Hepsi: İptal', `${GROUP_LABEL[g]}: görevleri iptal et (yerinde dur)`, () => host.submit({ issuer: host.player, cmd: { type: 'vehicle', op: 'order', unitIds: vIds, task: 'stop' } }), acts).dataset.role = 'ud-group-stop';
    }
  }
  function detail(row: HTMLElement, u: Unit): void {
    const d = mk('div', row, undefined, 'ud-detail');
    d.dataset.role = 'ud-detail';
    if (u.spaceflight) {
      btn('Uzay ekranı', 'Uzay araçlarının tasarım, üretim ve kalkış ekranını aç', () => { close(); goTo({ to: 'space' }); }, d).dataset.role = 'ud-space';
      btn('Sondayı seç', 'Sonda kartını ve yörüngesini aç', () => { close(); host.focusUnit(u.id); }, d).dataset.role = 'ud-probe';
      return;
    }
    if (u.kind === 'vehicle' && u.vehicle && 'fuel' in u.vehicle) {
      const home0 = s.bodies.find((b) => b.id === u.bodyId);
      const st = statsOf(u.vehicle.look);
      mk('small', d, `Yakıt ${u.vehicle.fuel}/${st.fuelCap} · güç ${u.vehicle.power} kWh · hız ${home0 ? paceText(home0, effectiveSpeed(u)) : `${st.speedKmh} km/sa`} · durum ‰${u.vehicle.condition}`);
      if (u.layer === 'atmosphere') mk('small', d, `Uçuşta: yerden ${u.altitudeKm.toLocaleString('tr-TR')} km yukarıda`, 'hint').dataset.role = 'ud-altitude';
      if (u.vehicle.cargo) mk('small', d, cargoText(u.vehicle), 'hint').dataset.role = 'ud-cargo';
      if (u.vehicle.warn) mk('small', d, `⚠ ${u.vehicle.warn}`, 'warn');
      if (u.vehicle.why && u.vehicle.task.kind === 'idle') mk('small', d, `Bekliyor: ${u.vehicle.why}`, 'hint');
    } else {
      mk('small', d, `${u.crew ? `${u.crew} kişi · ` : ''}${u.autoSurvey ? 'keşif + analiz' : u.explore ? 'otomatik keşif' : 'emir bekliyor'}${u.stallReason ? ` · ${u.stallReason}` : ''}`);
    }
    const acts = mk('div', d, undefined, 'lp-row');
    const tgt = host.targeting;
    const aim = (task: 'move' | 'explore', label: string, aria: string) => {
      const on = !!tgt && tgt.task === task && tgt.unitIds.includes(u.id);
      const b = btn(on ? `${label}: hedef seçin…` : label, aria, () => host.startTargeting([u.id], task), acts, on);
      b.dataset.role = `ud-${task}`;
    };
    aim('move', 'Hareket et', 'Hareket et: haritada hedef karoyu seçin');
    if (u.kind === 'scout' || u.kind === 'vehicle') aim('explore', 'Keşfet', 'Keşfet: haritada keşfedilecek karoyu seçin');
    const home = s.bodies.find((b) => b.id === u.bodyId);
    const ret = btn('Geri dön', 'Üsse / limana geri dön', () => {
      if (u.kind === 'vehicle') host.submit({ issuer: host.player, cmd: { type: 'vehicle', op: 'order', unitIds: [u.id], task: 'return' } });
      else if (home) {
        const base = home.sectors.filter((q) => q.owner === host.player).sort((a, b) => b.population - a.population)[0];
        if (base) host.submit({ issuer: host.player, cmd: { type: 'moveUnit', unitId: u.id, targetAngle: (base.index + 0.5) / home.sectors.length } });
      }
    }, acts);
    ret.dataset.role = 'ud-return';
    // F6.3-CLOSE-04: refuel at the nearest reachable dock (the same vehicle order as the group button).
    if (u.kind === 'vehicle') btn('İkmal', 'En yakın limana ikmale gönder', () => host.submit({ issuer: host.player, cmd: { type: 'vehicle', op: 'order', unitIds: [u.id], task: 'refuel' } }), acts).dataset.role = 'ud-refuel';
    btn('Odaklan', 'Kamerayı birime götür', () => host.focusUnit(u.id), acts).dataset.role = 'ud-focus';
  }
}
