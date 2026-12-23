/**
 * ENDÜSTRİ-2: how raw matter becomes a processed class.
 *
 * - The stock holds classes (`steel` is the structural alloy, `wire` the conductor ...), never one entry per pure metal:
 *   refining is a step inside the refinery complex. A class may have several processes; which one ran shows in its cost,
 *   its time and the quality of the stock, never in the name alone.
 * - Time is the one price of the plant: `time` is thousandths of a standard batch. Workers and power are paid per hour
 *   of the running plant, so energy and labour of a process follow from it (`energyKwh`, `labourH`) and cannot
 *   disagree with what the colony really spends.
 * - Mass: inputs + fluid = amount + waste (tonnes). Nothing leaves a plant heavier than it went in.
 * - Energy: nothing in the game turns fuel or biomass back into electricity, so no chain can feed itself. Carbon from the
 *   ground or from living cover brings chemical energy along; water, ammonia, and methane without free oxygen do not, so
 *   their fuel costs more electricity than a vehicle ever gets out of it (FUEL_WORK_KWH, tested).
 * - Rare elements only improve a class; every basic class has a process without them, and structure one without carbon.
 * - Real materials keep their real names: iron with nickel is no carbon steel. The figures are game figures.
 * - The first process of a class is its base; its quality is 1000 in every respect.
 */
import type { Solvent } from './species';
import type { Colony, Material, MaterialMap, PoliticalState, Product } from './types';
import { TECH } from './research';
import { hasTech } from './researchState';

export type Facility = 'refinery' | 'workshop';
/** Permille of the base process: mass per use, strength, heat resistance, loss (conductors and stores). */
export interface Quality {
  mass: number;
  strength: number;
  heat: number;
  loss: number;
}
export const BASE_QUALITY: Readonly<Quality> = { mass: 1000, strength: 1000, heat: 1000, loss: 1000 };

export interface Process {
  id: string;
  name: string;
  facility: Facility;
  out: Material;
  /** Tonnes made, used and lost per batch. */
  amount: number;
  inputs: MaterialMap;
  waste: number;
  /** Plant time, thousandths of a standard batch. */
  time: number;
  tech: string | null;
  family: 'mechanical' | 'organic' | 'both';
  quality: Readonly<Quality>;
  /** Tonnes of the species' own solvent it draws from the tanks. */
  fluid: { kind: Solvent; t: number } | null;
  /** Only where native life is made of carbon (its cover holds some). */
  carbonLife: boolean;
  /** Runs only while the class is really short (a costly way out, never the usual one). */
  stopgap: boolean;
  /** `inputs` as a list (the planner runs through it every hour). */
  list: readonly (readonly [Material, number])[];
}

const P = (id: string, name: string, facility: Facility, out: Material, amount: number, inputs: MaterialMap, o: { time?: number; tech?: string; family?: Process['family']; q?: Partial<Quality>; fluid?: Process['fluid']; carbonLife?: boolean; stopgap?: boolean } = {}): Process => {
  const list = Object.entries(inputs) as [Material, number][];
  return { id, name, facility, out, amount, inputs, waste: list.reduce((a, [, v]) => a + v, 0) + (o.fluid?.t ?? 0) - amount, time: o.time ?? 1000, tech: o.tech ?? null, family: o.family ?? 'both', quality: { ...BASE_QUALITY, ...o.q }, fluid: o.fluid ?? null, carbonLife: !!o.carbonLife, stopgap: !!o.stopgap, list };
};

