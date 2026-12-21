/** Minimal research-state queries shared by knowledge and gameplay gates (F5.0-04). */
import type { PoliticalState } from './types';

/** Whether a state has a technology. States without a research system (classic worlds) have everything. */
export function hasTech(st: Pick<PoliticalState, 'research'>, tech: string): boolean {
  if (!st.research) return true;
  const d = st.research.done;
  let lo = 0;
  let hi = d.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const v = d[mid]!;
    if (v === tech) return true;
    if (v < tech) lo = mid + 1;
    else hi = mid - 1;
  }
  return false;
}
