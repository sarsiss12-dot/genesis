/**
 * KOLONİ-1 (DEC-0150, DEC-0151): settlements that came as a kit. This file says how well a people can live on a body, and what
 * the kits that stand there give: places under a closed roof, a larder, a yard, machines that dig and build. It only reads;
 * the hour of a camp is sim/campWork, founding one is sim/settle.
 *
 * A closed roof changes neither the world outside nor the people: it holds so many of them, as long as it has electricity.
 */
import { assess, habitableSector, type Assessment, type Climate } from './environment';
import { SPACE_PARTS, type CampFig } from './spaceParts';
import type { SpeciesDesign } from './species';
import { RESOURCES, type Body, type BuildingType, type Camp, type Id, type Sector } from './types';

const FIG: ReadonlyMap<string, CampFig> = new Map(SPACE_PARTS.flatMap((p) => (p.sp?.camp ? [[p.id, p.sp.camp] as const] : [])));
/** Figures of a packed or standing kit (undefined: not one). */
export const campFig = (part: string | undefined): CampFig | undefined => (part === undefined ? undefined : FIG.get(part));
/** The kit a craft carries (null: none). */
export const kitPart = (look: { pieces?: readonly { part: string }[] }): string | null => look.pieces?.find((p) => FIG.has(p.part))?.part ?? null;
/** A craft without its kit, once that was set up. */
export function withoutKit<T extends { pieces?: { part: string }[] }>(look: T): T {
  const { pieces, ...rest } = look;
  const left = pieces?.filter((p) => !FIG.has(p.part));
  return { ...rest, ...(left?.length ? { pieces: left } : {}) } as T;
}

// -------------------------------------------------------------- the world outside

/**
 * How a people fares in the open on a body, food brought along or grown aside: the common judgement (sim/environment), only that
 * the lack of native life to feed on is no bar to settlers who farm.
 */
export const openLife = (d: SpeciesDesign, body: Pick<Body, 'surfaceKind' | 'sectors' | 'radiusKm' | 'seaLevelM'>, climate: Climate | null): Assessment => assess(d, body as Body, climate && { ...climate, life: d.biochem });
const OPEN = new WeakMap<SpeciesDesign, WeakMap<Body, number>>();
/** Habitability in the open for settlers (0: nobody lives there without a closed roof); a body and a people do not change. */
export function openHab(d: SpeciesDesign, body: Body): number {
  let m = OPEN.get(d);
  if (!m) OPEN.set(d, (m = new WeakMap()));
  let v = m.get(body);
  if (v === undefined) m.set(body, (v = openLife(d, body, body.climate).habitability));
  return v;
}
/** What may stand in the open of a world its people cannot breathe on: machines and stores, no place of work for crowds. */
const OUTSIDE: ReadonlySet<BuildingType> = new Set<BuildingType>(['storage', 'solar', 'battery', 'pylon']);
/** Why a building cannot stand on a body for this people (null: it can). */
export const worldBlock = (d: SpeciesDesign, body: Body, t: BuildingType): string | null =>
  OUTSIDE.has(t) || body.surfaceKind !== 'rocky' || openHab(d, body) > 0 ? null : 'burada açıkta yaşanamaz: bu tesisin işçileri için kapalı habitat gerekir (depo, güneş paneli, batarya ve hat kurulabilir)';
/** Why a kit does not stand the heat, the cold or the air of a world (null: it does, or that is not known). */
export const kitClimate = (f: CampFig, c: Pick<Climate, 'tempK' | 'pressureMbar'> | null): string | null =>
  !c ? null : c.tempK > f.hi ? `çok sıcak: ${c.tempK} K (kit en çok ${f.hi} K taşır)` : c.tempK < f.lo ? `çok soğuk: ${c.tempK} K (kit en az ${f.lo} K ister)` : c.pressureMbar > f.mbar ? `basınç ezer: ${c.pressureMbar} mbar (kit en çok ${f.mbar} mbar taşır)` : null;
/** Electricity (W) a full kit gets on an average day in a year of this light, and what it needs to keep its people alive. */
export const kitPower = (f: CampFig, fluxPermille: number, air: boolean): { got: number; need: number } => ({ got: (f.sunW * fluxPermille * (air ? 0.7 : 1)) / 2000, need: f.baseW + f.perW * f.beds });
/** Whether a kit may be set up on a tile: on its own ground a people keeps to its own medium, a closed roof wants firm ground. */
export function kitGround(d: SpeciesDesign, body: Body, sec: Sector, f: CampFig): string | null {
  const { kind } = f;
  const hard = kitClimate(f, body.climate);
  if (hard) return hard;
  const wet = !!body.climate?.liquid && sec.elevationM < body.seaLevelM;
  if (kind === 'home' && openHab(d, body) > 0) return habitableSector(d, body, sec.elevationM) ? null : wet ? 'türünüz sıvı altında yaşamaz: kara karosu seçin' : 'türünüz sıvı ister: deniz karosu seçin';
  return wet ? 'kapalı kit sağlam zemin ister: deniz karosuna kurulamaz' : null;
}

