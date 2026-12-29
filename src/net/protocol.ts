/**
 * Command/snapshot boundary between an authoritative host and clients (F0-08).
 * All messages cross the transport as JSON strings, so no object is shared.
 */
import type { Envelope, Command } from '../sim/commands';
import type { RemoteReading } from '../sim/sky';
import type { Speed } from '../sim/constants';
import type { Body, Camp, GameState, Id, PoliticalState, Sector, SpeciesRecord, Unit, VehicleData, VehicleLook } from '../sim/types';

/**
 * 2 since F1.0: schema-2 sectors and hidden underground fields.
 * 3 since F2.0-01: schema-3 bodies carry a spin direction.
 * 4 since F2.0-03: species (other states' designs hidden) and climates.
 * 5 since F2.1-01/06: schema-5 state (species v2, flora, life economy,
 * exploration); sectors carry `known` and unexplored sectors are fogged.
 * 6 since F3.0: schema-6 state (colony ledger, labour/harvest commands,
 * sector fauna and soil, fogged like flora).
 * 9 since F5.0: schema-9 state (research; other states' research hidden), one
 * knowledge contract for deposits (unanalysed deposits unknown, analysed ones
 * an estimate, exact only with measuring research).
 * 10 since F5.1/F6.0: explicit allowlist view (DEC-0037): bodies the viewer
 * has not explored are not in `bodies` but in `sky` with level-limited fields
 * (hidden bodies absent); other states' occupants only in live sight; land
 * elevation of unmapped sectors unknown; schema-10 state.
 * 13 since KOMPLEKS-3: sectors carry the viewer's anonymous ore signals (`signal`), units the side they face.
 * 14 since ENDÜSTRİ-1: five more resource ids; veins carry their ore as finely as the viewer has read it.
 * 15 since ENDÜSTRİ-2: new building and material ids, recipe and collector commands; geological traits of a body only for
 * viewers who live on it; what a foreign collector works on stays hidden.
 * 16 since ENDÜSTRİ-2.1: final orders and automation modes (part of the colony, so only its owner sees them).
 * 18 since ARAÇ-TASARIM-2: design commands may also carry forms, further pieces and `draft`; places reach the drive and power slots.
 * 17 since ARAÇ-TASARIM-1: design commands may carry material classes, places and a template; the host computes every figure.
 * Of a foreign vehicle the shape is shown, never its materials or their quality.
 * 20 since LOJİSTİK-1: a colony's material lies in stores and loads (part of the colony, so only its owner sees them, like the
 * mark of its centre tile). A client of another version is refused at the door.
 * 25 since UZAY-ARAÇ-1: `space` orders (build, move, load, launch, scrap) and orbit missions of several burns; a colony has a
 * yard in place of one probe order; a foreign spacecraft is a shape without name, plan, hold or stores.
 * 26 since UZAY-ARAÇ-1.1: what a state is looking at from afar (`mapping`) and what it remembers of foreign buildings
 * (`sites`) are its own; a mission order may say that people go without a way back (`risk`).
 * 27 since ASTEROİT-1: small bodies may have a family; craft hold on, scan, drill and unload (`mine`), a state orders whole mining
 * trips (`runs`, its own business); a mission near a small body may have no burn of its own.
 * 28 since KOLONİ-1: `settle` orders and settlement trips (own business, like mining trips); the camp of a tile: in full for its
 * owner, for others in live sight only that a camp stands there and of what kind.
 * 29 since KOLONİ-1.1: the liquid of a colony has kilograms beside its tonnes, and craft weigh their people and stores: another
 * version would reckon another flight.
 */
export const PROTOCOL_VERSION = 29;

export type Role = 'admin' | 'player';

/** A political state as seen by a viewer: other states' stocks are hidden. */
export type StateView = Omit<PoliticalState, 'stock' | 'life' | 'known' | 'assayed' | 'research' | 'mapped' | 'mapping' | 'sky' | 'seen' | 'sites' | 'deep' | 'deepest' | 'sounded' | 'found'> & Partial<Pick<PoliticalState, 'mapped' | 'mapping' | 'sky' | 'seen' | 'sites' | 'deep' | 'deepest' | 'sounded' | 'found'>> & { stock: PoliticalState['stock'] | null; life: PoliticalState['life'] | null; known: PoliticalState['known'] | null; assayed: PoliticalState['assayed'] | null; research: PoliticalState['research'] | null };

/**
 * Sector fields only the sector's owner may see (F1.0-03 knowledge boundary):
 * buried deposits and their depth (discovery is F3-03) and underground
 * excavations/occupancy. For everyone else they are null ("unknown"), never
 * a fake value.
 */
