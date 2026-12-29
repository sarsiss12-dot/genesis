/**
 * Viewer-specific projection of the authoritative state (fog/security boundary).
 *
 * F5.1-01 (DEC-0037): bodies are projected through explicit allowlists, never
 * by spreading the authoritative body and nulling fields afterwards:
 *   - bodies the viewer knows (the star, explored bodies, classic worlds) are
 *     in `bodies`, sector by sector under the knowledge contract;
 *   - detected but unexplored bodies (sky levels 1–3) are in `sky` with only
 *     the fields their level allows (protocol SkyBodyView);
 *   - hidden bodies (level 0) are not sent at all: no id, slot or count.
 * Persistent map, live sight and last-seen records are kept apart (sim/sight).
 */
import { canonicalHash } from '../sim/canonical';
import type { Body, GameState, Id, PoliticalState, Resource, Sector, SkyEntry, Unit, VehicleLook } from '../sim/types';
import { depthBand } from '../sim/geology';
import { hasTech } from '../sim/researchState';
import { buriedRead } from '../sim/veins';
import { depositKnowledge, mapsFn, oreKnowledge, projectedDeposits } from '../sim/knowledge';
import { FOG_SECTOR_FIELDS, HIDDEN_SECTOR_FIELDS, type BodyView, type SectorView, type SkyBodyView, type StateView, type UnitView, type ViewState } from './protocol';
import { isKnown } from '../sim/explore';
import { heapView } from '../sim/tailings';
import { bodyPosition, bodyPositions, timeAt } from '../sim/orbit';
import { remoteReading, roughAtmosphere, skyLevel, uncertainty } from '../sim/sky';
import { sightFn } from '../sim/sight';
import { roundSig } from '../sim/knowledge';

/** Fields of a sector copied as they are (everything else is decided field by field). */
function sectorView(s: Sector): SectorView {
  return {
    index: s.index,
    elevationM: s.elevationM,
    ...(s.form !== undefined ? { form: s.form } : {}),
    owner: s.owner,
    ...(s.outpost ? { outpost: true as const } : {}),
    population: s.population,
    buildings: { ...s.buildings },
    damage: s.damage,
    surface: { ...s.surface },
    underground: { ...s.underground },
    undergroundDepthM: s.undergroundDepthM,
    excavatedSlots: s.excavatedSlots,
    undergroundBuildings: { ...s.undergroundBuildings },
    flora: s.flora,
    fauna: s.fauna,
    soil: s.soil,
    known: true,
  };
}

function hideSector(s: SectorView): SectorView {
  for (const k of HIDDEN_SECTOR_FIELDS) (s as Record<string, unknown>)[k] = null;
  return s;
}

/** Unexplored sector: contents unknown; relief only if mapped (land) — never the seabed depth. */
function fogSector(s: SectorView, seaLevelM: number, mapped: boolean): SectorView {
  for (const k of FOG_SECTOR_FIELDS) (s as Record<string, unknown>)[k] = null;
  delete s.outpost;
  delete s.signal;
  if (s.elevationM !== null && (!mapped || s.elevationM < seaLevelM)) s.elevationM = null;
  // TERRAIN-1: a landform is as unknown as the height it belongs to.
  if (s.elevationM === null) delete s.form;
  s.known = false;
  return s;
}

/** Explored sector out of live sight: terrain stays, other states' occupants are unknown. */
function unseenOccupants(s: SectorView): void {
  s.owner = null;
  delete s.outpost;
  s.population = null;
  s.buildings = null;
  s.damage = null;
}

