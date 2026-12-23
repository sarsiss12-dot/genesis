/**
 * F5.1-04: deposit veins (DEC-0040).
 *
 * Deposits stay in the sectors' maps (the single ledger, so mass is conserved
 * by construction). A vein links adjacent sectors that hold the same resource
 * in the same layer into one geological body with an id: a mine in any member
 * sector draws on the shared reserve (its own sector first, then the nearest
 * members its state owns and has analysed, KOMPLEKS-1), and all mines on one vein together take at most VEIN_DEBIT_PER_SECTOR
 * tonnes per member sector and hour (capped debit). Veins are derived from the
 * deposits at world creation and on migration; meteor sediment joins the vein
 * of a neighbouring sector or starts a new one.
 */
import type { Body, GameState, PoliticalState, Resource, Vein } from './types';
import { RESOURCES } from './types';
import { isDeepVein, kindFor, pieceSeed } from './geology';
import { plainOre } from './ores';
export { RESOURCE_SYMBOL } from './knowledge';

/** Most sectors in one vein (longer runs are split). */
export const VEIN_MAX_SECTORS = 4;
/** Hourly debit cap of a vein per member sector (t/h). */
export const VEIN_DEBIT_PER_SECTOR = 40;

const layerMap = (b: Body, i: number, layer: Vein['layer']) => (layer === 'surface' ? b.sectors[i]!.surface : b.sectors[i]!.underground);

/**
 * Derive veins from a body's deposits (replaces any existing list). Deterministic: by layer, resource, sector.
 * The rule of worlds before KOMPLEKS-2.1 (migrations): such veins have no shape, so the body counts as old ground.
 */
export function buildVeins(state: Pick<GameState, 'nextId'>, body: Body): void {
  const n = body.sectors.length;
  delete body.geology;
  if (body.surfaceKind !== 'rocky' || !n) {
    delete body.veins;
    return;
  }
  const out: Vein[] = [];
  for (const layer of ['surface', 'underground'] as const) {
    for (const res of RESOURCES) {
      const has = (i: number) => (layerMap(body, i, layer)[res] ?? 0) > 0;
      // Start each run after a gap so a run across the 0/360 seam stays whole.
      let start = -1;
      for (let i = 0; i < n; i++) if (!has(i)) {
        start = i;
        break;
      }
      if (start < 0) {
        // The whole ring holds it: split into chunks from 0.
        for (let i = 0; i < n; i += VEIN_MAX_SECTORS) out.push({ id: state.nextId++, resource: res, layer, sectors: range(i, Math.min(n, i + VEIN_MAX_SECTORS)), ore: plainOre(res) });
        continue;
      }
      let run: number[] = [];
      const flush = () => {
        for (let k = 0; k < run.length; k += VEIN_MAX_SECTORS) out.push({ id: state.nextId++, resource: res, layer, sectors: run.slice(k, k + VEIN_MAX_SECTORS).sort((a, b) => a - b), ore: plainOre(res) });
        run = [];
      };
      for (let k = 1; k <= n; k++) {
        const i = (start + k) % n;
        if (has(i)) run.push(i);
        else if (run.length) flush();
      }
      if (run.length) flush();
    }
  }
  if (out.length) body.veins = out;
  else delete body.veins;
}

const range = (a: number, b: number) => Array.from({ length: b - a }, (_, k) => a + k);

/** The vein of a sector's deposit of a resource (undefined: none). */
export function veinOf(body: Body, layer: Vein['layer'], res: Resource, sector: number): Vein | undefined {
  if (!body.veins) return undefined;
  for (const v of body.veins) if (v.layer === layer && v.resource === res && v.sectors.includes(sector)) return v;
  return undefined;
}

/**
 * KOMPLEKS-2.1: whether the state has read this buried deposit. Its tile needs its own deep scan; a vein below
 * the normal reach also needs that scan to have been made with instruments for the full depth (`deepest`).
 */
export function buriedRead(st: Pick<PoliticalState, 'assayed' | 'deep' | 'deepest'>, body: Body, sector: number, res: Resource): boolean {
  if (!st.assayed) return true;
  const k = String(body.id);
  if (!st.deep?.[k]?.includes(sector)) return false;
  return !body.geology || !!st.deepest?.[k]?.includes(sector) || !isDeepVein(veinOf(body, 'underground', res, sector));
}

/**
 * KOMPLEKS-1 (P0): which member sectors of a vein a miner may draw on. A mine only takes from
 * sectors its state owns and has analysed: foreign, unowned and unanalysed members neither count
 * toward the reserve nor lose a tonne. Without a filter every member counts (geology only).
 */
export type VeinAccess = (sector: number) => boolean;
const anyMember: VeinAccess = () => true;

/** Shared reserve of a vein (t): the sum of its accessible member sectors' deposits. */
export function veinReserve(body: Body, v: Vein, access: VeinAccess = anyMember): number {
  let s = 0;
  for (const i of v.sectors) if (access(i)) s += layerMap(body, i, v.layer)[v.resource] ?? 0;
  return s;
}

/**
 * Hourly debit cap of a vein (t/h): per accessible member sector, so states sharing one vein
 * can never take more than the whole vein's cap together (every sector has one owner).
 */
export const veinCap = (v: Vein, access: VeinAccess = anyMember) => VEIN_DEBIT_PER_SECTOR * v.sectors.filter(access).length;

/**
 * Debit `amount` tonnes from a vein, mined at `sector`: its own sector first,
 * then the nearest accessible members (ties to the lower index). Returns what was taken.
 */
export function debitVein(body: Body, v: Vein, sector: number, amount: number, access: VeinAccess = anyMember): number {
  const n = body.sectors.length;
  const order = v.sectors.filter(access).sort((a, b) => {
    const da = Math.min((a - sector + n) % n, (sector - a + n) % n);
    const db = Math.min((b - sector + n) % n, (sector - b + n) % n);
    return da - db || a - b;
  });
  let left = amount;
  for (const i of order) {
    if (left <= 0) break;
    const m = layerMap(body, i, v.layer);
    const have = m[v.resource] ?? 0;
    const take = Math.min(have, left);
    if (take <= 0) continue;
    if (have - take === 0) delete m[v.resource];
    else m[v.resource] = have - take;
    left -= take;
  }
  return amount - left;
}

/**
 * Meteor sediment: a new surface deposit joins the vein of the same resource
 * in a neighbouring sector (when it has room), else starts its own vein.
 */
export function attachSediment(state: Pick<GameState, 'nextId'>, body: Body, sector: number, res: Resource): void {
  if (body.surfaceKind !== 'rocky' || veinOf(body, 'surface', res, sector)) return;
  const n = body.sectors.length;
  for (const nb of [(sector + n - 1) % n, (sector + 1) % n]) {
    const v = veinOf(body, 'surface', res, nb);
    if (v && v.sectors.length < VEIN_MAX_SECTORS) {
      const sectors = [...v.sectors, sector].sort((a, b) => a - b);
      if (v.form) v.form.s = sectors.map((i) => (i === sector ? pieceSeed(body.id, undefined, res, i) : v.form!.s[v.sectors.indexOf(i)]!));
      v.sectors = sectors;
      return;
    }
  }
  body.veins = [...(body.veins ?? []), { id: state.nextId++, resource: res, layer: 'surface', sectors: [sector], ...(body.geology ? { form: { kind: kindFor(undefined, res), d0: 0, d1: 40, s: [pieceSeed(body.id, undefined, res, sector)] } } : {}), ore: plainOre(res) }];
}
