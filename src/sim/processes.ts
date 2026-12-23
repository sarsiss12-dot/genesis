/**
 * ENDÜSTRİ-2: how raw matter becomes a processed class.
 *
 * - The stock holds classes (`steel` is the structural alloy, `wire` the conductor ...), never one entry per pure metal:
 *   refining is a step inside the refinery complex. A class may have several processes; which one ran shows in its cost,
 *   its time and the quality of the stock, never in the name alone.
 * - Time is the one price of the plant: `time` is thousandths of a standard batch. Workers and power are paid per hour
 *   of the running plant, so energy and labour of a process follow from it (`energyKwh`, `labourH`) and cannot
 *   disagree with what the colony really spends.
 * - Mass: inputs = amount + waste (tonnes). Nothing leaves a plant heavier than it went in.
 * - The first process of a class is its base; its quality is 1000 in every respect.
 */
import type { Material, MaterialMap, PoliticalState } from './types';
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
  /** `inputs` as a list (the planner runs through it every hour). */
  list: readonly (readonly [Material, number])[];
}

const P = (id: string, name: string, facility: Facility, out: Material, amount: number, inputs: MaterialMap, o: { time?: number; tech?: string; family?: Process['family']; q?: Partial<Quality> } = {}): Process => {
  const list = Object.entries(inputs) as [Material, number][];
  return { id, name, facility, out, amount, inputs, waste: list.reduce((a, [, v]) => a + v, 0) - amount, time: o.time ?? 1000, tech: o.tech ?? null, family: o.family ?? 'both', quality: { ...BASE_QUALITY, ...o.q }, list };
};

/** Every process, in catalogue order: classes in the order the planner compares them, base process first. */
export const PROCESSES: readonly Process[] = [
  P('steel', 'Karbon çeliği', 'refinery', 'steel', 2, { iron: 2, carbon: 1 }),
  P('steel.nickel', 'Demir-nikel alaşımı', 'refinery', 'steel', 2, { iron: 2, nickel: 1 }),
  P('wire', 'Bakır iletken', 'refinery', 'wire', 2, { copper: 3 }),
  P('wire.aluminum', 'Alüminyum iletken', 'refinery', 'wire', 2, { aluminum: 4 }),
  P('alloy', 'Alüminyum alaşımı', 'refinery', 'alloy', 1, { aluminum: 3 }, { tech: 'B_ALLOYS' }),
  P('alloy.titanium', 'Titanyum alaşımı', 'refinery', 'alloy', 1, { titanium: 2 }, { tech: 'B_ALLOYS' }),
  P('alloy.magnesium', 'Magnezyum alaşımı', 'refinery', 'alloy', 1, { magnesium: 3 }, { tech: 'B_ALLOYS' }),
  P('fuel', 'Karbondan sentetik yakıt', 'refinery', 'fuel', 1, { carbon: 3 }, { tech: 'B_PROPELLANT' }),
  P('components', 'Çelik gövdeli bileşen', 'workshop', 'components', 1, { steel: 2, wire: 1 }),
  P('components.alloy', 'Hafif gövdeli bileşen', 'workshop', 'components', 1, { alloy: 1, wire: 1 }),
];
export const PROCESS: ReadonlyMap<string, Process> = new Map(PROCESSES.map((p) => [p.id, p]));

/** One class and its processes. */
export interface Line {
  out: Material;
  facility: Facility;
  ways: readonly Process[];
}
export const LINES: readonly Line[] = [...new Set(PROCESSES.map((p) => p.out))].map((out) => {
  const ways = PROCESSES.filter((p) => p.out === out);
  return { out, facility: ways[0]!.facility, ways };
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