/** Projection of a body the viewer has detected but not explored (allowlist, see SkyBodyView). */
function skyView(b: Body, level: 1 | 2 | 3, pos: { x: number; y: number }, mapped: readonly number[] | undefined, e: SkyEntry | undefined, parentKnown: boolean): SkyBodyView {
  const exact = level >= 3;
  const r = (v: number) => (exact ? v : roundSig(v, 2));
  return {
    id: b.id,
    level,
    kind: level >= 2 ? b.kind : null,
    name: level >= 2 ? b.name : null,
    x: r(pos.x),
    y: r(pos.y),
    radiusKm: level === 1 ? roundSig(b.radiusKm, 1) : r(b.radiusKm),
    // BİLİM-2: a moon may be found before the planet it goes round: the id of an unknown body is not said.
    parentId: level >= 2 && parentKnown ? (b.orbit?.parentId ?? null) : null,
    atmosphere: level >= 2 && b.surfaceKind === 'rocky' ? roughAtmosphere(b) : null,
    orbit: exact && b.orbit && parentKnown ? { ...b.orbit } : null,
    rotationPeriodS: exact ? b.rotationPeriodS : null,
    rotation0: exact ? b.rotation0 : null,
    spin: exact ? b.spin : null,
    sectorCount: exact ? b.sectors.length : null,
    seen: e?.seen ?? null,
    uncertainty: uncertainty(e ?? { level, progress: 0 }),
    estimateKm: level === 2 && e?.since !== undefined && b.orbit ? roundSig(b.orbit.radiusKm, 2) : null,
    read: exact && e?.read ? remoteReading(b) : null,
    mapped: exact
      ? (mapped ?? []).map((i) => {
          const s = b.sectors[i]!;
          const liquid = s.elevationM < b.seaLevelM;
          return { index: i, liquid, elevationM: liquid ? null : s.elevationM };
        })
      : [],
  };
}

