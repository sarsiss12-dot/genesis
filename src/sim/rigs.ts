/**
 * BİLİM-2 (DEC-0122): technologies that are worked out with real equipment (`TechDef.rig`). The project goes on only while
 * that equipment stands: the investment is steel, components and a crew, not a higher price.
 */
import { FIT, riggedTiles } from './fits';
import { TECHS, type TechDef } from './research';
import { hasTech } from './researchState';
import type { GameState, PoliticalState } from './types';

/** The equipment a technology is worked out with, where it stands on fewer tiles than needed (null: nothing missing). */
export function rigShort(state: Pick<GameState, 'bodies'>, st: Pick<PoliticalState, 'id'>, t: TechDef): string | null {
  if (!t.rig) return null;
  const n = riggedTiles(state, st.id, 'observatory', t.rig.fit);
  if (n >= t.rig.tiles) return null;
  const what = FIT.get(t.rig.fit)!.name.toLocaleLowerCase('tr');
  return t.rig.tiles > 1 ? `deney düzeneği: ${t.rig.tiles} ayrı karoda ${what} takılı gözlemevi gerekir (${n} var)` : `deney düzeneği: ${what} takılı bir gözlemevi gerekir`;
}
/** Technologies that cannot be worked on now because their equipment is missing. */
export function rigless(state: Pick<GameState, 'bodies'>, st: PoliticalState): Set<string> {
  const out = new Set<string>();
  for (const t of TECHS) if (t.rig && !hasTech(st, t.id) && rigShort(state, st, t)) out.add(t.id);
  return out;
}