/** Every process, in catalogue order: classes in the order the planner compares them, base process first. */
export const PROCESSES: readonly Process[] = [
  P('steel', 'Karbon çeliği', 'refinery', 'steel', 2, { iron: 2, carbon: 1 }),
  P('steel.nickel', 'Demir-nikel alaşımı', 'refinery', 'steel', 2, { iron: 2, nickel: 1 }, { q: { strength: 950, heat: 1100 } }),
  P('steel.silicon', 'Demir-silisyum alaşımı', 'refinery', 'steel', 2, { iron: 2, silicon: 1 }, { time: 1500, q: { mass: 970, strength: 850 } }),
  P('steel.aluminum', 'Alüminyum taşıyıcı profil', 'refinery', 'steel', 2, { aluminum: 5 }, { time: 2000, q: { mass: 600, strength: 700, heat: 500 } }),
  P('wire', 'Bakır iletken', 'refinery', 'wire', 2, { copper: 3 }),
  P('wire.aluminum', 'Alüminyum iletken', 'refinery', 'wire', 2, { aluminum: 4 }, { q: { mass: 500, strength: 800, loss: 1150 } }),
  P('wire.graphite', 'Grafit iletken', 'refinery', 'wire', 1, { carbon: 3 }, { time: 1500, stopgap: true, q: { mass: 400, strength: 500, heat: 1500, loss: 1800 } }),
  P('alloy', 'Alüminyum alaşımı', 'refinery', 'alloy', 1, { aluminum: 3 }, { tech: 'B_ALLOYS' }),
  P('alloy.titanium', 'Titanyum alaşımı', 'refinery', 'alloy', 1, { titanium: 2 }, { time: 1500, tech: 'B_ALLOYS', q: { mass: 1600, strength: 1500, heat: 1600 } }),
  P('alloy.magnesium', 'Magnezyum alaşımı', 'refinery', 'alloy', 1, { magnesium: 3 }, { time: 1250, tech: 'B_ALLOYS', q: { mass: 650, strength: 800, heat: 700 } }),
  P('fuel', 'Karbondan sentetik yakıt', 'refinery', 'fuel', 1, { carbon: 3 }, { tech: 'B_PROPELLANT' }),
  P('fuel.methane', 'Metan ve oksitleyici', 'refinery', 'fuel', 1, {}, { time: 48000, tech: 'B_PROPELLANT', stopgap: true, fluid: { kind: 'methane', t: 2 } }),
  P('fuel.ammonia', 'Amonyak yakıtı', 'refinery', 'fuel', 1, {}, { time: 48000, tech: 'B_PROPELLANT', stopgap: true, fluid: { kind: 'ammonia', t: 2 } }),
  P('fuel.water', 'Su elektrolizi', 'refinery', 'fuel', 1, {}, { time: 56000, tech: 'B_PROPELLANT', stopgap: true, fluid: { kind: 'water', t: 3 } }),
  P('components', 'Çelik gövdeli bileşen', 'workshop', 'components', 1, { steel: 2, wire: 1 }),
  P('components.alloy', 'Hafif gövdeli bileşen', 'workshop', 'components', 1, { alloy: 1, wire: 1 }, { q: { mass: 600, strength: 900 } }),
  P('components.chip', 'Elektronik bileşen', 'workshop', 'components', 2, { steel: 1, wire: 1, semiconductor: 1 }, { time: 1500, tech: 'B_MATERIALS', q: { mass: 700, loss: 700 } }),
  P('carbon.char', 'Biyokütleden kömür', 'refinery', 'carbon', 1, { biomass: 3 }, { carbonLife: true, stopgap: true }),
  // ENDÜSTRİ-2A-3: classes that no building asks for; made with idle plant from what is not short.
  P('block', 'Döküm blok', 'refinery', 'block', 2, { silicate: 3 }, { time: 500 }),
  P('block.carbon', 'Karbonlu hafif blok', 'refinery', 'block', 2, { silicate: 2, carbon: 1 }, { time: 700, q: { mass: 700, strength: 1150 } }),
  P('block.magnesium', 'Magnezyumlu sualtı bloğu', 'refinery', 'block', 3, { silicate: 3, magnesium: 1 }, { time: 800, q: { strength: 1250, heat: 1100 } }),
  P('highAlloy', 'Titanyumlu çelik', 'refinery', 'highAlloy', 2, { steel: 2, titanium: 1 }, { time: 1500, tech: 'B_ALLOYS' }),
  P('highAlloy.nickel', 'Nikelli dayanımlı çelik', 'refinery', 'highAlloy', 2, { steel: 2, nickel: 1 }, { time: 2000, tech: 'B_ALLOYS', q: { mass: 1100, strength: 900 } }),
  P('highAlloy.tungsten', 'Tungstenli çelik', 'refinery', 'highAlloy', 5, { steel: 5, tungsten: 1 }, { time: 3000, tech: 'B_ALLOYS', q: { mass: 1250, strength: 1300, heat: 1500 } }),
  P('highAlloy.rare', 'Nadir toprak katkılı çelik', 'refinery', 'highAlloy', 5, { steel: 5, rareEarth: 1 }, { time: 2500, tech: 'B_ALLOYS', q: { strength: 1350, heat: 1150 } }),
  P('refractory', 'Silikat-karbür karo', 'refinery', 'refractory', 2, { silicate: 2, carbon: 1 }, { time: 1500, tech: 'B_REFINING' }),
  P('refractory.aluminum', 'Alüminyum oksit tuğla', 'refinery', 'refractory', 2, { silicate: 1, aluminum: 2 }, { time: 1500, tech: 'B_REFINING', q: { mass: 1150, heat: 1050 } }),
  P('refractory.tungsten', 'Tungsten kaplı karo', 'refinery', 'refractory', 3, { silicate: 3, tungsten: 1 }, { time: 2500, tech: 'B_REFINING', q: { mass: 1500, strength: 1300, heat: 1600 } }),
  P('semiconductor', 'Silisyum yonga', 'refinery', 'semiconductor', 1, { silicon: 4 }, { time: 4000, tech: 'B_MATERIALS' }),
  P('semiconductor.boron', 'Borlu silisyum yonga', 'refinery', 'semiconductor', 2, { silicon: 5, boron: 1 }, { time: 6000, tech: 'B_MATERIALS', q: { loss: 750 } }),
  P('ceramic', 'Silikat camı', 'refinery', 'ceramic', 2, { silicate: 3 }, { time: 1500, tech: 'B_REFINING' }),
  P('ceramic.boron', 'Borlu cam', 'refinery', 'ceramic', 4, { silicate: 4, boron: 1 }, { time: 3000, tech: 'B_REFINING', q: { heat: 1500, loss: 850 } }),
  P('ceramic.rare', 'Nadir toprak optiği', 'refinery', 'ceramic', 5, { silicate: 5, rareEarth: 1 }, { time: 5000, tech: 'B_REFINING', q: { mass: 1100, loss: 600 } }),
  P('composite', 'Karbon lif plaka', 'refinery', 'composite', 2, { carbon: 2, alloy: 1 }, { time: 2500, tech: 'B_MATERIALS' }),
  P('composite.boron', 'Bor lif plaka', 'refinery', 'composite', 2, { boron: 1, alloy: 2 }, { time: 3000, tech: 'B_MATERIALS', q: { mass: 1100, strength: 1200, heat: 1400 } }),
  P('composite.bio', 'Biyolif levha', 'refinery', 'composite', 2, { biomass: 3 }, { time: 2000, tech: 'B_MATERIALS', family: 'organic', q: { mass: 900, strength: 700, heat: 600 } }),
  P('cell', 'Bakır-karbon hücre', 'refinery', 'cell', 2, { copper: 2, carbon: 1 }, { time: 2000, tech: 'B_STORAGE' }),
  P('cell.nickel', 'Demir-nikel hücre', 'refinery', 'cell', 2, { nickel: 2, iron: 1 }, { time: 2000, tech: 'B_STORAGE', q: { mass: 1200, loss: 1100 } }),
  P('cell.lithium', 'Lityum hücre', 'refinery', 'cell', 2, { copper: 1, carbon: 1, lithium: 1 }, { time: 2500, tech: 'B_STORAGE', q: { mass: 450, loss: 700 } }),
  P('nuclearFuel', 'Uranyum yakıtı', 'refinery', 'nuclearFuel', 1, { uranium: 4 }, { time: 6000, tech: 'B_RARE' }),
];
export const PROCESS: ReadonlyMap<string, Process> = new Map(PROCESSES.map((p) => [p.id, p]));