export function projectState(state: GameState, viewer: Id): ViewState {
  const { rng: _rng, states, bodies, species, units, ...rest } = state;
  const me = states.find((s) => s.id === viewer);
  const mine = me?.speciesIndex ?? -1;
  const ownHome = species[mine]?.homeBodyId ?? -1;
  // F2.1-06: on bodies the viewer explores, unexplored sectors are fogged.
  // F5.0-07: with celestial knowledge (new games) every body is fogged outside explored sectors.
  const fogged = (bodyId: Id) => !!me?.known && (!!me.sky || String(bodyId) in me.known);
  const known = (bodyId: Id, sector: number) => !me || isKnown(me, bodyId, sector) || !fogged(bodyId);
  const maps = mapsFn(state, viewer);
  const sight = sightFn(state, viewer);
  const pos = me?.sky ? bodyPositions(bodies, timeAt(state.tick)) : null;
  const outBodies: BodyView[] = [];
  const outSky: SkyBodyView[] = [];
  for (const b of bodies) {
    const lv = skyLevel(me, b);
    if (lv === 0) continue;
    if (lv < 4) {
      // BİLİM-2: where a body went since it was last looked at is unknown until its orbit is measured.
      const e = me?.sky?.[String(b.id)];
      const parent = b.orbit?.parentId == null ? undefined : bodies.find((q) => q.id === b.orbit!.parentId);
      const at = lv === 2 && e?.seen !== undefined && e.seen !== state.tick ? bodyPosition(state, b.id, timeAt(e.seen)) : pos!.get(b.id)!;
      outSky.push(skyView(b, lv as 1 | 2 | 3, at, me?.mapped?.[String(b.id)], e, parent === undefined || !me || skyLevel(me, parent) > 0));
      continue;
    }
    const present = b.id === ownHome || b.sectors.some((s) => s.owner === viewer);
    const climate = b.climate && !present ? { ...structuredClone(b.climate), life: null } : structuredClone(b.climate);
    const { sectors, craters, orbit, veins, ...plain } = b;
    // F5.1-04: a vein is sent only with the members whose deposits the viewer has analysed.
    const seenVeins = (veins ?? [])
      .map((v) => {
        const seen = v.sectors.map((i) => {
          const k = known(b.id, i) ? depositKnowledge(state, viewer, b, b.sectors[i]!, v.layer) : null;
          return !!k && ['analysed', 'measured'].includes(k.level) && (v.layer === 'surface' || !me || buriedRead(me, b, i, v.resource));
        });
        // KOMPLEKS-2.1: the shape too only of those members; its depth as finely as the viewer's knowledge allows.
        const fine = !me?.assayed || hasTech(me, 'B_GEO_SURVEY');
        const form = v.form && { ...v.form, ...(fine ? {} : depthBand(v.form)), s: v.form.s.filter((_, k) => seen[k]) };
        // ENDÜSTRİ-1: the rock as the viewer reads it; components not told apart yet, and what others dug, stay here.
        const { ore: _ore, dug: _dug, ...rest } = v;
        const k = me ? oreKnowledge(state, viewer, b, v) : null;
        const ore = me ? k && { g: k.g, ...(k.parts?.length ? { with: k.parts.map((p) => [p.resource, p.share] as [Resource, number]) } : {}) } : null;
        return { ...rest, ...(ore ? { ore } : {}), sectors: v.sectors.filter((_, k) => seen[k]), ...(form ? { form } : {}) };
      })
      .filter((v) => v.sectors.length > 0);
    // ENDÜSTRİ-2: the traits of the ground are read by those who live on it (they hint at what lies deeper).
    if (!present) delete plain.traits;
    outBodies.push({
      ...plain,
      ...(seenVeins.length ? { veins: seenVeins } : {}),
      orbit: orbit ? { ...orbit } : null,
      craters: craters.map((c) => ({ ...c })),
      climate,
      sectors: sectors.map((s) => {
        const v = sectorView(s);
        if (s.owner !== viewer) hideSector(v);
        else {
          if (s.deepFits) v.deepFits = { ...s.deepFits };
          if (s.deepTarget) v.deepTarget = { ...s.deepTarget };
          // ENDÜSTRİ-2B: a heap and its dissolved salts are the owner's; what lies in the heap only as far as the state can tell it apart.
          if (s.heap) {
            const h = me ? heapView(me, s.heap) : s.heap;
            v.heap = { t: h.t, ...(h.back ? { back: h.back } : {}), ...(h.parts ? { parts: { ...h.parts } } : {}) };
          }
          if (s.drawn) v.drawn = { ...s.drawn };
          if (s.centre) v.centre = true;
          if (s.camp) v.camp = { ...s.camp };
        }
        // F5.0-02: deposits follow the single knowledge contract (unanalysed: unknown; analysed: estimate; measured: exact).
        if (me?.assayed) {
          const top = depositKnowledge(state, viewer, b, s, 'surface');
          v.surface = projectedDeposits(top);
          // K2-1: the scanned underground is the scanner's own knowledge, whoever owns the ground.
          const deep = depositKnowledge(state, viewer, b, s, 'underground');
          v.underground = projectedDeposits(deep);
          if (v.underground) v.undergroundDepthM = s.undergroundDepthM;
          // KOMPLEKS-3: the anonymous answers travel as classes only (the contract gives them, not the ground).
          const below = deep.below ?? (deep.signal || undefined);
          if (top.signal || below) v.signal = { ...(top.signal ? { surface: top.signal } : {}), ...(below ? { below } : {}) };
        }
        if (!known(b.id, s.index)) return fogSector(v, b.seaLevelM, maps(b.id, s.index));
        // KOLONİ-1: a foreign camp in plain sight: that it stands there, never its power, stores or what it digs.
        if (s.camp && s.owner !== viewer && sight.live(b.id, s.index)) v.camp = { part: s.camp.part, n: s.camp.n };
        if (s.owner !== viewer && !sight.live(b.id, s.index)) unseenOccupants(v);
        // KOMPLEKS-1: complexes travel with visible buildings only; what a foreign state switched off is its own business.
        else if (s.macro) {
          v.macro = structuredClone(s.macro);
          // Which modules run and what the mines work on is the owner's own business.
          if (s.owner !== viewer)
            for (const c of v.macro) {
              delete c.target;
              delete c.collect;
              // BİLİM-1: equipment tells what a rival has researched.
              for (const m of c.modules) {
                delete m.off;
                delete m.fits;
              }
            }
        }
        return v;
      }),
    });
  }
  return {
    ...structuredClone(rest),
    // KOMPLEKS-2.1: whoever knows the seed can grow the same world and read its deposits: it stays with the host.
    config: { ...structuredClone(rest.config), seed: '' },
    // ASTEROİT-1: the next free id counts what the viewer has not found.
    nextId: 0,
    viewer,
    units: units.filter((u) => sight.unit(u)).map((u) => unitView(u, viewer)),
    species: species.map((sp, i) => (i === mine ? structuredClone(sp) : null)),
    bodies: outBodies,
    sky: outSky,
    states: states.map((s) => (s.id === viewer ? ownState(structuredClone(s)) : hideState(structuredClone(s)))),
  };
}
/** BİLİM-2: that something is being looked for in the sky says which body is there: a hidden one stays out of its own state's copy too. */
function ownState(s: PoliticalState): StateView {
  if (s.sky) s.sky = Object.fromEntries(Object.entries(s.sky).filter(([, e]) => e.level > 0));
  return s as StateView;
}

