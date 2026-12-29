/**
 * HUD.1-02 resource summaries for the top bar and its dropdowns (pure: reads
 * the state, no DOM). Local = the viewed body's own colony (an honest empty
 * state when there is none); global = the sum over the player's own colonies.
 * Only the player's own data is used (no foreign or unknown information).
 */
import { solventT } from '../sim/hold';
import { colonyFlows, type ColonyFlows } from '../sim/life';
import { MATERIAL_LABEL, planHour, scienceRate, total } from '../sim/economy';
import { etaHours, POOL_LABEL, TECH } from '../sim/research';
import { SCIENCE_POOLS } from '../sim/types';
import { fuelWays } from './recipeCard';
import { FLUID_SPEC, fluidLedger, PROFILE_LABEL, type Fluid } from '../sim/fluids';
import { designOf } from '../sim/speciesRules';
import { MINABLE } from '../sim/economy';
import { PRODUCTS, type Colony, type GameState, type Id, type Material, type PoliticalState } from '../sim/types';

export type Scope = 'local' | 'global';
export type ResKind = 'energy' | 'materials' | 'food' | 'people' | 'science';
export interface Row {
  /** The matter this line is about: a tap opens its detail. */
  m?: Material;
  label: string;
  value: string;
  /** warn: shown in the danger colour. */
  warn?: boolean;
  /** Section header row. */
  head?: boolean;
}
export interface ResSummary {
  /** Short top-bar value. */
  chip: string;
  warn: boolean;
  rows: Row[];
  /** Why there is nothing to show, or null. */
  empty: string | null;
}

const nf = (v: number) => Math.round(v).toLocaleString('tr-TR');
/** Compact number: 2,4k / 1,2M. */
export function compact(v: number): string {
  const a = Math.abs(v);
  if (a >= 1_000_000) return `${(v / 1_000_000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}M`;
  if (a >= 10_000) return `${Math.round(v / 1000).toLocaleString('tr-TR')}k`;
  if (a >= 1000) return `${(v / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}k`;
  return nf(v);
}
const signed = (v: number) => `${v >= 0 ? '+' : '−'}${nf(Math.abs(v))}`;

/** Colonies in scope: the viewed body's colony (local) or all of them (global). */
export function scopeColonies(st: PoliticalState, scope: Scope, bodyId: Id): Colony[] {
  const cols = st.life?.colonies ?? [];
  return scope === 'global' ? cols : cols.filter((c) => c.bodyId === bodyId);
}

interface Gathered {
  st: PoliticalState;
  cols: { col: Colony; f: ColonyFlows; plan: ReturnType<typeof planHour> }[];
}
function gather(state: GameState, st: PoliticalState, scope: Scope, bodyId: Id): Gathered {
  return {
    st,
    cols: scopeColonies(st, scope, bodyId).map((col) => {
      const f = colonyFlows(state, st, col);
      return { col, f, plan: planHour(state, st, col, f, state.tick, false) };
    }),
  };
}

function emptyText(state: GameState, scope: Scope, bodyId: Id): string {
  const name = state.bodies.find((b) => b.id === bodyId)?.name ?? '';
  return scope === 'local' ? `${name}: bu gövdede koloniniz yok` : 'koloniniz yok';
}

export function energySummary(state: GameState, st: PoliticalState, scope: Scope, bodyId: Id): ResSummary {
  const g = gather(state, st, scope, bodyId);
  if (!g.cols.length) return { chip: '—', warn: false, rows: [], empty: emptyText(state, scope, bodyId) };
  let gen = 0;
  let demand = 0;
  let served = 0;
  let charge = 0;
  let cap = 0;
  let unconnected = 0;
  for (const { plan } of g.cols) {
    for (const c of plan.grid.components) {
      gen += c.genKw;
      demand += c.demandKw;
      served += c.servedKw;
      charge += c.charge;
      cap += c.capacity;
    }
    unconnected += plan.grid.unconnected.length;
  }
  const rows: Row[] = [
    { label: 'Üretim', value: `${nf(gen)} kW` },
    { label: 'Talep', value: `${nf(demand)} kW` },
    { label: 'Net', value: `${signed(gen - demand)} kW`, warn: gen < demand },
    { label: 'Batarya', value: `${nf(charge)} / ${nf(cap)} kWh` },
  ];
  if (served < demand) rows.push({ label: 'Karşılanmayan', value: `${nf(demand - served)} kW`, warn: true });
  if (unconnected) rows.push({ label: 'Şebekesiz sektör', value: String(unconnected), warn: true });
  // Fuels are listed separately, never summed with electricity (F4.1-03).
  rows.push({ label: 'Yakıtlar', value: '', head: true });
  const solvent = designOf(state, st.id).solvent as Fluid;
  if (FLUID_SPEC[solvent].fuel) {
    let reserved = 0;
    for (const { col, f } of g.cols) {
      const body = state.bodies.find((b) => b.id === col.bodyId)!;
      reserved += fluidLedger(body, st.id, col, solvent, f).reservedFuel;
    }
    rows.push({ label: `${FLUID_SPEC[solvent].label} (yakıt rezervi)`, value: `${nf(reserved)} t` });
  }
  rows.push({ label: 'Yakıt üretimi', value: fuelWays(st, solvent) });
  return { chip: `${signed(gen - demand)} kW`, warn: served < demand || unconnected > 0, rows, empty: null };
}

