import type { Envelope } from '../sim/commands';
import { probeIssue, PROBE_COST, PROBE_WORK, type ProbeCommand } from '../sim/probes';
import { isOcean } from '../sim/coords';
import type { Body, GameState, Id, Sector } from '../sim/types';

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
