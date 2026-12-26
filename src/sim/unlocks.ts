/**
 * BİLİM-1 (DEC-0117): what each technology really opens, read from the catalogues that ask for it (buildings, recipes,
 * vehicle parts, equipment, brines, hull widths) and from the rules listed in ABILITIES. Nothing here decides anything: the
 * panel shows it and the tests demand that every researchable technology opens at least one thing, and that nothing else
 * than this list depends on a technology.
 */
import { BRINE, ENV, ENV_IDS } from './environs';
import { FITS } from './fits';
import { WIDTH_LABEL, WIDTH_TECH } from './macro';
import { ORNAMENT, ORNAMENTS } from './pieces';
import { PROCESSES } from './processes';
import { BUILDING_TECH, TECHS } from './research';
import { PARTS, VEHICLE_TECH } from './vehicles';
import { RARE_RESOURCES, type BuildingType, type FitId, type Material, type Resource } from './types';

export type Unlock =
  | { kind: 'building'; building: BuildingType }
  | { kind: 'fit'; fit: FitId; name: string }
  | { kind: 'recipe'; process: string; out: Material; name: string }
  | { kind: 'part'; part: string; name: string; style: 'mechanical' | 'biological' | null }
  | { kind: 'ore'; res: Resource }
  | { kind: 'source'; env: string; name: string }
  | { kind: 'hull'; width: number; name: string }
  | { kind: 'ability'; id: Ability; name: string };

/** Things a state can do only with a technology that are no part, recipe or building; `rule`: where the simulation asks. */
export const ABILITIES = {
  dig: { tech: 'B_UNDERGROUND', name: 'Yeraltı yuvası kazma', rule: 'economy.excavatePreview' },
  seaDig: { tech: 'B_SUBSEA_BUILD', name: 'Deniz tabanının altında galeri', rule: 'economy.digBlock' },
  deepScan: { tech: 'B_DEEP_SURVEY', name: 'Derin tarama emri', rule: 'economy.deepScanLock' },
  fullDepth: { tech: 'C_INSTRUMENTS', name: '1.200 m altını okuyan tarama', rule: 'economy.fullDepth' },
  measure: { tech: 'B_GEO_SURVEY', name: 'Ölçülmüş yatak ve bileşen değerleri', rule: 'knowledge.depositKnowledge' },
  landLife: { tech: 'A_LAND_LIFE', name: 'Karada kapalı yerleşim (sucul tür)', rule: 'research.canCrossBuild' },
  aquaLife: { tech: 'A_AQUA_LIFE', name: 'Deniz tabanında basınçlı yerleşim (kara türü)', rule: 'research.canCrossBuild' },
  orbits: { tech: 'C_CELESTIAL', name: 'Yörünge belirleme ve sürekli takip', rule: 'sky.observeHour' },
  spectra: { tech: 'C_ASTRONOMY', name: 'Cisimleri uzaktan tanıma', rule: 'sky.nextStep' },
  vehicles: { tech: VEHICLE_TECH, name: 'Araç tasarımı ve üretimi', rule: 'vehicles.designIssues' },
  grown: { tech: 'A_BIOMASS', name: 'Yetiştirilen araçlar ve endüstriyel biyokütle', rule: 'vehicles.designIssues' },
  aircraft: { tech: 'C_FLIGHT', name: 'Uçak sınıfı', rule: 'vehicles.designIssues' },
  probeOrbit: { tech: 'C_ORBIT', name: 'Sonda yörünge manevraları', rule: 'orbitOrders.orbitDecision' },
} as const;
export type Ability = keyof typeof ABILITIES;

const LIST = new Map<string, Unlock[]>(TECHS.map((t) => [t.id, []]));
const put = (tech: string | null | undefined, u: Unlock): void => {
  if (!tech) return;
  const l = LIST.get(tech);
  if (!l) throw new Error(`unlock of an unknown technology ${tech}`);
  l.push(u);
};
for (const [b, t] of Object.entries(BUILDING_TECH)) put(t, { kind: 'building', building: b as BuildingType });
for (const f of FITS) put(f.tech, { kind: 'fit', fit: f.id, name: f.name });
for (const [w, t] of Object.entries(WIDTH_TECH)) put(t, { kind: 'hull', width: Number(w), name: `${WIDTH_LABEL[Number(w)]} kompleks gövdesi (${w} yuva)` });
for (const [k, a] of Object.entries(ABILITIES)) put(a.tech, { kind: 'ability', id: k as Ability, name: a.name });
for (const r of RARE_RESOURCES) put('B_RARE', { kind: 'ore', res: r });
for (const id of ENV_IDS) put(BRINE[id]?.tech, { kind: 'source', env: id, name: ENV[id].name });
for (const p of PROCESSES) put(p.tech, { kind: 'recipe', process: p.id, out: p.out, name: p.name });
for (const p of PARTS) put(p.tech, { kind: 'part', part: p.id, name: p.name, style: p.style });
for (const o of ORNAMENTS) put(o.tech, { kind: 'part', part: o.id, name: ORNAMENT.get(o.id)!.name, style: o.style });

/** Everything a technology opens (empty only for those of later packages). */
export const unlocksOf = (tech: string): readonly Unlock[] => LIST.get(tech) ?? [];