/** Always listed, at zero most of all: they are what everything is built with. */
const CORE: ReadonlySet<Material> = new Set<Material>(['steel', 'wire', 'alloy', 'components']);
export function materialsSummary(state: GameState, st: PoliticalState, scope: Scope, bodyId: Id): ResSummary {
  const g = gather(state, st, scope, bodyId);
  if (!g.cols.length) return { chip: '—', warn: false, rows: [], empty: emptyText(state, scope, bodyId) };
  const stock: Partial<Record<Material, number>> = {};
  const reserved: Partial<Record<Material, number>> = {};
  const delta: Partial<Record<Material, number>> = {};
  let cap = 0;
  for (const { col, plan } of g.cols) {
    for (const [m, v] of Object.entries(col.stock) as [Material, number][]) stock[m] = (stock[m] ?? 0) + v;
    for (const [m, v] of Object.entries(plan.reserved) as [Material, number][]) reserved[m] = (reserved[m] ?? 0) + v;
    for (const [m, v] of Object.entries(plan.delta) as [Material, number][]) delta[m] = (delta[m] ?? 0) + v;
    cap += plan.cap;
  }
  const rows: Row[] = [];
  const group = (title: string, list: readonly Material[]) => {
    const shown = list.filter((m) => CORE.has(m) || (stock[m] ?? 0) || (reserved[m] ?? 0) || (delta[m] ?? 0));
    rows.push({ label: title, value: 'stok · rezerv · net/sa', head: true });
    if (!shown.length) rows.push({ label: '—', value: 'yok' });
    for (const m of shown) rows.push({ m, label: MATERIAL_LABEL[m], value: `${nf(stock[m] ?? 0)} t · ${nf(reserved[m] ?? 0)} · ${signed(delta[m] ?? 0)}`, warn: (delta[m] ?? 0) < 0 && (stock[m] ?? 0) < 50 });
  };
  group('Ham', MINABLE);
  group('İşlenmiş', PRODUCTS);
  const all = total(stock as never);
  rows.push({ label: 'Katı depo', value: `${nf(all)} / ${nf(cap)} t`, warn: all > cap });
  return { chip: `${compact(all)} t`, warn: all > cap, rows, empty: null };
}

export function foodSummary(state: GameState, st: PoliticalState, scope: Scope, bodyId: Id): ResSummary {
  const g = gather(state, st, scope, bodyId);
  if (!g.cols.length) return { chip: '—', warn: false, rows: [], empty: emptyText(state, scope, bodyId) };
  let food = 0;
  let cap = 0;
  let farm = 0;
  let ranch = 0;
  let wild = 0;
  let use = 0;
  let liquid = 0;
  let lcap = 0;
  let lprod = 0;
  let luse = 0;
  let tankLost = 0;
  const profiles = new Set<string>();
  const solvent = designOf(state, st.id).solvent as Fluid;
  for (const { col, f } of g.cols) {
    food += col.food;
    cap += f.foodCap;
    farm += f.foodFarm - f.foodRanch;
    ranch += f.foodRanch;
    wild += f.foodWild;
    use += f.foodUse;
    liquid += solventT(col);
    lcap += f.liquidCap;
    lprod += f.liquidProd;
    luse += f.liquidUse;
    const body = state.bodies.find((b) => b.id === col.bodyId)!;
    const led = fluidLedger(body, st.id, col, solvent, f);
    tankLost += led.tankLostT;
    profiles.add(PROFILE_LABEL[led.profile]);
  }
  const d = designOf(state, st.id);
  // Only the categories this species really has (F4.1-01 food functions).
  const rows: Row[] = [{ label: 'Besin stoğu', value: `${nf(food)} / ${nf(cap)}` }];
  const farmLabel = d.metabolism === 'phototroph' ? 'Işık bahçeleri' : d.metabolism === 'chemotroph' ? 'Mineral havuzları' : d.diet === 'carnivore' ? 'Otlak / açık su kafesleri' : d.diet === 'herbivore' ? 'Ekili tarlalar' : 'Karma çiftlikler';
  if (farm) rows.push({ label: farmLabel, value: `+${nf(farm)}/sa` });
  if (ranch) rows.push({ label: 'Kapalı yetiştirme', value: `+${nf(ranch)}/sa` });
  if (wild) rows.push({ label: 'Yabani hasat', value: `+${nf(wild)}/sa` });
  rows.push({ label: 'Tüketim', value: `−${nf(use)}/sa` });
  rows.push({ label: 'Net', value: `${signed(farm + ranch + wild - use)}/sa`, warn: farm + ranch + wild < use });
  rows.push({ label: `${FLUID_SPEC[solvent].label} (yaşam sıvısı)`, value: `${nf(liquid)} / ${nf(lcap)} t`, head: true });
  rows.push({ label: 'Sıvı net', value: `${signed(lprod - luse)} t/sa`, warn: lprod < luse });
  rows.push({ label: 'Tank sınıfı', value: [...profiles].join(' / ') || '—' });
  if (tankLost) rows.push({ label: 'Tank hasarı', value: `−${nf(tankLost)} t`, warn: true });
  return { chip: compact(food), warn: farm + ranch + wild < use || lprod < luse, rows, empty: null };
}