export const HIDDEN_SECTOR_FIELDS = ['underground', 'undergroundDepthM', 'excavatedSlots', 'undergroundBuildings'] as const;
export type HiddenSectorField = (typeof HIDDEN_SECTOR_FIELDS)[number];
/**
 * Fields of a sector the viewer has not explored (F2.1-06, only for states
 * with a knowledge map): its resources, flora, occupants and buildings are
 * unknown (null; fauna and soil since F3.0); the depth of an unexplored seabed is unknown too
 * (elevationM null). F5.1-01: land elevation is known only where the sector is
 * explored or mapped (start map, tracked-body mapping); otherwise null too.
 * Other states' owner/population/buildings/damage are visible only in live
 * sight (sim/sight.ts), even in explored sectors.
 */
export const FOG_SECTOR_FIELDS = ['surface', 'flora', 'fauna', 'soil', 'owner', 'population', 'buildings', 'damage'] as const;
export type FogSectorField = (typeof FOG_SECTOR_FIELDS)[number];
/**
 * KOMPLEKS-3 (KI-0069): what the viewer's own look or scan answered without naming it: the class (1 trace, 2 moderate,
 * 3 strong) of an unsampled surface, and of what lies below the reach of the viewer's own deep scan. Never a type,
 * an amount, a depth or a neighbour's scan; absent where there is no such signal.
 */
export interface OreSignal {
  surface?: 1 | 2 | 3;
  below?: 1 | 2 | 3;
}
export type SectorView = { signal?: OreSignal; camp?: Pick<Camp, 'part' | 'n'> & Partial<Camp> } & Omit<Sector, 'camp' | HiddenSectorField | FogSectorField | 'elevationM'> & { [K in HiddenSectorField | FogSectorField]: Sector[K] | null } & { elevationM: number | null; known: boolean };
export type BodyView = Omit<Body, 'sectors'> & { sectors: SectorView[] };

/**
 * F5.1-01: a body the viewer has not explored, as an explicit allowlist (no
 * spread of the authoritative body). Level 0 bodies are not sent at all.
 *   1 silhouette: rough position and size only (kind and name unknown).
 *   2 detected:   + name, kind, rough atmosphere class; position and size
 *                 two significant digits; parent body; no orbit elements.
 *   3 tracked:    + measured orbit, rotation, spin, exact radius, sector count
 *                 and the geography of mapped sectors (land/liquid, land
 *                 elevation); never deposits, life or colonies.
 */
export interface SkyBodyView {
  id: Id;
  level: 1 | 2 | 3;
  kind: Body['kind'] | null;
  name: string | null;
  /** Position (km) at the snapshot tick, rounded (2 significant digits below level 3). */
  x: number;
  y: number;
  radiusKm: number;
  parentId: Id | null;
  atmosphere: string | null;
  orbit: Body['orbit'];
  rotationPeriodS: number | null;
  rotation0: number | null;
  spin: Body['spin'] | null;
  sectorCount: number | null;
  /** BİLİM-2: tick of the last look at it; how sure its place is (permille); its distance from the centre while the orbit is still an estimate. */
  seen: number | null;
  uncertainty: number;
  estimateKm: number | null;
  /** What the spectrograph told (rough classes; null: not read yet). */
  read: RemoteReading | null;
  mapped: { index: number; liquid: boolean; elevationM: number | null }[];
}

/** What a client may know. The RNG state is never sent (it would reveal future events). */
/**
 * Species of other states are unknown until contact (first contact is
 * GEN-DIP-01, later); so is the biochemistry of life on worlds where the
 * viewer has no presence. Physical climate data stays visible (KI-0016: no
 * astronomy fog yet).
 */
/** F6.0: another state's vehicle shows only its appearance (no fuel, task, condition or blueprint). */
export type ForeignVehicleView = { look: VehicleLook };
export type UnitView = Omit<Unit, 'vehicle' | 'craft'> & { craft?: Unit['craft'] | ForeignVehicleView; vehicle?: VehicleData | ForeignVehicleView };
export type ViewState = Omit<GameState, 'states' | 'rng' | 'bodies' | 'species' | 'units'> & { units: UnitView[]; bodies: BodyView[]; sky: SkyBodyView[]; states: StateView[]; species: (SpeciesRecord | null)[]; viewer: Id };

export interface Snapshot {
  tick: number;
  speed: Speed;
  /** SHA-256 of the canonical view, so the client can verify what it received. */
  viewHash: string;
  view: ViewState;
}

export type ClientMessage =
  | { t: 'hello'; protocol: number; stateId: Id }
  | { t: 'command'; clientSeq: number; cmd: Command }
  | { t: 'setSpeed'; clientSeq: number; speed: number }
  | { t: 'resync' };

export type HostMessage =
  | { t: 'welcome'; stateId: Id; role: Role; snapshot: Snapshot }
  | { t: 'snapshot'; snapshot: Snapshot }
  | { t: 'ack'; clientSeq: number; applyTick: number }
  | { t: 'applied'; clientSeq: number; tick: number }
  | { t: 'reject'; clientSeq: number | null; reason: string }
  | { t: 'speed'; speed: Speed; by: Id }
  | { t: 'error'; reason: string };

export type { Envelope };