// ------------------------------------------------------------------- what stands there

/** Share of the battery that is kept for life and for control: rigs and builders stop above it. */
export const CAMP_KEEP = 0.35;
/** Electricity (W) thirty workers' worth of robots draws. */
export const HANDS_W = 1000;
/** Kits of one kind that may stand together on a tile. */
export const CAMP_MOST = 6;
/** Under this share of life support (permille) nobody is sheltered any more. */
export const UP_MIN = 500;
export const WORN = 1000;

export interface CampSum {
  n: number;
  /** People it keeps alive now, and if everything ran. */
  beds: number;
  room: number;
  /** Rations and liquid its larders hold. */
  larder: number;
  cistern: number;
  /** Workers its robots stand for this hour. */
  hands: number;
  /** Share of food and liquid it wins back itself (permille), over the people it has beds for. */
  garden: number;
  loop: number;
}
/** Hours a tile lies in the dark at a stretch. */
export const nightHours = (body: Pick<Body, 'rotationPeriodS'>): number => Math.abs(body.rotationPeriodS) / 7200;
/** What is kept in its battery (Wh): where people live, what they need until the sun is back. */
export const campKeep = (c: Camp, f: CampFig, people: number, body: Pick<Body, 'rotationPeriodS'>): number =>
  Math.max(CAMP_KEEP * f.wh * c.n, people > 0 && f.beds ? Math.min(0.95 * f.wh * c.n, (f.baseW * c.n + f.perW * Math.min(people, f.beds * c.n)) * (nightHours(body) + 1)) : 0);
const ready = (c: Camp, f: CampFig, people: number, body: Body): boolean => c.wear < WORN && c.wh > campKeep(c, f, people, body) && (!!f.auto || people > 0);
/** Everything the camps of a state on a body give together; null: it has none. */
export function campsOf(body: Body, owner: Id): CampSum | null {
  let out: CampSum | null = null;
  for (const s of body.sectors) {
    const f = s.camp && s.owner === owner ? campFig(s.camp.part) : undefined;
    if (!f) continue;
    const c = s.camp!;
    out ??= { n: 0, beds: 0, room: 0, larder: 0, cistern: 0, hands: 0, garden: 0, loop: 0 };
    out.n += c.n;
    const beds = f.beds * c.n;
    out.room += beds;
    if (c.up >= UP_MIN) {
      out.beds += beds;
      out.garden += beds * f.garden;
      out.loop += beds * f.loop;
    }
    out.larder += beds * f.larderD;
    out.cistern += Math.ceil((beds * f.larderD * (1000 - f.loop)) / 1000) + beds * 10;
    if (ready(c, f, s.population, body)) out.hands += f.hands * c.n;
  }
  if (out?.beds) {
    out.garden = Math.floor(out.garden / out.beds);
    out.loop = Math.floor(out.loop / out.beds);
  }
  return out;
}
/** Tonnes that can lie in the yard of a camp. */
export const campRoom = (c: Camp): number => (campFig(c.part)?.roomT ?? 0) * c.n;
/** Rations and liquid a small settlement needs in a day beyond what its camps win back (thousandths). */
export function needOf(sum: CampSum | null, population: number, foodNeed: number, liquidNeed: number): [number, number] {
  const kept = sum && population > 0 ? Math.min(1, sum.beds / population) : 0;
  const of = (need: number, back: number) => Math.round(population * need * (1 - (kept * back) / 1000));
  return [of(foodNeed, sum?.garden ?? 0), of(liquidNeed, sum?.loop ?? 0)];
}

/** What is wrong with a stored camp (empty: nothing). */
export function campErrors(v: unknown, owned: boolean): string[] {
  const c = v as Record<string, unknown> | null;
  const within = (x: unknown, hi: number): boolean => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= hi;
  const ore = (x: unknown): boolean => x === undefined || (RESOURCES as readonly unknown[]).includes(x);
  const f = c && typeof c === 'object' ? campFig(c.part as string) : undefined;
  if (!c || !f || !owned) return ['a camp needs a known kit and an owner'];
  const ok = Number.isSafeInteger(c.n) && within(c.n, CAMP_MOST) && (c.n as number) >= 1 && within(c.wh, f.wh * (c.n as number) + 1e-6) && within(c.up, 1000) && within(c.wear, WORN) && within(c.kg, 1000)
    && within(c.bench, 1e6) && ore(c.dig) && ore(c.now) && (c.off === undefined || c.off === true) && (c.wait === undefined || (typeof c.wait === 'string' && c.wait.length <= 200)) && (c.rate === undefined || within(c.rate, 1e6));
  return ok ? [] : ['bad camp'];
}