/** One class and its processes. */
export interface Line {
  out: Material;
  facility: Facility;
  ways: readonly Process[];
  /** Made only from what is not short, after everything else has been served. */
  extra: boolean;
}
/** Classes that no building needs: they help where they are used (sim/kits, vehicle parts, reactor). */
export const EXTRA: readonly Product[] = ['block', 'highAlloy', 'refractory', 'semiconductor', 'ceramic', 'composite', 'cell', 'nuclearFuel'];
export const LINES: readonly Line[] = [...new Set(PROCESSES.map((p) => p.out))].map((out) => {
  const ways = PROCESSES.filter((p) => p.out === out);
  return { out, facility: ways[0]!.facility, ways, extra: (EXTRA as readonly Material[]).includes(out) };
});
const LINE = new Map(LINES.map((l) => [l.out, l]));
export const waysOf = (m: Material): readonly Process[] => LINE.get(m)?.ways ?? [];

/** Why a process cannot run for the state (null: it can). */
export function processLock(st: Pick<PoliticalState, 'research'>, p: Pick<Process, 'tech'>): string | null {
  return p.tech && !hasTech(st, p.tech) ? `araştırma gerekli: ${TECH.get(p.tech)!.name}` : null;
}

export const recipeLock = (st: Pick<PoliticalState, 'research'>, id: string): string | null => processLock(st, PROCESS.get(id)!);

