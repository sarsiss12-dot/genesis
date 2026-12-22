/** F6.1-01a: HUD scale steps and their pure helpers (no DOM; unit-tested). */
export const HUD_SCALES = [70, 80, 90, 100, 110, 120] as const;
/** Effective HUD height (CSS px / zoom) under which locked/folded modules hide behind "Diğer modüller". */
export const HUD_SHORT_PX = 420;
/** Below this effective height a second tier of modules folds too. */
export const HUD_TINY_PX = 330;

/** F6.1-01a: a stored HUD scale (also the pre-F6.1 90/100/115 values) mapped onto the 70–120 steps. */
export function normalizeHudScale(v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 100;
  let best: number = HUD_SCALES[0];
  for (const k of HUD_SCALES) if (Math.abs(k - v) < Math.abs(best - v) || (Math.abs(k - v) === Math.abs(best - v) && k < best)) best = k;
  return best;
}
