/** Transient events emitted by a tick (not part of the hashed state). */
import type { BuildingType, Id, Material, MaterialMap, OrderKind, Resource, SciencePoints, SciencePool } from './types';

export type TickEvent =
  | { type: 'commandRejected'; issuer: Id | 'host' | null; commandType: string; reason: string }
  | { type: 'commandApplied'; issuer: Id | 'host'; commandType: string }
  | { type: 'unitArrived'; unitId: Id }
  | { type: 'unitStalled'; unitId: Id; reason: string }
  | { type: 'meteorSpawned'; meteorId: Id }
  | { type: 'meteorDespawned'; meteorId: Id }
  | { type: 'shortage'; stateId: Id; bodyId: Id; food: boolean; liquid: boolean }
  | { type: 'lifeCrisis'; stateId: Id; bodyId: Id; kind: 'violence' | 'prevented'; lost: number }
  | { type: 'ecologyWarning'; stateId: Id; bodyId: Id; sectors: number }
  | { type: 'colonyLost'; stateId: Id; bodyId: Id; food: number; liquid: number; materials: MaterialMap }
  /** K2-1: an analysis finished; `fresh`: resources this state identified for the first time. */
  | { type: 'surveyDone'; stateId: Id; unitId: Id; bodyId: Id; sector: number; layer: 'surface' | 'underground'; fresh: Resource[] }
  | { type: 'exploreDone'; unitId: Id; reason: string }
  /** F6.3-03: scout team trained / ready / cancelled / disbanded (people reserved or returned). */
  | { type: 'scoutTeam'; stateId: Id; op: 'train' | 'ready' | 'cancel' | 'disband'; people: number; unitId?: Id }
  /** F6.0: a vehicle left its workshop / growth vat (or a retrofit finished). */
  | { type: 'vehicleBuilt'; stateId: Id; unitId: Id; bp: Id; rev: number; name: string; retrofit: boolean }
  /** UZAY-ARAÇ-1: a maneuver order ended, with what it really came to. */
  | { type: 'flightResult'; stateId: Id; unitId: Id; outcome: 'done' | 'missed' | 'cancelled' | 'power' | 'lost'; targetKm: number; op?: 'altitude' | 'node' | 'transfer' | 'land'; body?: Id }
  /** UZAY-ARAÇ-1 D: a craft left one body's reach for another's. */
  | { type: 'craftFrame'; stateId: Id; unitId: Id; body: Id }
  /** UZAY-ARAÇ-1: the battery or the stores of a craft run out, or nobody aboard lives. */
  | { type: 'craftAlarm'; stateId: Id; unitId: Id; alarm: 'powerLow' | 'powerOut' | 'storesLow' | 'storesOut' | 'lifeLost' }
  /** ASTEROİT-1: a craft on a small body has read the ground, filled its hold or emptied the deposit. */
  /** KOLONİ-1: a settlement or outpost: founded, a hold cleared or filled, its roof without power, its kit due for parts, its deposit empty, settlers lost on the way. */
  | { type: 'settle'; stateId: Id; what: 'founded' | 'stowed' | 'dark' | 'wearing' | 'worn' | 'empty' | 'lost'; body: Id; sector?: number; unitId?: Id; people?: number; kind?: 'home' | 'post' }
  | { type: 'craftWork'; stateId: Id; unitId: Id; body: Id; what: 'surveyed' | 'scanned' | 'full' | 'exhausted'; res?: Resource }
  /** ASTEROİT-1: a mining trip came home, the whole order is done, or its craft is lost. */
  | { type: 'voyage'; stateId: Id; voyage: Id; what: 'started' | 'done' | 'lost'; body: Id; job: 'settle' | 'post' | 'supply' | 'orbit' | 'land' }
  | { type: 'mineRun'; stateId: Id; run: Id; what: 'delivered' | 'done' | 'lost'; body: Id; t: number }
  /** ENDÜSTRİ-2.1: every unit (or tonne) of a final order is done. */
  | { type: 'finalDone'; stateId: Id; bodyId: Id; orderId: Id; kind: 'vehicle' | 'stock'; count: number; material?: Material }
  /** F6.0: fuel/power/life/route warning of a vehicle (on: raised; off: cleared). */
  | { type: 'vehicleWarning'; stateId: Id; unitId: Id; reason: string; on: boolean }
  /** K2-2: an outpost stands (the tile is owned now), or someone else owns the tile and the order ended. */
  | { type: 'claim'; stateId: Id; bodyId: Id; sector: number; won: boolean }
  | { type: 'orderDone'; stateId: Id; bodyId: Id; orderId: Id; kind: OrderKind; building: BuildingType | null; sector: number }
  | { type: 'powerWarning'; stateId: Id; bodyId: Id; on: boolean; deficitKw: number; unconnected: number; sectors: number[] }
  | { type: 'researchDone'; stateId: Id; tech: string }
  | { type: 'bodyDetected'; stateId: Id; bodyId: Id; level: 1 | 2 | 3 | 4; gain?: SciencePoints }
  | { type: 'researchReward'; stateId: Id; bodyId: Id; sector: number; pool: SciencePool; amount: number; anomaly: boolean }
  | { type: 'impact'; meteorId: Id; bodyId: Id; sector: number; kind: 'impact' | 'airburst' | 'absorbed' | 'star' };