/** Batches per facility per hour at full staffing and power, and what a facility takes meanwhile. */
export const FACILITY_RATE: Record<Facility, number> = { refinery: 4, workshop: 2 };
/** Energy (kWh) and labour (worker-hours) of one batch, from the plant's own draw and crew. */
export const energyKwh = (p: Pick<Process, 'time' | 'facility'>, kw: number): number => (kw * p.time) / (1000 * FACILITY_RATE[p.facility]);
export const labourH = (p: Pick<Process, 'time' | 'facility'>, crew: number): number => (crew * p.time) / (1000 * FACILITY_RATE[p.facility]);

/** Work a tonne of fuel gives in a vehicle, as electricity a battery vehicle would need for the same way (kWh). */
export const FUEL_WORK_KWH = 1200;

// ------------------------------------------------------------- choosing a process

/** Price level of a tonne (points): how much ground, plant and scarcity stand behind it. Compares processes, buys nothing. */
export const VALUE: Record<Material, number> = { water: 1, silicate: 1, iron: 2, carbon: 2, copper: 3, aluminum: 3, silicon: 3, magnesium: 4, nickel: 4, phosphate: 4, boron: 8, titanium: 6, tungsten: 20, lithium: 20, uranium: 25, gold: 40, iridium: 50, platinum: 50, rareEarth: 25, steel: 4, wire: 6, alloy: 11, components: 16, fuel: 8, biomass: 3, block: 2, highAlloy: 9, refractory: 4, semiconductor: 24, ceramic: 4, composite: 16, cell: 9, nuclearFuel: 130 };
/** Points per tonne made: inputs, and two for a standard batch of plant, crew and power. */
export const costOf = (p: Pick<Process, 'list' | 'time' | 'amount'>): number => Math.round((p.list.reduce((a, [m, v]) => a + VALUE[m] * v, 0) * 10 + (p.time * 20) / 1000) / p.amount) / 10;

export const PREFER = ['cheap', 'light', 'strong', 'saving', 'local'] as const;
export const PREFER_LABEL: Record<(typeof PREFER)[number], string> = { cheap: 'Ucuz', light: 'Hafif', strong: 'Dayanıklı', saving: 'Enerji tasarruflu', local: 'Yerel kaynak' };
/** ENDÜSTRİ-2.1: full: everything follows from the orders; semi: by the colony's wish; manual: only what the player set. */
export const MODES = ['full', 'semi', 'manual'] as const;
export type Mode = (typeof MODES)[number];
export const MODE_LABEL: Record<Mode, string> = { full: 'Tam otomatik', semi: 'Yarı otomatik', manual: 'Elle' };
export const modeOf = (col: Pick<Colony, 'mode'>): Mode => col.mode ?? 'full';
/** The wish or locked process of a class: the player's own for the class first, then the colony's (semi-automatic mode). */
export const wishOf = (col: Pick<Colony, 'mode' | 'wish' | 'prefer'>, m: Material): string | undefined => col.prefer?.[m] ?? (col.mode === 'semi' ? col.wish : undefined);
/** Hours an automatic choice of process stays while it still runs without hurting anybody. */
export const WAY_HOLD_H = 24;
/** Whether a stored preference fits a class (a process of that class or a general wish). */
export const preferOk = (m: Material, v: unknown): boolean => typeof v === 'string' && waysOf(m).length > 0 && ((PREFER as readonly string[]).includes(v) || PROCESS.get(v)?.out === m);

/**
 * The process a class is made by now. `can`: inputs are there; `easy`: and none of them is short. By itself the plant
 * takes the first in catalogue order that hurts nobody, and the quickest one while workers or power are short.
 * Energy and labour follow from the time of the plant, so 'saving' is the quickest per tonne; 'local' is the process whose
 * scarcest input lies there most plentifully (`have`: tonnes in stock).
 */
export function chooseWay(line: Pick<Line, 'ways'>, prefer: string | undefined, can: (p: Process) => boolean, easy: (p: Process) => boolean, hurry: boolean, have: (m: Material) => number = () => 0): Process | undefined {
  const picked = prefer !== undefined ? PROCESS.get(prefer) : undefined;
  if (picked) return can(picked) ? picked : undefined;
  let best: Process | undefined;
  let score = Infinity;
  for (const p of line.ways) {
    if (!can(p)) continue;
    const v = prefer === 'light' ? p.quality.mass : prefer === 'strong' ? -p.quality.strength : prefer === 'cheap' ? costOf(p) : prefer === 'saving' ? p.time / p.amount : prefer === 'local' ? -Math.min(1000, ...p.list.map(([m, q]) => have(m) / q)) : (easy(p) ? 0 : 1_000_000) + (hurry ? p.time / p.amount : 0);
    if (v < score) {
      score = v;
      best = p;
    }
  }
  return best;
}

