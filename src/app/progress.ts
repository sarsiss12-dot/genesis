/**
 * F6.3-03 map progress bars (near zoom): a thin bar from simulation data only, three states:
 * travel (crew walking / unit on its way), work (construction o.done/o.work, deposit analysis
 * between its start and end tick), wait (paused, waiting for a crew/depot, refuelling, stalled).
 * A travel bar uses the remaining distance first seen for that target (render-side memo, never
 * written to the state), so it only grows while the unit moves and stays fixed when it stops.
 * There is no "planet explored 76 %" bar: endless exploration shows the current leg only.
 */
import { unitSurveyTicks } from '../sim/economy';
import { turnDiff } from '../sim/dmath';
import { unitEtaH } from '../sim/assign';
import { statsOf } from '../sim/vehicles';
import type { GameState, Unit, WorkOrder } from '../sim/types';

export type ProgressState = 'travel' | 'work' | 'wait';
export interface Progress {
  state: ProgressState;
  /** 0..1000 */
  permille: number;
  label: string;
}
/** Render-side memory of the first remaining distance/time per unit or order leg. */
export type ProgressMemo = Map<string, { key: string; first: number }>;

const clampP = (v: number) => Math.max(0, Math.min(1000, Math.round(v)));
function legShare(memo: ProgressMemo, id: string, key: string, rem: number): number {
  const m = memo.get(id);
  if (!m || m.key !== key || rem > m.first) {
    memo.set(id, { key, first: Math.max(rem, 1e-9) });
    return 0;
  }
  return clampP(1000 - (rem * 1000) / m.first);
}

export function orderProgress(o: WorkOrder, tick: number, memo: ProgressMemo): Progress {
  const done = clampP((o.done * 1000) / Math.max(1, o.work));
  if (o.arrive !== undefined && o.arrive > tick) {
    const p = legShare(memo, `o${o.id}`, `a${o.arrive}`, o.arrive - tick);
    return { state: 'travel', permille: p, label: `ekip yolda ~${Math.ceil((o.arrive - tick) / 60)} sa` };
  }
  if (o.paused) return { state: 'wait', permille: done, label: `duraklatıldı %${Math.floor(done / 10)}` };
  if (o.wait || !o.crew) return { state: 'wait', permille: done, label: o.wait === 'depot' ? `depo ekibi bekleniyor %${Math.floor(done / 10)}` : `sırada %${Math.floor(done / 10)}` };
  return { state: 'work', permille: done, label: `${o.kind === 'demolish' ? 'yıkım' : o.kind === 'excavate' ? 'kazı' : o.kind === 'claim' ? 'karakol' : o.kind === 'fit' ? 'donanım' : o.kind === 'role' ? 'dönüşüm' : 'inşa'} %${Math.floor(done / 10)}` };
}

export function unitProgress(state: GameState, u: Unit, memo: ProgressMemo): Progress | null {
  if (u.surveyEnd >= 0) {
    const st = state.states.find((x) => x.id === u.owner);
    const dur = st ? unitSurveyTicks(st, u) : 1;
    const p = clampP(((state.tick - (u.surveyEnd - dur)) * 1000) / Math.max(1, dur));
    return { state: 'work', permille: p, label: `${u.surveyDeep ? 'derin tarama' : 'analiz'} %${Math.floor(p / 10)}` };
  }
  const v = u.vehicle;
  if (v && (v.rescue || u.status === 'stalled')) {
    const cap = statsOf(v.look).fuelCap;
    return { state: 'wait', permille: clampP((v.fuel * 1000) / Math.max(1, cap)), label: v.rescue ? 'kurtarma ekibi bekleniyor' : 'mahsur' };
  }
  if (u.status === 'moving' && u.targetAngle !== null) {
    const p = legShare(memo, `u${u.id}`, `t${u.targetAngle}`, Math.abs(turnDiff(u.targetAngle, u.angle)));
    return { state: 'travel', permille: p, label: `${v?.task.kind === 'refuel' ? 'ikmale gidiyor' : v?.task.kind === 'return' ? 'dönüyor' : v?.task.kind === 'supply' ? 'ikmal taşıyor' : v?.haulT ? 'yük taşıyor' : v?.task.kind === 'haul' ? 'yüke gidiyor' : 'yolda'} ~${unitEtaH(state, u) ?? 0} sa` };
  }
  if (v && v.task.kind === 'refuel') {
    const cap = statsOf(v.look).fuelCap;
    const p = clampP((v.fuel * 1000) / Math.max(1, cap));
    return { state: 'wait', permille: p, label: `ikmal %${Math.floor(p / 10)}` };
  }
  if (u.status === 'stalled') return { state: 'wait', permille: 0, label: 'mahsur' };
  return null;
}

const FILL: Record<ProgressState, string> = { travel: '#7fb3c8', work: '#c9a05a', wait: '#8a8378' };
/** A thin bar centred at (x, y) in the current transform (bronze frame, state colour). */
export function drawProgress(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, p: Progress): void {
  const h = Math.max(2.5, w / 12);
  ctx.save();
  ctx.fillStyle = 'rgba(12,10,8,0.72)';
  ctx.fillRect(x - w / 2 - 1, y - h / 2 - 1, w + 2, h + 2);
  ctx.fillStyle = FILL[p.state];
  ctx.fillRect(x - w / 2, y - h / 2, (w * p.permille) / 1000, h);
  ctx.strokeStyle = 'rgba(201,160,90,0.85)';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(x - w / 2 - 1, y - h / 2 - 1, w + 2, h + 2);
  ctx.restore();
}