/**
 * The part of a view that every viewer must agree on (private and
 * viewer-dependent fields removed; unit visibility depends on sight, so units
 * are left out). F5.1-01: only the star is common; every other body depends on
 * the viewer's celestial and surface knowledge.
 */
export function publicPart(view: ViewState): Omit<ViewState, 'viewer'> {
  const { viewer: _viewer, ...rest } = structuredClone(view);
  return {
    ...rest,
    units: [],
    bodies: rest.bodies.filter((b) => b.kind === 'star'),
    sky: [],
    states: rest.states.map((s) => hideState(s)),
    species: rest.species.map(() => null),
  };
}

export function viewHash(view: ViewState): string {
  return canonicalHash(view);
}

/** ARAÇ-TASARIM-1: what a body is made of and how good it came out tells of deposits and technology; only its shape is seen. */
function foreignLook(l: VehicleLook): VehicleLook {
  return structuredClone({ cls: l.cls, style: l.style, parts: l.parts, seed: l.seed, ...(l.place ? { place: l.place } : {}), ...(l.forms ? { forms: l.forms } : {}), ...(l.pieces ? { pieces: l.pieces.map(({ mat: _m, sym: _s, ...p }) => p) } : {}), ...(l.art ? { art: l.art } : {}) });
}
/** F6.0: a foreign vehicle is projected through an allowlist: position and appearance only. */
function unitView(u: Unit, viewer: Id): UnitView {
  const { vehicle, spaceflight, craft, ...rest } = u;
  const out: UnitView = structuredClone(rest);
  if (spaceflight && u.owner === viewer) out.spaceflight = structuredClone(spaceflight);
  // A foreign craft is a shape in the sky: no name, revision, hold or tanks.
  if (craft) out.craft = u.owner === viewer ? structuredClone(craft) : { look: foreignLook(craft.look) };
  if (vehicle) out.vehicle = u.owner === viewer ? structuredClone(vehicle) : { look: foreignLook(vehicle.look) };
  if (u.owner !== viewer && (u.kind === 'vehicle' || spaceflight)) {
    out.stallReason = null;
    out.explore = false;
    out.surveyEnd = -1;
    out.targetAngle = null;
  }
  // K2-1: what a foreign unit is about to analyse is its owner's business.
  if (u.owner !== viewer) {
    delete out.surveyAt;
    delete out.surveyDeep;
    delete out.autoSurvey;
  }
  return out;
}

/** Another state's private knowledge and economy are hidden (F5.0: research and the start map; F5.1: last-seen records). */
function hideState<T extends { mapped?: unknown; sky?: unknown; seen?: unknown }>(s: T): StateView {
  const { mapped: _mapped, mapping: _mapping, sky: _sky, skyPlan: _skyPlan, seen: _seen, sites: _sites, vehicles: _vehicles, deep: _deep, deepest: _deepest, sounded: _sounded, found: _found, runs: _runs, voyages: _voyages, ...rest } = s as T & { skyPlan?: unknown; mapping?: unknown; sites?: unknown; vehicles?: unknown; deep?: unknown; deepest?: unknown; sounded?: unknown; found?: unknown; runs?: unknown; voyages?: unknown };
  return { ...rest, stock: null, life: null, known: null, assayed: null, research: null } as unknown as StateView;
}