// ------------------------------------------------------------------- quality

export const qualityOf = (col: Pick<Colony, 'quality'>, m: Material): Quality => {
  const q = col.quality?.[m as Product];
  return q ? { mass: q[0], strength: q[1], heat: q[2], loss: q[3] } : BASE_QUALITY;
};
/**
 * Data interface for designs (vehicle design comes in a later package, DEC-0086): what a tonne of a class is like, in
 * absolute game figures of its base process. A design asks for a class and a least strength, never for a process.
 */
export interface MaterialSpec {
  densityKgM3: number;
  strengthMpa: number;
  heatC: number;
  /** Losses against the base process (permille): conductors, cells, chips, optics. */
  loss: number;
}
const SPEC: Partial<Record<Material, readonly [number, number, number]>> = {
  block: [2300, 40, 600], steel: [7800, 400, 550], alloy: [2700, 280, 200], highAlloy: [7600, 1100, 650], refractory: [2600, 120, 1700], wire: [8900, 200, 200],
  semiconductor: [2300, 100, 150], ceramic: [2500, 70, 800], composite: [1600, 900, 250], cell: [2400, 20, 60], biomass: [700, 30, 120], nuclearFuel: [10500, 100, 1200], components: [5000, 250, 150],
};
/** The spec of what a colony has in stock now (null: no class a design can be built of). */
export function specOf(col: Pick<Colony, 'quality'>, m: Material): MaterialSpec | null {
  const s = SPEC[m];
  if (!s) return null;
  const q = qualityOf(col, m);
  return { densityKgM3: Math.round((s[0] * q.mass) / 1000), strengthMpa: Math.round((s[1] * q.strength) / 1000), heatC: Math.round((s[2] * q.heat) / 1000), loss: q.loss };
}
/** `t` tonnes of a quality join the stock (call before adding them): the weighted mean, which never leaves the range of its parts. */
export function mixQuality(col: Pick<Colony, 'quality' | 'stock'>, m: Material, t: number, q: Quality): void {
  if (t <= 0) return;
  const have = Math.max(0, col.stock[m] ?? 0);
  const old = qualityOf(col, m);
  const mean = (k: keyof Quality) => Math.round((old[k] * have + q[k] * t) / (have + t));
  const next: [number, number, number, number] = [mean('mass'), mean('strength'), mean('heat'), mean('loss')];
  if (next.every((v) => v === 1000)) {
    if (col.quality) delete col.quality[m as Product];
  } else (col.quality ??= {})[m as Product] = next;
  if (col.quality && !Object.keys(col.quality).length) delete col.quality;
}
/** Material that comes back from a site, a scrapped building or a vehicle: never better than the base, never better than the stock it joins. */
export function giveBack(col: Pick<Colony, 'quality' | 'stock'>, mats: MaterialMap, permille = 1000): void {
  for (const [m, v] of Object.entries(mats) as [Material, number][]) {
    const t = Math.floor((v * permille) / 1000);
    if (t <= 0) continue;
    const q = qualityOf(col, m);
    if (col.quality?.[m as Product]) mixQuality(col, m, t, { mass: Math.max(1000, q.mass), strength: Math.min(1000, q.strength), heat: Math.min(1000, q.heat), loss: Math.max(1000, q.loss) });
    col.stock[m] = (col.stock[m] ?? 0) + t;
  }
}
/** The figures of a class are forgotten with its last tonne. */
export function tidyQuality(col: Pick<Colony, 'quality' | 'stock'>): void {
  if (!col.quality) return;
  for (const m of Object.keys(col.quality) as Product[]) if ((col.stock[m] ?? 0) <= 0) delete col.quality[m];
  if (!Object.keys(col.quality).length) delete col.quality;
}
/** Work of an order (permille): a weaker structural alloy needs more of it to stand, a lossy conductor more line; and the reverse. */
export function workOf(col: Pick<Colony, 'quality'>, cost: MaterialMap): number {
  if (!col.quality) return 1000;
  const lim = (v: number) => Math.max(700, Math.min(1300, v));
  let w = 1000;
  if (cost.steel) w = Math.round((w * 1000) / lim(qualityOf(col, 'steel').strength));
  if (cost.wire) w = Math.round((w * (3000 + lim(qualityOf(col, 'wire').loss))) / 4000);
  return w;
}