export function peopleSummary(state: GameState, st: PoliticalState, scope: Scope, bodyId: Id): ResSummary {
  const g = gather(state, st, scope, bodyId);
  if (!g.cols.length) return { chip: '—', warn: false, rows: [], empty: emptyText(state, scope, bodyId) };
  let pop = 0;
  let wf = 0;
  let idle = 0;
  let housing = 0;
  let health = 0;
  let welfare = 0;
  const jobs = { food: 0, service: 0, mining: 0, industry: 0, build: 0, science: 0 };
  for (const { col, f } of g.cols) {
    pop += f.population;
    wf += f.workforce;
    idle += f.idle;
    housing += f.housing;
    health += col.health * f.population;
    welfare += col.welfare * f.population;
    for (const j of Object.keys(jobs) as (keyof typeof jobs)[]) jobs[j] += col.jobs[j];
  }
  const avg = (v: number) => (pop ? Math.round(v / pop / 10) : 0);
  const rows: Row[] = [
    { label: 'Nüfus', value: nf(pop) },
    { label: 'Konut kapasitesi', value: nf(housing), warn: pop > housing },
    { label: 'Sağlık', value: `%${avg(health)}`, warn: avg(health) < 90 },
    { label: 'Refah', value: `%${avg(welfare)}`, warn: avg(welfare) < 40 },
    { label: 'İş gücü', value: nf(wf) },
    { label: 'Besin · enerji/hizmet · maden · sanayi · inşa · bilim', value: `${compact(jobs.food)} · ${compact(jobs.service)} · ${compact(jobs.mining)} · ${compact(jobs.industry)} · ${compact(jobs.build)} · ${compact(jobs.science)}` },
    { label: 'Boşta', value: nf(idle) },
  ];
  return { chip: pop.toLocaleString('tr-TR'), warn: avg(health) < 90 || avg(welfare) < 40, rows, empty: null };
}

export function summary(kind: ResKind, state: GameState, st: PoliticalState, scope: Scope, bodyId: Id): ResSummary {
  if (kind === 'energy') return energySummary(state, st, scope, bodyId);
  if (kind === 'materials') return materialsSummary(state, st, scope, bodyId);
  if (kind === 'food') return foodSummary(state, st, scope, bodyId);
  if (kind === 'science') return scienceSummary(state, st);
  return peopleSummary(state, st, scope, bodyId);
}

export const PRODUCT_SET: ReadonlySet<Material> = new Set(PRODUCTS);

/**
 * F5.0-05 science: the three shared pools (state-wide: points are spent across
 * colonies), their production per hour now and the active projects with ETA.
 */
function scienceSummary(state: GameState, st: PoliticalState): ResSummary {
  const rs = st.research;
  if (!rs) return { chip: '—', warn: false, rows: [], empty: 'Bu dünyada araştırma sistemi yok (klasik kip).' };
  const rate = scienceRate(state, st);
  const rows: Row[] = SCIENCE_POOLS.map((p) => ({ label: `${POOL_LABEL[p]} bilim`, value: `${nf(rs.pool[p])} (+${nf(rate[p])}/gün)` }));
  rows.push({ label: 'Aktif projeler', value: `${rs.projects.length}/3`, head: true });
  for (const x of rs.projects) {
    const eta = etaHours(rs, x.tech, rate);
    rows.push({ label: TECH.get(x.tech)!.name, value: x.paused ? 'duraklatıldı' : eta === null ? 'puan üretimi yok' : `≈ ${eta} sa`, warn: !x.paused && eta === null });
  }
  if (!rs.projects.length) rows.push({ label: 'Proje yok', value: 'Araştırma panelinden başlatın', warn: true });
  const totalPts = rs.pool.bio + rs.pool.tech + rs.pool.space;
  return { chip: compact(totalPts), warn: rs.projects.length === 0, rows, empty: null };
}
