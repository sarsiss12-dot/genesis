/**
 * Canvas 2D renderer prototype (F0-06, DEC-0004). Reads the simulation state
 * and draws it; never mutates it.
 */
import { DEEPEST_M } from '../sim/geology';
import { clearEnvMarks, clearVeinMarks, drawEnv, drawScanned, drawVeins, type VeinView } from './veins';
import { knowsFn as simKnowsFn, mapsFn } from '../sim/knowledge';
import { bodyPositions, relativeOrbitPosition } from '../sim/orbit';
import { skyFn } from '../sim/sky';
import { complexAtSlot, footOf, MACRO_SLOTS, macroSlots } from '../sim/macro';
import { frameSightFn } from '../sim/sight';
import { BUILDING_TYPES, type ArchStyle, type Body, type BuildingType, type Colony, type ComplexFamily, type FitId, type GameState, type Id, type MacroComplex, type Sector, type SiteArt, type Unit, type WorkOrder } from '../sim/types';
import type { Biochem } from '../sim/species';
import { drawProgress, orderProgress, unitProgress, type ProgressMemo } from './progress';
import { drawCamps } from './campArt';
import { bodyActivity, type ActivityItem } from './activity';
import { drawMine, minesOf, type MineBox, type MineGeo } from './mineOverlay';
import type { MineView } from '../sim/minePreview';
import type { SkyField } from '../sim/skyField';
import { drawSky, type SkyStats } from './skyOverlay';
import { clearTraces, drawTraces, tracesOf } from './traces';
import { drawArchBuildingCached, drawOutage, drawOutpost, drawWorkOrder, formSize, type ArtOpts } from './architectureArt';
import type { ArtBase } from './baseArt';
import { drawFitted, bayX, COMPLEX_FILL, COMPLEX_TOP, drawBayWork, drawComplexCached, drawHullWork, drawRazing, type ComplexArt } from './complexArt';
import { digBlock, gridTopology } from '../sim/economy';
import { GRID_STYLE, ZONE_STYLE, type OverlayData } from './overlays';
import type { Camera } from './camera';
import type { ArtCanvas, PlanetArt } from './planetArt';
import { MAX_UNDERGROUND_SLOTS, maxUndergroundSlots, SLOT_DEPTH_M } from '../sim/constants';
import { isOcean } from '../sim/coords';
import { bodyProfile, PROFILE_MIN_PX, profileSamples, reliefScale, surfaceFactor, type Profile } from './relief';
import type { BiotaArt } from './biota';
import { knownEnv } from './planetArt';
import { ecologyOf, HABITS, plantsOf, PLANTS_PER_SECTOR } from './flora';
import { siteArt } from '../sim/sites';
import { floraFamily, hash32, isLiquidSector } from '../sim/biosphere';
import { faunaCap, WEATHER_REGION, weatherKind, type WeatherKind } from '../sim/ecology';
import { openHab } from '../sim/camps';
import { designOf } from '../sim/speciesRules';
import { FIRST_LOOK } from './spaceArt';
import { drawVehicleIcon, drawVehicleLocal } from './vehicleArt';
import { VehicleSprites } from './vehicleSprites';
import { drawSymbols, layoutSymbols, setDrawnSymbols, symbolCache, type Box, type RoleIcon, type SymbolMark } from './mapSymbols';

export type ViewLayer = 'surface' | 'underground' | 'orbit';
import { knownLayout } from './skySpot';
import { atmosphereVisualRadius, layerVisualRadius, layoutSystem, meteorView, systemDistance, speciesSwims, unitAnchor, type VisualBody } from './scale';
import { drawCraftDot, drawFlight } from './orbitRender';
import { isSmall } from '../sim/approach';
import { asSign, cometTail, drawStones, type StoneSpot, type StoneStats } from './stoneArt';

const TAU = Math.PI * 2;

export const BUILDING_STYLE: Record<BuildingType, { color: string; label: string }> = {
  farm: { color: '#9ccc65', label: 'Çiftlik' },
  housing: { color: '#ffd54f', label: 'Konut' },
  workshop: { color: '#90a4ae', label: 'Atölye' },
  mine: { color: '#a1887f', label: 'Maden' },
  launchpad: { color: '#ef5350', label: 'Rampa' },
  storage: { color: '#ce93d8', label: 'Depo' },
  admin: { color: '#ffb300', label: 'Yönetim' },
  pump: { color: '#4dd0e1', label: 'Sıvı pompası' },
  refinery: { color: '#ff8a65', label: 'Rafineri' },
  solar: { color: '#fff176', label: 'Güneş toplayıcı' },
  geothermal: { color: '#e57373', label: 'Jeotermal' },
  battery: { color: '#81c784', label: 'Batarya' },
  pylon: { color: '#b0bec5', label: 'Dağıtım direği' },
  ranch: { color: '#c5e1a5', label: 'Kapalı yetiştirme' },
  tank: { color: '#80deea', label: 'Sıvı/gaz tankı' },
  biolab: { color: '#66bb6a', label: 'Biyoloji laboratuvarı' },
  techlab: { color: '#7986cb', label: 'Teknik laboratuvar' },
  observatory: { color: '#b39ddb', label: 'Gözlemevi' },
  collector: { color: '#bcaaa4', label: 'Çevre toplayıcı' },
  reactor: { color: '#ffcc80', label: 'Reaktör' },
};

export interface Flash {
  x: number;
  y: number;
  bodyId: Id;
  angle: number;
  until: number;
  kind: string;
}

/** A complex being placed: footprint in macro slots, its modules and the verdict of the shared plan. */
export interface Ghost {
  bodyId: Id;
  sector: number;
  /** First slot and width; null: nothing fits, only the slot marks are drawn. */
  foot: [number, number] | null;
  family: ComplexFamily;
  modules: readonly BuildingType[];
  ok: boolean;
  reason?: string | null;
  /** UZAY-ARAÇ-1.1: what the mines of this plan would reach and could dig, as the player knows it. */
  mines?: MineView | null;
  /** UZAY-ARAÇ-1.1: the sky an observatory of this plan would have. */
  sky?: SkyField | null;
}

export interface RenderOptions {
  alpha: number;
  /** F6.3-04: tile activity labels ("Faaliyet" layer). */
  activity?: boolean;
  /** F6.3-03: near-zoom progress bars (default on). */
  progress?: boolean;
  /** F6.3-CLOSE-05: role pictograms at far/mid zoom ("Simgeler", default on). */
  symbols?: boolean;
  now: number;
  selectedUnit: Id | null;
  selectedSector: { bodyId: Id; index: number } | null;
  /** ASTEROİT-1: the body followed or chosen: its sign is never joined under another's name. */
  selectedBody?: Id | null;
  /** The tile of whatever is selected on the ground (a tile or a building on it). */
  selectedPlace?: { bodyId: Id; index: number } | null;
  flashes: Flash[];
  /** Procedural texture cache (F1.0-02); without it bodies are flat discs. */
  art?: PlanetArt | null;
  /** Backing-store pixels per CSS pixel (texture LOD). */
  pxScale?: number;
  /** Debug overlay: sector boundary ticks and indices at the rim. */
  sectorGrid?: boolean;
  /** Layer emphasis (F1.0-03). */
  viewLayer?: ViewLayer;
  /** Schematic cross-section of the selected sector, only when requested. */
  cutaway?: boolean;
  /** Whose knowledge is shown: underground details only for this state's sectors. */
  viewer?: Id | null;
  /** Close-zoom flora, fauna and species silhouettes (F2.1-02/05); off without it. */
  biota?: BiotaArt | null;
  /** ARAÇ-TASARIM-2: kept pictures of the vehicles on the map. */
  vehicles?: VehicleSprites;
  /** Close-zoom weather detail (F3.0-06): 'high' adds precipitation streaks, 'low' only haze bands. */
  weatherDetail?: 'high' | 'low';
  /** F4.1-04 map overlays (zones, grid, survey) of one body, derived by the game. */
  overlay?: OverlayData | null;
  /** KOMPLEKS-1: ghost of a complex being placed over its real footprint (green: valid, red: refused). */
  ghost?: Ghost | null;
  /** HUD.1-04: screen rectangles covered by HUD elements (CSS px); world labels are not drawn under them. */
  hudRects?: readonly HudRect[];
}
export interface HudRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
let hudRects: readonly HudRect[] = [];
/** A world label at (x, y) would sit under a HUD element (label LOD/overlap rule, HUD.1-04). */
/** F6.3-CLOSE-05: boxes of this frame's activity labels (pictograms keep clear of them). */
let labelBoxes: Box[] = [];

export function underHud(x: number, y: number, rects: readonly HudRect[] = hudRects, pad = 6): boolean {
  for (const r of rects) if (x >= r.x0 - pad && x <= r.x1 + pad && y >= r.y0 - pad && y <= r.y1 + pad) return true;
  return false;
}

/** On-screen radius from which flora/fauna and species silhouettes are drawn. */
export const BIOTA_MIN_PX = 520;
/** F6.0-06: vehicles show their procedural model from this body radius (px); an icon below. */
export const VEHICLE_MODEL_PX = 360;
let viewW = 0;
let viewH = 0;

export interface RenderStats {
  bodiesDrawn: number;
  sectorsDrawn: number;
  buildingGroups: number;
  unitsDrawn: number;
  /** F6.0: vehicles drawn as procedural models (the rest as icons). */
  vehicleModels: number;
  meteorsDrawn: number;
  /** Underground cells drawn (own sectors) and unknown sectors shown as unknown. */
  undergroundCells: number;
  undergroundUnknown: number;
  cutaways: number;
  /** Terrain-profile samples drawn (F2.1-03 close-zoom silhouettes). */
  reliefSamples: number;
  /** Close-zoom biota sprites drawn (F2.1-02/05). */
  flora: number;
  fauna: number;
  creatures: number;
  /** TERRAIN-1: creatures of `creatures` drawn inside the liquid. */
  swimmers?: number;
  /** F5.1-01: 1 when the home-world edge arrow was drawn. */
  homeMarker: number;
  /** F6.3-07: ground strata runs drawn at near zoom. */
  strata?: number;
  /** Close-zoom weather marks drawn (F3.0-06): bands + streaks. */
  weather?: number;
  /** Degraded-soil sectors tinted (F3.0-06). */
  degraded?: number;
  /** F6.3-04: activity labels drawn. */
  activityLabels?: number;
  /** F6.3-04: activity labels hidden this frame, by reason (screen edge, overlap, HUD). */
  activityHidden?: Record<string, number>;
  /** F6.3-CLOSE-05: pictogram discs drawn, groups hidden for lack of room, sprite cache size. */
  symbols?: number;
  symbolsHidden?: number;
  symbolSprites?: number;
  /** F6.3-03: progress bars drawn (own work orders and units at near zoom). */
  progressBars?: number;
  /** F4.0-08 close-zoom architecture: forms drawn, work-order scaffolds, damaged forms. */
  archForms?: number;
  scaffolds?: number;
  /** KOMPLEKS-1: macro complexes drawn as one building each (close zoom). */
  complexes?: number;
  /** F5.1-02: 1 when a placement ghost was drawn. */
  ghost?: number;
  /** UZAY-ARAÇ-1.1: tiles in reach, candidate marks and active targets drawn of mines (planned and standing). */
  mines?: { tiles: number; marks: number; active: number };
  /** UZAY-ARAÇ-1.1: fans of observatories, known bodies in them, tiles of other bodies marked as seen now. */
  sky?: SkyStats;
  /** ASTEROİT-1: signs of small bodies, those joined to another one, pebbles, signs of own runs. */
  stones?: StoneStats;
  /** YERSEC-04: "?" marks and the things they stand for. */
  traces?: { marks: number; things: number };
  damaged?: number;
  outposts?: number;
  outages?: number;
}

/** How fast the running gear turns: with the speed over the ground, within what the eye follows (in steps, so it does not jump). */
const paceOf = (b: Body, u: Unit): number => Math.max(0.5, Math.min(2, Math.round((u.speed * 1440 * TAU * b.radiusKm) / 5000) / 2 || 1));
/** For callers that keep none of their own. */
const OWN_SPRITES = new VehicleSprites((w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }));

let starfield: { x: number; y: number; a: number }[] | null = null;

/**
 * Whether the viewer knows a sector (F2.1-06): only bodies in the viewer's
 * knowledge map are fogged; without a map everything is known.
 */
export function knowsFn(state: GameState, viewer: Id | null | undefined): (bodyId: Id, sector: number) => boolean {
  // F5.0-02: one rule with the simulation (sim/knowledge): a body missing from the map is unknown.
  return simKnowsFn(state, viewer);
}

function bodyBaseColor(b: Body): string {
  if (b.kind === 'star') return '#ffd27a';
  if (b.surfaceKind === 'gas') return '#c9a46b';
  if (b.kind === 'planet') return '#3d6a5a';
  return '#9e9e9e';
}

export function render(ctx: CanvasRenderingContext2D, state: GameState, cam: Camera, opts: RenderOptions): RenderStats {
  const stats: RenderStats = { bodiesDrawn: 0, sectorsDrawn: 0, buildingGroups: 0, unitsDrawn: 0, vehicleModels: 0, meteorsDrawn: 0, undergroundCells: 0, undergroundUnknown: 0, cutaways: 0, reliefSamples: 0, flora: 0, fauna: 0, creatures: 0, homeMarker: 0 };
  const layer = opts.viewLayer ?? 'surface';
  const t = (state.tick + opts.alpha) * 60;
  const layout = knownLayout(state, opts.viewer, layoutSystem(state, t));
  const { width, height } = cam;
  viewW = width;
  viewH = height;
  hudRects = opts.hudRects ?? [];
  labelBoxes = [];
  clearVeinMarks();
  clearEnvMarks();

  // The caller sets the device-pixel-ratio transform; everything here is in CSS pixels.
  ctx.fillStyle = '#05070d';
  ctx.fillRect(0, 0, width, height);
  drawStarfield(ctx, width, height);

  const stateColor = new Map(state.states.map((s) => [s.id, s.color]));
  const stars = state.bodies.filter((b) => b.kind === 'star');
  // F5.0-07: what the viewer knows of each body (hidden, silhouette, detected, tracked, known).
  const sky = skyFn(state, opts.viewer);

  // Orbit lines (only measured orbits are drawn).
  ctx.lineWidth = 1;
  // Of a crowded belt only the chosen orbits are drawn: hundreds of rings would hide the system.
  const dense = state.bodies.filter((b) => isSmall(b) && sky(b) >= 3).length > 16;
  for (const b of state.bodies) {
    if (!b.orbit || b.kind === 'star' || sky(b) < 3) continue;
    if (dense && isSmall(b) && b.id !== opts.selectedBody) continue;
    const parentBody = b.orbit.parentId == null ? undefined : state.bodies.find((x) => x.id === b.orbit!.parentId);
    if (parentBody && sky(parentBody) < 3) continue;
    const parent = b.orbit.parentId === null ? { x: 0, y: 0, r: 0 } : layout.get(b.orbit.parentId)!;
    const dist = b.orbit.parentId === null ? systemDistance(b.orbit.radiusKm) : Math.hypot(layout.get(b.id)!.x - parent.x, layout.get(b.id)!.y - parent.y);
    const sp = cam.worldToScreen(parent);
    const sr = dist * cam.zoom;
    if (sr < 2 || sr > 20000) continue;
    ctx.strokeStyle = b.kind === 'asteroid' ? 'rgba(140,140,160,0.10)' : 'rgba(120,150,200,0.22)';
    ctx.beginPath();
    if (b.orbit.eccentricity) {
      const e = b.orbit.eccentricity;
      const axis = (b.orbit.apsis ?? 0) * TAU;
      const local = relativeOrbitPosition(b.orbit, t);
      const a = b.orbit.parentId === null ? dist : (dist * b.orbit.radiusKm) / Math.hypot(local.x, local.y);
      const center = cam.worldToScreen({ x: parent.x - a * e * Math.cos(axis), y: parent.y - a * e * Math.sin(axis) });
      ctx.ellipse(center.x, center.y, a * cam.zoom, a * Math.sqrt(1 - e * e) * cam.zoom, axis + cam.rot, 0, TAU);
    } else ctx.arc(sp.x, sp.y, sr, 0, TAU);
    ctx.stroke();
  }
  if (opts.selectedUnit !== null && layer !== 'underground') {
    const selected = state.units.find((u) => u.id === opts.selectedUnit && u.owner === opts.viewer && u.spaceflight);
    const b = selected && state.bodies.find((x) => x.id === selected.bodyId);
    const vis = b && layout.get(b.id);
    if (selected && b && vis && (b.kind === 'star' || sky(b) >= 3)) drawFlight(ctx, cam, state, layout, b, vis, selected, opts.now);
  }

  const stones: StoneSpot[] = [];
  for (const b of state.bodies) {
    const vis = layout.get(b.id)!;
    const sp = cam.worldToScreen(vis);
    const sr = vis.r * cam.zoom;
    const margin = sr * 2.2 + 40;
    if (sp.x < -margin || sp.y < -margin || sp.x > width + margin || sp.y > height + margin) continue;
    const lv = sky(b);
    if (lv === 0) continue;
    stats.bodiesDrawn++;
    if (b.kind === 'star') {
      drawStar(ctx, sp.x, sp.y, sr);
      continue;
    }
    // A mere shadow is not told to be a stone: it is drawn like any other dark spot.
    if (isSmall(b) && lv > 1) {
      stones.push({ body: b, x: sp.x, y: sp.y, r: sr, level: lv, ...cometTail(b, t, nearestStarDir(vis, stars.map((s) => layout.get(s.id)!)), cam.rot) });
      if (asSign(b, sr)) continue;
    }
    if (lv < 3) {
      drawSilhouette(ctx, sp.x, sp.y, sr, lv === 2 ? b.name : null);
      continue;
    }
    const l0 = nearestStarDir(vis, stars.map((s) => layout.get(s.id)!));
    // F2.1-04: the view may be rotated (body-relative follow); screen angles add cam.rot.
    const cr = Math.cos(cam.rot);
    const sn = Math.sin(cam.rot);
    const light = cam.rot ? { x: cr * l0.x - sn * l0.y, y: sn * l0.x + cr * l0.y } : l0;
    const rv = cam.rot ? { ...vis, rotation: vis.rotation + cam.rot / TAU } : vis;
    drawBody(ctx, state, b, rv, sp.x, sp.y, sr, light, stateColor, opts, stats, t);
  }

  if (layer !== 'underground') {
    const drawn = drawStones(ctx, state, stones, { viewer: opts.viewer ?? null, selected: opts.selectedBody ?? null, activity: !!opts.activity, width, height, hidden: underHud, boxes: labelBoxes });
    if (drawn) stats.stones = drawn;
  }
  if (layer !== 'underground' && (opts.activity || opts.ghost?.sky)) {
    const seen = drawSky(ctx, state, {
      cam, layout, hidden: underHud,
      ground: (b, i, r) => (b.surfaceKind === 'rocky' && r >= PROFILE_MIN_PX ? surfaceFactor(b, (i + 0.5) / b.sectors.length, isOcean(b, b.sectors[i]!) ? 'solid' : 'top', reliefScale(r)) : 1),
    }, { plan: opts.ghost?.sky ?? null, activity: !!opts.activity, viewer: opts.viewer, selected: opts.selectedPlace ?? opts.selectedSector ?? null });
    if (seen) stats.sky = seen;
  }

  // Units (other states' units in unexplored sectors are not drawn, F2.1-06).
  // F5.1-01: one rule with the host projection: other states' units only in live sight (sim/sight).
  const sight = frameSightFn(state, opts.viewer);
  // F6.0-06: vehicles in the same 1/64 turn of a body draw one representative with the real count (render only).
  const stack = new Map<string, { first: number; count: number }>();
  for (const u of state.units) {
    if (u.kind !== 'vehicle' || !sight.unit(u)) continue;
    const k = `${u.owner}:${u.bodyId}:${u.layer}:${Math.floor(u.angle * 64)}`;
    const e = stack.get(k);
    if (e) e.count++;
    else stack.set(k, { first: u.id, count: 1 });
  }
  // F6.3-CLOSE-05: far/mid zoom role pictograms on the outward projection of the real position.
  // Near zoom per class: scouts their species silhouette (with biota), vehicles their model.
  let marks: SymbolMark[] = [];
  const symIds = new Set<Id>();
  if (opts.symbols !== false) {
    const nearPx = (role: RoleIcon) => role === 'cargo' ? Infinity : (role === 'scout' || role === 'worker' ? (opts.biota ? BIOTA_MIN_PX : Infinity) : VEHICLE_MODEL_PX);
    const out = layoutSymbols({ state, cam, layout, viewer: opts.viewer ?? null, layer, selectedUnit: opts.selectedUnit, visible: (u) => sight.unit(u), nearPx, workerArcPx: ARCH_MIN_ARC_PX, rects: opts.hudRects ?? hudRects, obstacles: labelBoxes, width, height });
    marks = out.marks;
    stats.symbols = marks.length;
    stats.symbolsHidden = out.hidden;
    // Members of a drawn disc are the disc; a hidden group (no room) keeps its plain marker.
    for (const m of marks) for (const id of m.ids) symIds.add(id);
  }
  for (const u of state.units) {
    const b = state.bodies.find((x) => x.id === u.bodyId)!;
    if (!sight.unit(u)) continue;
    if (symIds.has(u.id)) continue;
    const vis = layout.get(b.id)!;
    const sr = vis.r * cam.zoom;
    if (u.spaceflight && u.owner === opts.viewer && layer !== 'underground' && (b.kind === 'star' || sr < 12)) {
      // An own craft between the bodies, or round one too small to see, is a point with its nose.
      if (b.kind === 'star' || opts.selectedUnit === u.id) drawCraftDot(ctx, cam, unitAnchor(state, b, vis, u, cam.zoom), u, stateColor.get(u.owner) ?? '#fff', opts.selectedUnit === u.id);
      continue;
    }
    if (sr < 12) continue;
    // Layer emphasis: orbit view hides surface/air units, underground view hides air/orbit.
    if (layer === 'orbit' && u.layer !== 'orbit') continue;
    if (layer === 'underground' && (u.layer === 'orbit' || u.layer === 'atmosphere')) continue;
    const worldAngle = u.layer === 'orbit' ? u.angle : u.angle + vis.rotation;
    const at = unitAnchor(state, b, vis, u, cam.zoom);
    const { x, y } = cam.worldToScreen(at);
    // F2.1-02: at close zoom a surface unit shows its species' silhouette (the marker stays for selection).
    if (opts.biota && sr >= BIOTA_MIN_PX && layer === 'surface' && (u.kind === 'ground' || u.kind === 'scout')) {
      const look = opts.biota.lookOf(designOf(state, u.owner));
      const a = worldAngle * TAU + cam.rot;
      // TERRAIN-1: a swimmer is drawn round its anchor and fits between the bed and the surface.
      const wet = at.depthPx > 0;
      const h = Math.min(Math.max(12, Math.min(30, sr / 70)) * look.sizeK, wet ? Math.max(4, 1.8 * Math.min(at.floorPx, at.depthPx - at.floorPx)) : Infinity);
      const motion = wet && look.motions.includes('swim') && (u.status === 'moving' || u.kind === 'scout') ? 'swim' : u.status === 'moving' ? (look.motions.includes('walk') ? 'walk' : look.motions[look.motions.length - 1]!) : 'idle';
      const img = opts.biota.creature(look, motion, Math.floor(opts.now / 110) + u.id, h, Math.min(2, opts.pxScale ?? 1));
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a + Math.PI / 2);
      if (u.west) ctx.scale(-1, 1);
      ctx.drawImage(img as unknown as CanvasImageSource, -h * 0.8, -h * (wet ? 0.5 : 0.85), h * 1.6, h);
      ctx.restore();
      stats.creatures++;
      if (wet) stats.swimmers = (stats.swimmers ?? 0) + 1;
    }
    if (u.kind === 'vehicle' && u.vehicle) {
      const st = stack.get(`${u.owner}:${u.bodyId}:${u.layer}:${Math.floor(u.angle * 64)}`);
      if (st && st.first !== u.id && opts.selectedUnit !== u.id) continue;
      const a = worldAngle * TAU + cam.rot;
      const col = stateColor.get(u.owner) ?? '#fff';
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a + Math.PI / 2);
      if (u.west) ctx.scale(-1, 1);
      const seen = x > -80 && y > -80 && x < width + 80 && y < height + 80;
      if (sr >= VEHICLE_MODEL_PX && !seen) {
        // Off the screen: nothing to draw.
      } else if (sr >= VEHICLE_MODEL_PX) {
        const h = Math.max(9, Math.min(32, sr / 60));
        const ost = state.states.find((q) => q.id === u.owner);
        const vbase = ost ? state.species[ost.speciesIndex]?.design.biochem : undefined;
        const act = u.status === 'moving' ? 'moving' : u.surveyEnd > state.tick ? 'work' : 'still';
        const sprites = opts.vehicles ?? OWN_SPRITES;
        sprites.draw(ctx, u.vehicle.look, h, act, sprites.frame(opts.now, u.id, act, paceOf(b, u)), { accent: col, ...(vbase ? { base: vbase } : {}) }, opts.pxScale ?? 1);
        stats.vehicleModels++;
      } else {
        const s = Math.max(3, Math.min(7, sr / 25));
        ctx.fillStyle = col;
        ctx.strokeStyle = 'rgba(0,0,0,0.6)';
        ctx.lineWidth = 1;
        drawVehicleIcon(ctx, u.vehicle.look.cls, s);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      if (opts.selectedUnit === u.id) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, Math.max(8, Math.min(30, sr / 45)), 0, TAU);
        ctx.stroke();
      }
      if (st && st.count > 1) {
        ctx.fillStyle = 'rgba(240,230,200,0.95)';
        ctx.font = 'bold 10px system-ui';
        ctx.fillText(`×${st.count}`, x + 9, y - 8);
      }
      if (u.status === 'stalled') {
        ctx.fillStyle = '#ff5252';
        ctx.font = 'bold 11px system-ui';
        ctx.fillText('!', x - 12, y - 8);
      }
      unitBar(ctx, state, u, x, y, sr, opts, stats);
      stats.unitsDrawn++;
      continue;
    }
    const craft = u.craft?.look ?? (u.spaceflight ? FIRST_LOOK : null);
    if (craft && sr >= VEHICLE_MODEL_PX) {
      // UZAY-ARAÇ-1: the nose points where it flies (a foreign one: along its orbit), or away from the ground it stands on.
      const f = u.spaceflight;
      const fast = f && f.velocity.x * f.velocity.x + f.velocity.y * f.velocity.y > 1e-6;
      const a = (f && fast && f.ascentS === undefined && !f.landed ? (f.land ? Math.atan2(-f.velocity.y, -f.velocity.x) : Math.atan2(f.velocity.y, f.velocity.x)) : worldAngle * TAU + (f ? 0 : Math.PI / 2)) + cam.rot;
      if (x > -80 && y > -80 && x < width + 80 && y < height + 80) {
        const h = Math.max(9, Math.min(30, sr / 60));
        const accent = stateColor.get(u.owner) ?? '#fff';
        const ost = state.states.find((q) => q.id === u.owner);
        const base = ost ? state.species[ost.speciesIndex]?.design.biochem : undefined;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a);
        if (f && (f.burn || f.ascentS !== undefined)) drawVehicleLocal(ctx, craft, h, { accent, phase: opts.now / 120, moving: true, ...(base ? { base } : {}) });
        else (opts.vehicles ?? OWN_SPRITES).draw(ctx, craft, h, 'still', 0, { accent, ...(base ? { base } : {}) }, opts.pxScale ?? 1);
        ctx.restore();
        stats.vehicleModels++;
      }
      if (opts.selectedUnit === u.id) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, Math.max(10, Math.min(34, sr / 40)), 0, TAU);
        ctx.stroke();
      }
      if (u.status === 'stalled') {
        ctx.fillStyle = '#ff5252';
        ctx.font = 'bold 11px system-ui';
        ctx.fillText('!', x - 12, y - 8);
      }
      stats.unitsDrawn++;
      continue;
    }
    ctx.fillStyle = stateColor.get(u.owner) ?? '#fff';
    ctx.strokeStyle = opts.selectedUnit === u.id ? '#ffffff' : 'rgba(0,0,0,0.6)';
    ctx.lineWidth = opts.selectedUnit === u.id ? 2 : 1;
    const s = Math.max(3, Math.min(7, sr / 25));
    ctx.beginPath();
    if (u.kind === 'scout') {
      ctx.moveTo(x + s * 1.2, y);
      ctx.lineTo(x, y - s * 1.2);
      ctx.lineTo(x - s * 1.2, y);
      ctx.lineTo(x, y + s * 1.2);
      ctx.closePath();
    } else if (u.kind === 'ground') {
      const a = worldAngle * TAU + cam.rot;
      ctx.moveTo(x + Math.cos(a) * s * 1.4, y + Math.sin(a) * s * 1.4);
      ctx.lineTo(x + Math.cos(a + 2.4) * s, y + Math.sin(a + 2.4) * s);
      ctx.lineTo(x + Math.cos(a - 2.4) * s, y + Math.sin(a - 2.4) * s);
      ctx.closePath();
    } else if (u.kind === 'aircraft') {
      ctx.arc(x, y, s * 0.8, 0, TAU);
    } else {
      ctx.rect(x - s * 0.8, y - s * 0.8, s * 1.6, s * 1.6);
    }
    ctx.fill();
    ctx.stroke();
    if (u.status === 'stalled') {
      ctx.fillStyle = '#ff5252';
      ctx.font = 'bold 11px system-ui';
      ctx.fillText('!', x + s + 2, y - s);
    }
    unitBar(ctx, state, u, x, y, sr, opts, stats);
    stats.unitsDrawn++;
  }
  if (marks.length) {
    const prog = (m: SymbolMark): number | null => {
      if (m.role === 'cargo') return null;
      if (m.owner !== opts.viewer || opts.progress === false) return null;
      if (m.role === 'worker') {
        const col = state.states.find((q) => q.id === m.owner)?.life?.colonies.find((c) => c.bodyId === m.bodyId);
        const o = col?.orders.find((q) => q.sector === m.sector && q.layer === 'surface');
        return o ? Math.floor((o.done * 1000) / Math.max(1, o.work)) : null;
      }
      if (m.count !== 1) return null;
      const u = state.units.find((q) => q.id === m.ids[0]);
      const p = u ? unitProgress(state, u, progressMemo) : null;
      return p && p.state !== 'wait' ? p.permille : null;
    };
    drawSymbols(ctx, marks, (o) => stateColor.get(o) ?? '#fff', prog);
    stats.symbolSprites = symbolCache.size();
  }
  setDrawnSymbols(marks);
  // F5.1-01 / YERSEC-04: units and buildings of others that were seen and are out of sight now.
  if (layer !== 'orbit') {
    const list = tracesOf(state, opts.viewer, sight, knowsFn(state, opts.viewer));
    const got = drawTraces(ctx, state, list, stateColor, {
      cam, layout, hidden: underHud,
      ground: (b, a, r) => (b.surfaceKind === 'rocky' && r >= PROFILE_MIN_PX ? surfaceFactor(b, a, 'top', reliefScale(r)) : 1),
    });
    if (got.marks) stats.traces = got;
  } else clearTraces();

  // Meteors.
  if (state.meteors.length) {
    const pos = bodyPositions(state.bodies, t);
    for (const m of state.meteors) {
      const p = { x: m.x + m.vx * opts.alpha * 60, y: m.y + m.vy * opts.alpha * 60 };
      const vp = meteorView(state, layout, pos, p);
      const sp = cam.worldToScreen(vp);
      if (sp.x < -20 || sp.y < -20 || sp.x > width + 20 || sp.y > height + 20) continue;
      const vlen = Math.hypot(m.vx, m.vy) || 1;
      ctx.strokeStyle = 'rgba(255,170,90,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y);
      ctx.lineTo(sp.x - (m.vx / vlen) * 14, sp.y - (m.vy / vlen) * 14);
      ctx.stroke();
      ctx.fillStyle = '#ffe0b2';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 2.5, 0, TAU);
      ctx.fill();
      stats.meteorsDrawn++;
    }
  }

  // Impact flashes (presentation only).
  for (const f of opts.flashes) {
    if (f.until < opts.now) continue;
    const b = layout.get(f.bodyId);
    if (!b) continue;
    const a = (f.angle + b.rotation) * TAU;
    const body = state.bodies.find((x) => x.id === f.bodyId);
    const fr = b.r * (body ? surfaceFactor(body, f.angle, 'top', reliefScale(b.r * cam.zoom)) : 1);
    const sp = cam.worldToScreen({ x: b.x + fr * Math.cos(a), y: b.y + fr * Math.sin(a) });
    const k = (f.until - opts.now) / 1500;
    ctx.fillStyle = `rgba(255,${f.kind === 'airburst' ? 255 : 120},60,${0.8 * k})`;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 6 + 18 * (1 - k), 0, TAU);
    ctx.fill();
  }
  // F5.1-01: when the viewer's home world is off screen, a small arrow on the screen edge points to it.
  const me = opts.viewer == null ? undefined : state.states.find((q) => q.id === opts.viewer);
  const homeId = (me && state.species[me.speciesIndex]?.homeBodyId) ?? state.homeBodyId;
  const hv = homeId == null ? undefined : layout.get(homeId);
  if (hv) {
    const m = edgeMarker(cam.worldToScreen(hv), hv.r * cam.zoom, width, height, 26);
    if (m) {
      stats.homeMarker = 1;
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.angle);
      ctx.fillStyle = 'rgba(232,196,120,0.85)';
      ctx.strokeStyle = 'rgba(20,14,6,0.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-6, -6);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-6, 6);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
      ctx.restore();
    }
  }
  return stats;
}

/**
 * F5.1-01: position and direction of an edge arrow towards an off-screen
 * point (null when the disc of radius `r` is at least partly on screen).
 */
/** F6.3-03: near zoom, own units only: a thin progress bar above the unit (travel / work / wait). */
const progressMemo: ProgressMemo = new Map();
export const PROGRESS_MIN_PX = VEHICLE_MODEL_PX;
function unitBar(ctx: CanvasRenderingContext2D, state: GameState, u: Unit, x: number, y: number, sr: number, opts: RenderOptions, stats: RenderStats): void {
  if (opts.progress === false || u.owner !== opts.viewer || sr < PROGRESS_MIN_PX || underHud(x, y, hudRects, 12)) return;
  const p = unitProgress(state, u, progressMemo);
  if (!p) return;
  drawProgress(ctx, x, y - Math.max(14, Math.min(34, sr / 50)), 26, p);
  stats.progressBars = (stats.progressBars ?? 0) + 1;
}
/**
 * F6.3-04 activity labels: a thin leader along the tile's outward direction and a short
 * horizontal (never rotated) label on the space side. Priority selected > own > other; a label
 * that would overlap another or the HUD is skipped (its leader too). Far zoom: only the selected tile.
 */
export const ACTIVITY_NEAR_ARC_PX = 22;
export const ACTIVITY_LABEL_MAX_PX = 230;
function fitText(ctx: CanvasRenderingContext2D, t: string, max: number): string {
  if (ctx.measureText(t).width <= max) return t;
  let k = t.length;
  while (k > 1 && ctx.measureText(`${t.slice(0, k)}…`).width > max) k--;
  return `${t.slice(0, k)}…`;
}
function drawActivity(ctx: CanvasRenderingContext2D, items: readonly ActivityItem[], b: Body, x: number, y: number, r: number, rotation: number, ground: (i: number, f?: number) => number, selected: number | null, stats: RenderStats, rects: readonly HudRect[]) {
  const n = b.sectors.length;
  const arc = (TAU * r) / n;
  const near = arc >= ACTIVITY_NEAR_ARC_PX;
  const list = items.filter((it) => near || it.sector === selected).sort((p, q) => Number(q.sector === selected) - Number(p.sector === selected) || Number(q.own) - Number(p.own) || p.sector - q.sector);
  const placed: { x0: number; y0: number; x1: number; y1: number }[] = [];
  const W = ctx.canvas.clientWidth || ctx.canvas.width;
  const H = ctx.canvas.clientHeight || ctx.canvas.height;
  ctx.save();
  ctx.font = '10px system-ui';
  ctx.textBaseline = 'middle';
  for (const it of list.slice(0, 40)) {
    const a = ((it.sector + 0.5) / n + rotation) * TAU;
    const g0 = r * ground(it.sector);
    // Short: as many figures as fit the label width (the card lists them all); never past the box.
    let line2 = '';
    for (const part of it.parts.slice(0, it.sector === selected ? 3 : 2)) {
      const next = line2 ? `${line2} · ${part}` : part;
      if (ctx.measureText(next).width > ACTIVITY_LABEL_MAX_PX - 12) {
        if (!line2) line2 = fitText(ctx, part, ACTIVITY_LABEL_MAX_PX - 12);
        break;
      }
      line2 = next;
    }
    // F6.3-CLOSE-04: a plan-only figure (no completed hour yet) is marked as an estimate.
    if (line2 && it.basis === 'plan') line2 = fitText(ctx, `≈ ${line2}`, ACTIVITY_LABEL_MAX_PX - 12);
    const title = fitText(ctx, it.title, ACTIVITY_LABEL_MAX_PX - 14);
    const w = Math.min(ACTIVITY_LABEL_MAX_PX, Math.max(ctx.measureText(title).width + 14, ctx.measureText(line2).width + 12));
    const h = line2 ? 28 : 16;
    const right = Math.cos(a) >= 0;
    // Longest leader first (outer side first, then the other side); it shortens (down to a stub) when the label would leave the screen or touch the HUD.
    const lift0 = Math.min(60, arc * 0.5);
    const len0 = Math.max(26, Math.min(70, arc * 0.6)) + (it.sector % 3) * 10;
    let fit: { ax: number; ay: number; ex: number; ey: number; box: { x0: number; y0: number; x1: number; y1: number } } | null = null;
    let why: string | null = null;
    for (const [lift, len, side] of [[lift0, len0, right], [lift0, len0, !right], [lift0 * 0.4, len0 * 0.5, right], [lift0 * 0.4, len0 * 0.5, !right], [4, 14, right], [4, 14, !right]] as const) {
      const ax = x + Math.cos(a) * (g0 + lift);
      const ay = y + Math.sin(a) * (g0 + lift);
      const ex = x + Math.cos(a) * (g0 + lift + len);
      const ey = y + Math.sin(a) * (g0 + lift + len);
      const bx = side ? ex + 3 : ex - 3 - w;
      const box = { x0: bx, y0: ey - h / 2, x1: bx + w, y1: ey + h / 2 };
      why = box.x0 < 2 || box.y0 < 2 || box.x1 > W - 2 || box.y1 > H - 2 ? 'edge' : placed.some((p) => p.x0 < box.x1 && box.x0 < p.x1 && p.y0 < box.y1 && box.y0 < p.y1) ? 'overlap' : rects.some((q) => q.x0 < box.x1 + 4 && box.x0 - 4 < q.x1 && q.y0 < box.y1 + 4 && box.y0 - 4 < q.y1) ? 'hud' : null;
      if (!why) {
        fit = { ax, ay, ex, ey, box };
        break;
      }
    }
    if (!fit) {
      const h2 = (stats.activityHidden ??= {});
      h2[why!] = (h2[why!] ?? 0) + 1;
      continue;
    }
    const { ax, ay, ex, ey, box } = fit;
    placed.push(box);
    labelBoxes.push(box);
    ctx.strokeStyle = it.own ? 'rgba(201,160,90,0.85)' : 'rgba(200,200,200,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.fillStyle = 'rgba(14,12,10,0.8)';
    ctx.fillRect(box.x0, box.y0, w, h);
    ctx.strokeRect(box.x0 + 0.5, box.y0 + 0.5, w - 1, h - 1);
    ctx.fillStyle = it.state === 'active' ? '#9fd39a' : it.state === 'wait' ? '#e3b866' : '#bdb6a8';
    ctx.fillRect(box.x0 + 3, box.y0 + 5, 3, 3);
    ctx.fillStyle = '#efe7d7';
    ctx.textAlign = 'left';
    ctx.fillText(title, box.x0 + 9, box.y0 + 8);
    if (line2) {
      ctx.fillStyle = '#d9cbb0';
      ctx.fillText(line2, box.x0 + 5, box.y0 + 21);
    }
    stats.activityLabels = (stats.activityLabels ?? 0) + 1;
  }
  ctx.restore();
}
export function edgeMarker(p: { x: number; y: number }, r: number, width: number, height: number, margin: number): { x: number; y: number; angle: number } | null {
  if (p.x + r >= 0 && p.x - r <= width && p.y + r >= 0 && p.y - r <= height) return null;
  const cx = width / 2;
  const cy = height / 2;
  const dx = p.x - cx;
  const dy = p.y - cy;
  const hw = Math.max(1, cx - margin);
  const hh = Math.max(1, cy - margin);
  const k = Math.min(hw / Math.max(1e-9, Math.abs(dx)), hh / Math.max(1e-9, Math.abs(dy)));
  return { x: cx + dx * k, y: cy + dy * k, angle: Math.atan2(dy, dx) };
}

/**
 * F5.0-07: an undetected-surface body. A dark disc with a faint rim (unlike a
 * night side, which keeps its terrain colours and terminator); a detected
 * body adds its name. No terrain, colonies or atmosphere colour.
 */
function drawSilhouette(ctx: CanvasRenderingContext2D, x: number, y: number, sr: number, name: string | null): void {
  const r = Math.max(3, sr);
  ctx.fillStyle = '#07080c';
  ctx.strokeStyle = name ? 'rgba(170,190,220,0.55)' : 'rgba(120,130,150,0.35)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash(name ? [] : [3, 4]);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(190,200,220,0.75)';
  ctx.font = '11px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText(name ?? '?', x, y - r - 6);
  ctx.textAlign = 'start';
}

export function nearestStarDir(vis: VisualBody, stars: VisualBody[]): { x: number; y: number } {
  let best = stars[0] ?? { x: 0, y: 0 };
  let bd = Infinity;
  for (const s of stars) {
    const d = Math.hypot(vis.x - s.x, vis.y - s.y);
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  const dx = vis.x - best.x;
  const dy = vis.y - best.y;
  const l = Math.hypot(dx, dy) || 1;
  return { x: dx / l, y: dy / l };
}

function drawStarfield(ctx: CanvasRenderingContext2D, w: number, h: number) {
  if (!starfield) {
    // Presentation-only pseudo-random field (fixed LCG so it is stable between frames).
    let s = 12345;
    const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
    starfield = Array.from({ length: 220 }, () => ({ x: r(), y: r(), a: 0.2 + 0.6 * r() }));
  }
  for (const st of starfield) {
    ctx.fillStyle = `rgba(255,255,255,${st.a})`;
    ctx.fillRect(st.x * w, st.y * h, 1.2, 1.2);
  }
}

function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 3);
  g.addColorStop(0, 'rgba(255,240,200,1)');
  g.addColorStop(0.3, 'rgba(255,200,110,0.6)');
  g.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 3, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath();
  ctx.arc(x, y, Math.max(1.5, r), 0, TAU);
  ctx.fill();
}

/** Highlight toward the star and a softened terminator perpendicular to the light. */
function shade(ctx: CanvasRenderingContext2D, light: { x: number; y: number }, x: number, y: number, r: number) {
  const hl = ctx.createRadialGradient(x - light.x * r * 0.45, y - light.y * r * 0.45, r * 0.05, x, y, r * 1.05);
  hl.addColorStop(0, 'rgba(255,255,255,0.16)');
  hl.addColorStop(0.55, 'rgba(255,255,255,0.02)');
  hl.addColorStop(1, 'rgba(0,0,0,0.3)');
  ctx.fillStyle = hl;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  const term = ctx.createLinearGradient(x - light.x * r, y - light.y * r, x + light.x * r, y + light.y * r);
  term.addColorStop(0.44, 'rgba(0,2,12,0)');
  term.addColorStop(0.56, 'rgba(0,2,12,0.62)');
  term.addColorStop(1, 'rgba(0,2,12,0.8)');
  ctx.fillStyle = term;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function drawTexture(ctx: CanvasRenderingContext2D, tex: ArtCanvas, x: number, y: number, r: number, turns: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turns * TAU);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(tex as unknown as CanvasImageSource, -r, -r, 2 * r, 2 * r);
  ctx.restore();
}

function drawBody(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  b: Body,
  vis: VisualBody,
  x: number,
  y: number,
  r: number,
  light: { x: number; y: number },
  stateColor: Map<Id, string>,
  opts: RenderOptions,
  stats: RenderStats,
  t: number,
) {
  if (r < 1.2) {
    ctx.fillStyle = bodyBaseColor(b);
    ctx.fillRect(x - 1, y - 1, 2, 2);
    return;
  }
  const n = b.sectors.length;
  // Atmosphere band.
  if (b.atmosphereKm > 0 && r > 6) {
    const ar = atmosphereVisualRadius(b, vis) * (r / vis.r);
    const g = ctx.createRadialGradient(x, y, r, x, y, ar);
    g.addColorStop(0, 'rgba(120,180,255,0.35)');
    g.addColorStop(1, 'rgba(120,180,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, ar, 0, TAU);
    ctx.fill();
  }
  // Organic surface (F1.0-02): cached procedural texture in the surface frame,
  // rotated with the body. The sector ring at the rim is authoritative.
  const wantPx = 2 * r * (opts.pxScale ?? 1);
  const tex = opts.art && r > 2.5 ? opts.art.texture(b, state, wantPx) : null;
  // F2.1-03: at close zoom the silhouette follows the solid/liquid profile of the terrain query.
  const profile = b.surfaceKind === 'rocky' && b.sectors.length > 0 && r >= PROFILE_MIN_PX ? bodyProfile(b, profileSamples(r * (opts.pxScale ?? 1)), reliefScale(r)) : null;
  // F2.1-08: the relief silhouette needs a path clip around the textured disc (and the seabed
  // per-run gradients); below a couple of pixels of relief it is invisible, so the plain disc is drawn.
  const relief = profile && r * profile.span >= RELIEF_MIN_VISIBLE_PX ? profile : null;
  const maxTop = relief ? relief.maxTop : 1;
  if (tex && relief) {
    ctx.save();
    profilePath(ctx, relief.top, x, y, r, vis.rotation);
    ctx.clip();
    drawTexture(ctx, tex, x, y, r * maxTop, vis.rotation);
    // F6.3-07: near zoom ground strata under the solid surface (generic soil/rock bands that follow
    // the same smoothed profile; no resource information).
    if (r >= STRATA_MIN_PX) {
      const kn = knowsFn(state, opts.viewer);
      drawStrata(ctx, relief, x, y, r, vis.rotation, stats, (k) => kn(b.id, Math.floor((k / relief.n) * n)), opts.weatherDetail === 'low');
    }
    ctx.restore();
    stats.reliefSamples += relief.n;
    const clouds = r > 14 ? opts.art!.clouds(b, state, wantPx) : null;
    if (clouds) drawTexture(ctx, clouds, x, y, r, vis.rotation + (b.spin * t) / (b.rotationPeriodS * 9));
    // The limb cross-section is drawn over the clouds so the known seabed stays legible.
    if (r > 120 && r * relief.maxDepth >= SEABED_MIN_VISIBLE_PX && b.climate?.liquid) drawSeabed(ctx, b, relief, x, y, r, vis.rotation, knowsFn(state, opts.viewer), b.climate.liquid);
  } else if (tex) {
    drawTexture(ctx, tex, x, y, r, vis.rotation);
    // Clouds drift slowly relative to the surface (deterministic in sim time).
    const clouds = r > 14 ? opts.art!.clouds(b, state, wantPx) : null;
    if (clouds) drawTexture(ctx, clouds, x, y, r, vis.rotation + (b.spin * t) / (b.rotationPeriodS * 9));
  } else {
    ctx.fillStyle = bodyBaseColor(b);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  if (r > 10) stats.sectorsDrawn += n;
  // Spherical shading and star-relative day/night. On mid-size bodies the two
  // gradient passes are cached as one sprite per body (F1.0-05), drawn
  // axis-aligned. F2.1-08: the body-relative camera lock turns the screen-space
  // light continuously, so the sprite is keyed by 3-degree steps and baked at
  // quarter resolution (smooth gradients; 16x cheaper to re-bake). Drawing a
  // full-size sprite rotated instead was measured slower: a rotated blit costs
  // native raster time every frame (Pixel 7 emulation, CPU 4x).
  const px = opts.pxScale ?? 1;
  const dev = Math.round(r * px);
  if (opts.art?.bakeLighting && dev >= 48 && dev <= 512) {
    const deg = 3 * Math.round((Math.atan2(light.y, light.x) * 60) / Math.PI);
    const ql = { x: Math.cos((deg * Math.PI) / 180), y: Math.sin((deg * Math.PI) / 180) };
    const q = dev / 4;
    const size = Math.ceil(2 * q) + 2;
    const spr = opts.art.sprite(`light:${b.id}`, `${dev}:${deg}`, size, size, (c) => shade(c, ql, size / 2, size / 2, q));
    const d = (4 * size) / px;
    ctx.drawImage(spr as unknown as CanvasImageSource, x - d / 2, y - d / 2, d, d);
  } else {
    shade(ctx, light, x, y, r);
  }

  if (r <= 10) return;
  const knows = knowsFn(state, opts.viewer);
  const sightLive = frameSightFn(state, opts.viewer).live;
  // Unexplored sectors (F2.1-06): darkened rim band, no foreign ownership or buildings shown.
  // F5.0-02: the fog covers the whole relief band (up to the highest peak), dark enough that unknown
  // geology, coastlines and texture detail are not readable; only the coarse silhouette remains.
  // A coarsely mapped sector (start map) keeps its geography under a light veil.
  if (b.surfaceKind === 'rocky') {
    const maps = mapsFn(state, opts.viewer);
    const afar = skyFn(state, opts.viewer)(b) < 4;
    if (afar) {
      // Nothing is known of what lies under the ground.
      ctx.fillStyle = 'rgb(20,23,31)';
      ctx.beginPath();
      ctx.arc(x, y, r * 0.71, 0, TAU);
      ctx.fill();
    }
    for (let i = 0; i < n; i++) {
      if (knows(b.id, i)) continue;
      // UZAY-ARAÇ-1.1 C: of a body nobody has been to, only the ground that was really seen shows; the rest is not even hinted at.
      const seen = maps(b.id, i);
      ctx.fillStyle = afar ? (seen ? 'rgba(6,8,14,0.18)' : 'rgb(9,11,17)') : seen ? 'rgba(6,8,14,0.42)' : 'rgba(6,8,14,0.86)';
      ringSegment(ctx, x, y, r * (afar ? 0.7 : 0.72), r * maxTop + 1, (i / n + vis.rotation) * TAU, ((i + 1) / n + vis.rotation) * TAU);
      ctx.fill();
    }
  }
  // Ownership rim (F5.1-02: a thin line, translucent, so it does not read as a blue band).
  ctx.lineWidth = Math.min(3, Math.max(1, r * 0.012));
  ctx.globalAlpha = 0.8;
  for (let i = 0; i < n; i++) {
    const sec = b.sectors[i]!;
    if (sec.owner === null || (sec.owner !== opts.viewer && !(knows(b.id, i) && sightLive(b.id, i)))) continue;
    ctx.strokeStyle = stateColor.get(sec.owner) ?? '#fff';
    ctx.beginPath();
    ctx.arc(x, y, r * maxTop + ctx.lineWidth / 2, (i / n + vis.rotation) * TAU, ((i + 1) / n + vis.rotation) * TAU);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (opts.overlay && opts.overlay.bodyId === b.id && r > 30) drawOverlay(ctx, opts.overlay, x, y, r, b, vis.rotation, opts.viewLayer ?? 'surface');
  // Debug overlay: sector boundaries as short rim ticks (never centre wedges).
  if (opts.sectorGrid && r > 30) drawSectorGrid(ctx, x, y, r, n, vis.rotation);
  // Selected sector: a short arc just outside the rim plus end ticks.
  if (opts.selectedSector && opts.selectedSector.bodyId === b.id) drawSelection(ctx, x, y, r, n, opts.selectedSector.index, vis.rotation, relief?.top);
  // Craters are part of the organic texture (persistent geometry from state).
  const layer = opts.viewLayer ?? 'surface';
  // KOMPLEKS-3.1: galleries can also lie under the sea bed (the simulation's own rule decides where).
  const me = state.states.find((q) => q.id === opts.viewer);
  const digs = (q: Sector) => (me?.life ? digBlock(me, designOf(state, me.id), b, q) === null : !isOcean(b, q));
  if (layer === 'underground' && b.surfaceKind === 'rocky' && n > 0 && r > 16) drawUnderground(ctx, b, x, y, r, vis.rotation, opts.viewer ?? null, stats, opts.overlay?.bodyId === b.id ? opts.overlay : null, digs);
  // K2-1: known deposits of the shown layer, on the drawn ground (the seabed under liquid).
  if (opts.overlay && (opts.overlay.survey.length || opts.overlay.env.length) && opts.overlay.bodyId === b.id && layer !== 'orbit') {
    const px = opts.pxScale ?? 1;
    const solid = relief?.solid;
    const m = solid?.length ?? 0;
    const view: VeinView = {
      x, y, r, n, rotation: vis.rotation, width: ctx.canvas.width / px, height: ctx.canvas.height / px,
      ground: (t) => (solid ? r * solid[((Math.round(t * m) % m) + m) % m]! : r),
      depth: (d) => r * depthRadius(d),
      hidden: underHud,
      px,
      shape: [b.id, solid],
      ...(opts.selectedSector?.bodyId === b.id ? { selected: opts.selectedSector.index } : {}),
    };
    drawVeins(ctx, opts.overlay, view, layer === 'underground' ? 'underground' : 'surface');
    if (layer === 'surface') drawEnv(ctx, opts.overlay, view);
  }
  if (layer === 'orbit') {
    ctx.fillStyle = 'rgba(0,0,8,0.45)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  if (opts.cutaway && b.surfaceKind === 'rocky' && n > 0 && r > 40) {
    const sel = opts.selectedSector?.bodyId === b.id ? opts.selectedSector.index : b.sectors.findIndex((sc) => sc.owner !== null && sc.owner === opts.viewer);
    if (sel >= 0) {
      drawCutaway(ctx, b, x, y, r, sel, vis.rotation, opts.viewer ?? null, digs);
      stats.cutaways++;
    }
  }
  if (layer === 'surface' && relief && opts.biota && r >= BIOTA_MIN_PX) drawBiota(ctx, state, b, relief, x, y, r, vis.rotation, knows, opts, stats);
  // Symbolic grouped buildings along the circumference (surface view only), zoom-aware.
  if (layer === 'surface' && r > 25) {
    // F4.0-08: architecture of each owner's species; own work orders shown as scaffolds (other states' orders are not known).
    // KOMPLEKS-3: the whole look of an owner's buildings, asked for once per frame (stored art comes first).
    const looks = new Map<Id | null, SiteArt>();
    const lookOf = (owner: Id | null): SiteArt => {
      let l = looks.get(owner);
      if (!l) looks.set(owner, (l = siteArt(state, owner) ?? NO_LOOK));
      return l;
    };
    const styleOf = (owner: Id | null): ArchStyle => {
      const st = owner === null ? undefined : state.states.find((q) => q.id === owner);
      return (st && state.species[st.speciesIndex]?.style) ?? 'lattice';
    };
    // F6.3-06: base element of an owner (the client knows its own species; others come from the site's stored art).
    const baseOf = (owner: Id | null): ArtBase => {
      const st = owner === null ? undefined : state.states.find((q) => q.id === owner);
      return (st && state.species[st.speciesIndex]?.design.biochem) ?? 'carbon';
    };
    const me = opts.viewer == null ? undefined : state.states.find((q) => q.id === opts.viewer);
    const orders = new Map<number, WorkOrder[]>();
    for (const o of me?.life?.colonies.find((c) => c.bodyId === b.id)?.orders ?? []) if (o.layer === 'surface') orders.set(o.sector, [...(orders.get(o.sector) ?? []), o]);
    const myCol = me?.life?.colonies.find((c) => c.bodyId === b.id);
    const outage = r > 300 && myCol && me ? outageSectors(state, b, me.id, myCol) : NO_OUTAGE;
    if (opts.ghost && opts.ghost.bodyId === b.id && opts.ghost.mines?.layer !== 'underground') drawGhost(ctx, b, x, y, r, vis.rotation, opts.ghost, stats, lookOf(opts.viewer ?? null));
    drawBuildings(ctx, b, x, y, r, vis.rotation, stats, (i) => b.sectors[i]!.owner === opts.viewer || (knows(b.id, i) && sightLive(b.id, i)), relief ? (i, f = 0.5) => surfaceFactor(b, (i + f) / n, isOcean(b, b.sectors[i]!) ? 'solid' : 'top', reliefScale(r)) : () => 1, styleOf, orders, outage, siteGround(b, r), baseOf, opts.progress === false ? null : { tick: state.tick, now: opts.now }, lookOf, knownEnv(b, state, opts.viewer ?? null)?.life ?? null);
    const top = relief ? (i: number, f = 0.5) => surfaceFactor(b, (i + f) / n, isOcean(b, b.sectors[i]!) ? 'solid' : 'top', reliefScale(r)) : () => 1;
    if (b.sectors.some((q) => q.camp)) drawCamps(ctx, b, { x, y, r, rotation: vis.rotation, ground: top, visible: (i) => b.sectors[i]!.owner === opts.viewer || opts.viewer == null || (knows(b.id, i) && sightLive(b.id, i)), color: (o) => stateColor.get(o ?? -1) ?? '#fff', time: null });
    const mined = drawMines(ctx, state, b, { x, y, r, rotation: vis.rotation, body: b, ground: top, hidden: underHud }, 'surface', opts, stats);
    // F6.3-04: "Faaliyet" labels on the space side of each tile (own figures, visible foreign names).
    if (opts.activity) {
      const vis2 = (i: number) => knows(b.id, i) && sightLive(b.id, i);
      const sel = opts.selectedSector?.bodyId === b.id ? opts.selectedSector.index : null;
      drawActivity(ctx, bodyActivity(state, opts.viewer, b.id, vis2), b, x, y, r, vis.rotation, top, sel, stats, [...(opts.hudRects ?? hudRects), ...mined]);
      labelBoxes.push(...mined);
    }
  }
  if (layer === 'underground' && r > 25) drawMines(ctx, state, b, { x, y, r, rotation: vis.rotation, body: b, ground: () => 1, hidden: underHud }, 'underground', opts, stats);
  // Orbit ring for satellites (emphasised in the orbit view).
  if (r > 12) {
    ctx.setLineDash(layer === 'orbit' ? [] : [3, 5]);
    ctx.strokeStyle = layer === 'orbit' ? 'rgba(160,210,255,0.7)' : 'rgba(200,220,255,0.18)';
    ctx.lineWidth = layer === 'orbit' ? 1.5 : 1;
    ctx.beginPath();
    ctx.arc(x, y, layerVisualRadius(b, vis, 'orbit', 400) * (r / vis.r), 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

/** Reach and targets of mines: of the one being placed always, of the standing ones with "Faaliyet"; the selected tile in full. */
function drawMines(ctx: CanvasRenderingContext2D, state: GameState, b: Body, g: MineGeo, layer: 'surface' | 'underground', opts: RenderOptions, stats: RenderStats): MineBox[] {
  const boxes: MineBox[] = [];
  const count = { tiles: 0, marks: 0, active: 0 };
  const plan = opts.ghost?.bodyId === b.id && (opts.ghost.mines?.layer === layer || layer === 'surface') ? (opts.ghost.mines ?? null) : null;
  if (opts.activity) {
    const sel = opts.selectedSector?.bodyId === b.id ? opts.selectedSector.index : null;
    for (const v of minesOf(state, opts.viewer, b.id)) if (v.layer === layer && v.sector !== plan?.sector) boxes.push(...drawMine(ctx, v, g, !plan && v.sector === sel, count));
  }
  if (plan) boxes.push(...drawMine(ctx, plan, g, true, count));
  if (count.tiles) stats.mines = count;
  return boxes;
}
function drawSelection(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, n: number, i: number, rotation: number, top?: Float32Array) {
  const a0 = (i / n + rotation) * TAU;
  const a1 = ((i + 1) / n + rotation) * TAU;
  const lift = Math.min(10, Math.max(3, r * 0.035));
  // F5.1-02: at close zoom the mark follows the drawn terrain profile (solid ground or liquid
  // surface) of the sector, not the mean radius; far away it is a plain arc outside the rim.
  const pts: [number, number][] = [];
  if (top && top.length) {
    const m = top.length;
    const k0 = Math.floor((i / n) * m);
    const k1 = Math.ceil(((i + 1) / n) * m);
    for (let k = k0; k <= k1; k++) {
      const t = Math.min(Math.max(k / m, i / n), (i + 1) / n);
      const rr = r * top[((k % m) + m) % m]! + lift;
      const a = (t + rotation) * TAU;
      pts.push([x + rr * Math.cos(a), y + rr * Math.sin(a)]);
    }
  }
  const path = () => {
    ctx.beginPath();
    // Through the midpoints, as the terrain itself is drawn.
    if (pts.length)
      pts.forEach(([px, py], k) => {
        const q = pts[k + 1];
        if (k === 0) ctx.moveTo(px, py);
        else if (q) ctx.quadraticCurveTo(px, py, (px + q[0]) / 2, (py + q[1]) / 2);
        else ctx.lineTo(px, py);
      });
    else ctx.arc(x, y, r + lift, a0, a1);
  };
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = Math.min(7, Math.max(4, r * 0.03)) + 2;
  path();
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.min(5, Math.max(2.5, r * 0.022));
  path();
  ctx.stroke();
  // End ticks reaching slightly into the ground (local, not to the centre).
  ctx.lineWidth = 1.5;
  for (const [a, end] of [[a0, 0], [a1, 1]] as const) {
    const g = pts.length ? Math.hypot(pts[end ? pts.length - 1 : 0]![0] - x, pts[end ? pts.length - 1 : 0]![1] - y) - lift : r;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (g - Math.min(16, r * 0.1)), y + Math.sin(a) * (g - Math.min(16, r * 0.1)));
    ctx.lineTo(x + Math.cos(a) * (g + lift + 4), y + Math.sin(a) * (g + lift + 4));
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * F4.1-04 overlays: zones as hatched rim bands (colour + dash + letter), grid
 * status as an outer ring (colour + dash), deposits of known sectors as
 * shape+letter glyphs. Each sector is drawn on its own, so 0/360 wraps.
 */
function drawOverlay(ctx: CanvasRenderingContext2D, o: OverlayData, x: number, y: number, r: number, body: Body, rotation: number, layer: ViewLayer) {
  const n = body.sectors.length;
  ctx.save();
  const a = (i: number) => (i / n + rotation) * TAU;
  const band = Math.min(28, Math.max(6, r * 0.09));
  for (const z of o.zones) {
    if ((z.layer === 'underground') !== (layer === 'underground')) continue;
    const st = ZONE_STYLE[z.kind];
    for (const i of z.sectors) {
      ctx.save();
      ringSegment(ctx, x, y, r - band, r, a(i), a(i + 1));
      ctx.clip();
      ctx.fillStyle = `${st.color}22`;
      ctx.fill();
      // Diagonal hatching across the segment's bounding box.
      const cx = x + Math.cos(a(i + 0.5)) * (r - band / 2);
      const cy = y + Math.sin(a(i + 0.5)) * (r - band / 2);
      const span = Math.max(band, (TAU * r) / n) * 1.5;
      ctx.strokeStyle = st.color;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 1.2;
      ctx.setLineDash(st.dash);
      ctx.beginPath();
      for (let d = -span; d <= span; d += 6) {
        ctx.moveTo(cx + d - span, cy - span);
        ctx.lineTo(cx + d + span, cy + span);
      }
      ctx.stroke();
      ctx.restore();
    }
    if (r > 60 && z.sectors.length) {
      const mid = z.sectors[Math.floor(z.sectors.length / 2)]!;
      const m = a(mid + 0.5);
      ctx.font = `bold ${Math.max(9, Math.min(13, band * 0.6))}px system-ui`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#101316';
      ctx.fillText(st.mark, x + Math.cos(m) * (r - band / 2) + 1, y + Math.sin(m) * (r - band / 2) + 1);
      ctx.fillStyle = st.color;
      ctx.fillText(st.mark, x + Math.cos(m) * (r - band / 2), y + Math.sin(m) * (r - band / 2));
    }
  }
  if (o.grid.size) {
    const rr = r + Math.min(14, Math.max(5, r * 0.05));
    ctx.lineWidth = Math.min(4, Math.max(2, r * 0.015));
    for (const [i, mark] of o.grid) {
      const st = GRID_STYLE[mark];
      ctx.strokeStyle = st.color;
      ctx.setLineDash(st.dash);
      ctx.beginPath();
      ctx.arc(x, y, rr, a(i) + 0.01, a(i + 1) - 0.01);
      ctx.stroke();
      if (mark === 'node' && r > 60) {
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(x + Math.cos(a(i + 0.5)) * rr, y + Math.sin(a(i + 0.5)) * rr, ctx.lineWidth * 1.6, 0, TAU);
        ctx.fillStyle = st.color;
        ctx.fill();
      }
    }
    ctx.setLineDash([]);
  }
  // LOJİSTİK-1: the ways in use as thin arcs above the ground, a dot at both ends.
  if (o.lanes?.length && r > 60) {
    ctx.strokeStyle = 'rgba(214,190,130,0.8)';
    ctx.fillStyle = 'rgba(239,226,192,0.95)';
    for (const w of o.lanes) {
      const d = ((w.b - w.a + n) % n) * 2 > n ? w.b - w.a - n * Math.sign(w.b - w.a) : w.b - w.a;
      const [p, q] = [a(w.a + 0.5), a(w.a + 0.5 + d)];
      // It stands on the ground that is drawn, not on the mean radius.
      const foot = (i: number) => (r < PROFILE_MIN_PX ? r : r * surfaceFactor(body, (i + 0.5) / n, 'top', reliefScale(r)));
      const [r0, r1] = [foot(w.a), foot(w.b)];
      const lift = Math.min(r * 0.35, 8 + Math.abs(q - p) * r * 0.22);
      ctx.lineWidth = Math.min(3, 1 + Math.log10(Math.max(1, w.t)) * 0.6);
      ctx.setLineDash(w.moving ? [] : [4, 4]);
      ctx.beginPath();
      const k = 24;
      for (let i = 0; i <= k; i++) {
        const t = i / k;
        const rr = r0 + (r1 - r0) * t + lift * 4 * t * (1 - t);
        ctx.lineTo(x + Math.cos(p + (q - p) * t) * rr, y + Math.sin(p + (q - p) * t) * rr);
      }
      ctx.stroke();
      for (const [e, rr] of [[p, r0], [q, r1]] as const) {
        ctx.beginPath();
        ctx.arc(x + Math.cos(e) * rr, y + Math.sin(e) * rr, 2.2, 0, TAU);
        ctx.fill();
      }
    }
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function drawSectorGrid(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, n: number, rotation: number) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1;
  ctx.font = `${Math.max(8, Math.min(12, r / 14))}px system-ui`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < n; i++) {
    const a = (i / n + rotation) * TAU;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.86);
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    ctx.stroke();
    if (r > 90) {
      const c = ((i + 0.5) / n + rotation) * TAU;
      ctx.fillText(String(i), x + Math.cos(c) * r * 0.92, y + Math.sin(c) * r * 0.92);
    }
  }
  ctx.restore();
}

/** Building glyphs facing outward from the rim (local frame: +x = outward). */
/** F6.3-03: a tiny side-profile worker (one figure = one crew, not one person), swinging a tool. */
function drawWorker(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, phase: number) {
  const sw = Math.sin(phase) * 0.5;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#2a241c';
  ctx.fillStyle = '#e8d2a6';
  ctx.lineWidth = Math.max(0.8, h / 6);
  ctx.beginPath();
  ctx.arc(0, -h * 0.85, h * 0.16, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.68);
  ctx.lineTo(0, -h * 0.3);
  ctx.moveTo(0, -h * 0.3);
  ctx.lineTo(-h * 0.18, 0);
  ctx.moveTo(0, -h * 0.3);
  ctx.lineTo(h * 0.18, 0);
  ctx.moveTo(0, -h * 0.6);
  ctx.lineTo(Math.cos(-0.6 + sw) * h * 0.45, -h * 0.6 + Math.sin(-0.6 + sw) * h * 0.45);
  ctx.stroke();
  ctx.restore();
}
function glyph(ctx: CanvasRenderingContext2D, type: BuildingType, s: number) {
  ctx.beginPath();
  switch (type) {
    case 'housing':
      ctx.moveTo(-s / 2, -s / 2);
      ctx.lineTo(s * 0.1, -s / 2);
      ctx.lineTo(s * 0.6, 0);
      ctx.lineTo(s * 0.1, s / 2);
      ctx.lineTo(-s / 2, s / 2);
      ctx.closePath();
      break;
    case 'farm':
      ctx.rect(-s / 2, -s / 2, s, s);
      break;
    case 'ranch':
      ctx.rect(-s / 2, -s / 3, s, (s * 2) / 3);
      break;
    case 'tank':
      ctx.ellipse(0, 0, s / 2, s / 3, 0, 0, TAU);
      break;
    case 'workshop':
      ctx.arc(0, 0, s / 2, 0, TAU);
      break;
    case 'mine':
      ctx.moveTo(s / 2, -s / 2);
      ctx.lineTo(s / 2, s / 2);
      ctx.lineTo(-s / 2, 0);
      ctx.closePath();
      break;
    case 'collector':
      ctx.moveTo(-s / 2, -s / 2);
      ctx.lineTo(s / 2, 0);
      ctx.lineTo(-s / 2, s / 2);
      ctx.lineTo(-s * 0.15, 0);
      ctx.closePath();
      break;
    case 'reactor':
      ctx.arc(0, 0, s / 2, 0, TAU);
      ctx.moveTo(s / 5, 0);
      ctx.arc(0, 0, s / 5, 0, TAU);
      break;
    case 'launchpad':
      ctx.moveTo(s * 0.7, 0);
      ctx.lineTo(-s / 2, -s / 3);
      ctx.lineTo(-s / 2, s / 3);
      ctx.closePath();
      break;
    case 'storage':
      ctx.rect(-s / 2, -s / 3, s * 0.8, (s * 2) / 3);
      break;
    case 'admin':
      ctx.moveTo(s * 0.6, 0);
      ctx.lineTo(0, -s / 2);
      ctx.lineTo(-s / 2, 0);
      ctx.lineTo(0, s / 2);
      ctx.closePath();
      break;
    case 'pump':
      ctx.moveTo(s / 2, 0);
      ctx.arc(0, 0, s / 2, 0, Math.PI);
      ctx.closePath();
      break;
  }
  ctx.fill();
  ctx.stroke();
  if (type === 'farm') {
    ctx.beginPath();
    for (const f of [-0.2, 0.15]) {
      ctx.moveTo(f * s, -s / 2);
      ctx.lineTo(f * s, s / 2);
    }
    ctx.stroke();
  }
}

/** One placed building symbol (screen px relative to the body centre). */
export interface BuildingMark {
  sector: number;
  /** null: the aggregate marker of the sector (far zoom). */
  type: BuildingType | null;
  count: number;
  /** Centre of the symbol and its hit radius. */
  x: number;
  y: number;
  hit: number;
  /** Surface angle (rad, screen) of the sector and LOD level. */
  a: number;
  lod: 'far' | 'medium' | 'close';
  size: number;
  /** KOMPLEKS-1: the complex this mark stands for (medium zoom: its glyph). */
  complex?: Id;
}

/** F5.1-02: ground of a body angle for buildings (the seabed in liquid sectors, never the liquid top). */
export interface SiteGround {
  at: (bodyAngle: number) => number;
}
export function siteGround(b: Body, rPx: number): SiteGround {
  if (b.surfaceKind !== 'rocky' || rPx < PROFILE_MIN_PX) return { at: () => 1 };
  const sc = reliefScale(rPx);
  const n = b.sectors.length;
  return { at: (ang) => surfaceFactor(b, ang, isOcean(b, b.sectors[Math.min(n - 1, Math.floor(ang * n))]!) ? 'solid' : 'top', sc) };
}

/** KOMPLEKS-1: one complex on the ground: its footprint, the local frame of its building and the ground line under it. */
export interface ComplexMark {
  sector: number;
  id: Id;
  slot: number;
  width: number;
  /** One slot (px) and half of the drawn width. */
  u: number;
  hw: number;
  /** Origin (relative to the body centre) and rotation of the local frame (+x along the surface, -y up). */
  x: number;
  y: number;
  rot: number;
  /** Ground line in the local frame (left to right). */
  ground: [number, number][];
}
/** TERRAIN-1: how far the levelled ground reaches past the walls (share of a slot), and the deepest cut into its high side. */
const PAD_BERM = 0.1;
const PAD_CUT = 0.05;
/**
 * The local frame of a footprint. The building stands upright on the planet's local normal (never leaning with
 * the slope), its floor a little under the highest ground: a small cut on the high side, a small fill below.
 * How uneven the ground may be is decided in metres by the simulation (macro.footGround), not here.
 */
export function placeFoot(b: Body, r0: number, rotation: number, sector: number, slot: number, width: number, sg: SiteGround): Omit<ComplexMark, 'id'> {
  const n = b.sectors.length;
  const u = (TAU * r0) / n / MACRO_SLOTS;
  const half = (width * COMPLEX_FILL) / 2 / MACRO_SLOTS / n;
  const berm = PAD_BERM / MACRO_SLOTS / n;
  const mid = (sector + (slot + width / 2) / MACRO_SLOTS) / n;
  const rr = r0 * sg.at(mid);
  const steps = u >= 30 ? 4 * width + 4 : 2;
  const raw: [number, number][] = [];
  const at = (d: number): [number, number] => {
    const rho = r0 * sg.at(mid + d);
    return [rho * Math.sin(d * TAU), rr - rho * Math.cos(d * TAU)];
  };
  raw.push(at(-half - berm));
  for (let k = 0; k <= steps; k++) raw.push(at(half * ((2 * k) / steps - 1)));
  raw.push(at(half + berm));
  const under = raw.slice(1, -1).map((q) => q[1]);
  const high = Math.min(...under);
  // Bounded: on the broken ground of an older world a cliff edge is cut in rather than stood on stilts.
  const lift = Math.max(-u * 0.25, high + Math.min(u * PAD_CUT, (Math.max(...under) - high) * 0.4));
  const a = (mid + rotation) * TAU;
  const rot = a + Math.PI / 2;
  return { sector, slot, width, u, hw: (u * width * COMPLEX_FILL) / 2, x: Math.cos(a) * (rr - lift), y: Math.sin(a) * (rr - lift), rot, ground: raw.map(([px, py]) => [px, py - lift]) };
}
/** Complexes of the visible sectors at close zoom; drawing and picking share it. A hull under construction covers its reserved slots. */
export function layoutComplexes(b: Body, r0: number, rotation: number, visible: (i: number) => boolean, sg: SiteGround): ComplexMark[] {
  const out: ComplexMark[] = [];
  if (!closeUp(b, r0)) return out;
  for (const sec of b.sectors) {
    if (!sec.macro?.length || !visible(sec.index)) continue;
    for (const c of sec.macro) {
      const [slot, width] = c.width > 0 ? [c.slot, c.width] : footOf(c);
      if (width > 0) out.push({ id: c.id, ...placeFoot(b, r0, rotation, sec.index, slot, width, sg) });
    }
  }
  return out;
}
/** Whether a screen offset from the body centre falls on a complex (its building or its levelled ground). */
export function onComplex(m: ComplexMark, dx: number, dy: number): boolean {
  const px = dx - m.x;
  const py = dy - m.y;
  const lx = px * Math.cos(m.rot) + py * Math.sin(m.rot);
  const ly = -px * Math.sin(m.rot) + py * Math.cos(m.rot);
  const pad = Math.max(0, 14 - m.u * 0.38);
  return Math.abs(lx) <= m.hw + pad && ly <= 10 && ly >= -Math.max(20, m.u * COMPLEX_TOP);
}
const closeUp = (b: Body, r0: number) => r0 > 300 && (TAU * r0) / b.sectors.length >= ARCH_MIN_ARC_PX;
/** Pylons are external infrastructure: they stand in the gaps between complexes, never in front of a wide one. */
export function pylonSpots(sec: Pick<Sector, 'macro'>): number[] {
  const open = [1, 2].filter((k) => !(sec.macro ?? []).some((c) => [c.width > 0 ? [c.slot, c.width] : footOf(c), c.want ?? [0, 0]].some(([s, w]) => s! < k && k < s! + w!)));
  return [...open.map((k) => k / MACRO_SLOTS), 0.985, 0.015, 0.955].slice(0, MACRO_SLOTS);
}

/** The function a complex is known by: most units, in catalogue order on a tie. */
export function mainType(c: Pick<MacroComplex, 'modules' | 'family'>): BuildingType | null {
  const n = new Map<BuildingType, number>();
  for (const m of c.modules) n.set(m.type, (n.get(m.type) ?? 0) + 1);
  return [...n].sort((x, y) => y[1] - x[1] || BUILDING_TYPES.indexOf(x[0]) - BUILDING_TYPES.indexOf(y[0]))[0]?.[0] ?? null;
}

/**
 * Placement contract of building symbols (F5.0-02/03), shared by drawing and
 * picking: far = one aggregate marker on the ground; medium = function glyphs
 * side by side along the surface (no radial columns; when they do not fit the
 * sector falls back to the aggregate); close = procedural forms standing on
 * the local ground. Every position follows the sector's real ground radius.
 */
export function layoutBuildings(b: Body, r0: number, rotation: number, visible: (i: number) => boolean, ground: (i: number, f?: number) => number, orders: ReadonlyMap<number, readonly WorkOrder[]> = new Map()): BuildingMark[] {
  const n = b.sectors.length;
  const arc = (TAU * r0) / n;
  const size = Math.max(4, Math.min(14, r0 / 30));
  const detailed = r0 > 110 && arc > size * 1.6;
  const close = closeUp(b, r0);
  const out: BuildingMark[] = [];
  for (let i = 0; i < n; i++) {
    const sec = b.sectors[i]!;
    if (!visible(i)) continue;
    const entries = (Object.entries(sec.buildings) as [BuildingType, number][]).filter(([, c]) => c > 0);
    const work = orders.get(i) ?? [];
    if (!entries.length && !(close && work.length)) continue;
    const r = r0 * ground(i);
    const a = ((i + 0.5) / n + rotation) * TAU;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    // Tangent (along the surface) and outward normal.
    const at = (t: number, up: number) => ({ x: ca * (r + up) - sa * t, y: sa * (r + up) + ca * t });
    const pylons = sec.buildings.pylon ?? 0;
    if (close && (sec.macro || pylons)) {
      // KOMPLEKS-1: complexes have their own layout (layoutComplexes); only the pylons stand here.
      const sw = Math.min(42, (arc / MACRO_SLOTS) * 0.5);
      const spots = pylonSpots(sec);
      for (let k = 0; k < Math.min(pylons, MACRO_SLOTS); k++) {
        const pa = ((i + spots[k]!) / n + rotation) * TAU;
        const pr = r0 * ground(i, spots[k]!) + formSize('pylon', sw).h * 0.5;
        out.push({ sector: i, type: 'pylon', count: 1, x: Math.cos(pa) * pr, y: Math.sin(pa) * pr, hit: Math.max(8, sw * 0.4), a: pa, lod: 'close', size: sw });
      }
      continue;
    }
    if (close) {
      const room = Math.max(1, Math.min(ARCH_MAX_FORMS, Math.floor(arc / 16)));
      const shown = Math.min(entries.length, room - Math.min(3, room, work.length));
      const m = shown + Math.min(3, room, work.length);
      const sw = Math.min(42, (arc * 0.92) / Math.max(1, m));
      for (let k = 0; k < shown; k++) {
        const [type, count] = entries[k]!;
        const p = at((k - (m - 1) / 2) * sw, formSize(type, sw).h * 0.5);
        out.push({ sector: i, type, count, x: p.x, y: p.y, hit: Math.max(10, sw * 0.55), a, lod: 'close', size: sw });
      }
      continue;
    }
    // KOMPLEKS-1: medium zoom shows one glyph per complex over its slots (its main function), never a pile of xN.
    if (detailed && sec.macro?.length && arc / MACRO_SLOTS >= 7) {
      for (const c of sec.macro) {
        const [slot, width] = c.width > 0 ? [c.slot, c.width] : footOf(c);
        const type = mainType(c);
        if (!width || !type) continue;
        const gs = Math.min(size, (arc / MACRO_SLOTS) * (0.55 + 0.15 * width));
        const f = (slot + width / 2) / MACRO_SLOTS;
        const ga = ((i + f) / n + rotation) * TAU;
        const gr = r0 * ground(i, f) + 2 + gs * 0.7;
        out.push({ sector: i, type, count: 1, x: Math.cos(ga) * gr, y: Math.sin(ga) * gr, hit: Math.max(8, gs), a: ga, lod: 'medium', size: gs, complex: c.id });
      }
      continue;
    }
    const fits = detailed && entries.length * size * 2.1 <= arc * 0.92;
    if (!fits) {
      const total = entries.reduce((acc, [, c]) => acc + c, 0);
      const dom = entries.reduce((mx, e) => (e[1] > mx[1] ? e : mx))[0];
      const s = Math.min(size, 3 + Math.log2(1 + total) * 1.2);
      const p = at(0, 2 + s / 2);
      out.push({ sector: i, type: entries.length === 1 ? dom : null, count: total, x: p.x, y: p.y, hit: Math.max(10, s), a, lod: 'far', size: s });
      continue;
    }
    const m = entries.length;
    entries.forEach(([type, count], k) => {
      const p = at((k - (m - 1) / 2) * size * 2.1, 2 + size * 0.7);
      out.push({ sector: i, type, count, x: p.x, y: p.y, hit: Math.max(10, size), a, lod: 'medium', size });
    });
  }
  return out;
}

/**
 * Grouped, zoom-aware building symbols drawn from layoutBuildings. They
 * rotate with their sector.
 */
function drawBuildings(
  ctx: CanvasRenderingContext2D,
  b: Body,
  x: number,
  y: number,
  r0: number,
  rotation: number,
  stats: RenderStats,
  visible: (i: number) => boolean,
  ground: (i: number, f?: number) => number,
  styleOf: (owner: Id | null) => ArchStyle = () => 'lattice',
  orders: ReadonlyMap<number, readonly WorkOrder[]> = new Map(),
  outage: ReadonlySet<number> = new Set(),
  sg: SiteGround | null = null,
  baseOf: (owner: Id | null) => ArtBase = () => 'carbon',
  prog: { tick: number; now: number } | null = null,
  lookOf: (owner: Id | null) => SiteArt = () => NO_LOOK,
  /** The world's own chemistry of life, as far as the viewer knows it. */
  native: Biochem | null = null,
) {
  const n = b.sectors.length;
  const arc = (TAU * r0) / n;
  const close = r0 > 300 && arc >= ARCH_MIN_ARC_PX;
  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  if (close) {
    const marks = sg ? layoutComplexes(b, r0, rotation, visible, sg) : [];
    const t = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
    for (const mk of marks) {
      if (t && offCanvas(ctx, t, x + mk.x, y + mk.y, mk.hw + mk.u * 2)) continue;
      const sec = b.sectors[mk.sector]!;
      drawMacroComplex(ctx, x, y, mk, sec.macro!.find((q) => q.id === mk.id)!, sec.damage, isOcean(b, sec), lookOf(sec.owner), native, orders.get(mk.sector) ?? [], b, r0, rotation, sg!, prog, stats);
    }
    for (const mk of layoutBuildings(b, r0, rotation, visible, ground, orders)) {
      if (mk.type !== 'pylon' || mk.lod !== 'close') continue;
      const sec = b.sectors[mk.sector]!;
      const up = formSize('pylon', mk.size).h * 0.5;
      ctx.save();
      ctx.translate(x + mk.x - Math.cos(mk.a) * up, y + mk.y - Math.sin(mk.a) * up);
      ctx.rotate(mk.a + Math.PI / 2);
      ctx.lineWidth = Math.max(0.8, mk.size / 28);
      drawArchBuildingCached(ctx, styleOf(sec.owner), 'pylon', mk.size, BUILDING_STYLE.pylon.color, sec.damage, mk.sector, { base: baseOf(sec.owner), sealed: isOcean(b, sec), craft: lookOf(sec.owner).craft });
      ctx.restore();
    }
    for (let i = 0; i < n; i++) {
      const sec = b.sectors[i]!;
      if (!visible(i)) continue;
      // K2-2: the boundary mark of a claimed tile, at its edge (no building place).
      if (sec.outpost) {
        const f = 0.97;
        const oa = ((i + f) / n + rotation) * TAU;
        const or = r0 * ground(i, f);
        ctx.save();
        ctx.translate(x + Math.cos(oa) * or, y + Math.sin(oa) * or);
        ctx.rotate(oa + Math.PI / 2);
        drawOutpost(ctx, Math.max(9, Math.min(26, arc * 0.09)), isOcean(b, sec));
        ctx.restore();
        stats.outposts = (stats.outposts ?? 0) + 1;
      }
      if (sg && (sec.macro || sec.buildings.pylon)) {
        // Work outside the complexes (pylons, digging) at the edge of the sector, and the outage mark above it.
        const work = (orders.get(i) ?? []).filter((o) => o.complex === undefined);
        for (const o of work.slice(0, 2)) {
          const ang = (i + (o.building === 'pylon' ? pylonSpots(sec)[Math.min(MACRO_SLOTS - 1, sec.buildings.pylon ?? 0)]! : 0.02)) / n;
          const aa = (ang + rotation) * TAU;
          const rr = r0 * sg.at(ang);
          const sw = Math.min(42, Math.max(10, (arc / MACRO_SLOTS) * 0.5));
          ctx.save();
          ctx.translate(x + Math.cos(aa) * rr, y + Math.sin(aa) * rr);
          ctx.rotate(aa + Math.PI / 2);
          drawWorkOrder(ctx, styleOf(sec.owner), o.building, sw, o.building ? BUILDING_STYLE[o.building].color : '#9e9e9e', Math.floor((o.done * 1000) / Math.max(1, o.work)), o.kind === 'demolish' || o.kind === 'excavate' ? o.kind : 'build');
          drawOrderBar(ctx, o, sw * 1.25, Math.max(16, Math.min(34, sw * 0.8)), sw, prog, stats);
          ctx.restore();
          stats.scaffolds = (stats.scaffolds ?? 0) + 1;
        }
        if (outage.has(i)) {
          const a = ((i + 0.5) / n + rotation) * TAU;
          const rr = r0 * ground(i) + (arc / MACRO_SLOTS) * COMPLEX_TOP + 14;
          ctx.save();
          ctx.translate(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
          drawOutage(ctx, Math.max(6, Math.min(14, arc / 10)));
          ctx.restore();
          stats.outages = (stats.outages ?? 0) + 1;
        }
        continue;
      }
      const entries = (Object.entries(sec.buildings) as [BuildingType, number][]).filter(([, c]) => c > 0);
      const work = orders.get(i) ?? [];
      if (!entries.length && !work.length) continue;
      const r = r0 * ground(i);
      const a = ((i + 0.5) / n + rotation) * TAU;
      drawSectorArchitecture(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r, a, arc, styleOf(sec.owner), entries, work, sec.damage, i, stats, outage.has(i), { base: baseOf(sec.owner), sealed: isOcean(b, sec) });
    }
    ctx.restore();
    return;
  }
  for (const mk of layoutBuildings(b, r0, rotation, visible, ground, orders)) {
    const sec = b.sectors[mk.sector]!;
    if (mk.lod === 'far') {
      const entries = (Object.entries(sec.buildings) as [BuildingType, number][]).filter(([, c]) => c > 0);
      const dom = mk.type ?? entries.reduce((m, e) => (e[1] > m[1] ? e : m))[0];
      ctx.fillStyle = BUILDING_STYLE[dom].color;
      ctx.beginPath();
      ctx.arc(x + mk.x, y + mk.y, mk.size / 2 + 0.5, 0, TAU);
      ctx.fill();
      ctx.stroke();
      stats.buildingGroups++;
      continue;
    }
    const type = mk.type!;
    ctx.save();
    ctx.translate(x + mk.x, y + mk.y);
    ctx.rotate(mk.a);
    ctx.fillStyle = BUILDING_STYLE[type].color;
    glyph(ctx, type, mk.size);
    ctx.restore();
    const lx = x + mk.x + Math.cos(mk.a) * mk.size * 0.95;
    const ly = y + mk.y + Math.sin(mk.a) * mk.size * 0.95;
    // HUD.1-04: small count labels above the glyph, never under the HUD.
    if (mk.count > 1 && !underHud(lx, ly)) {
      ctx.fillStyle = '#efe7d7';
      ctx.font = `${Math.max(8, Math.round(mk.size * 0.7))}px system-ui`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`×${mk.count}`, lx, ly);
    }
    stats.buildingGroups++;
  }
  ctx.restore();
}

/**
 * TERRAIN-1: the levelled ground of a complex: earth (seabed sediment under liquid) in the colours of the
 * strata, filled from the floor to the real ground line and running out in a soft shoulder on both sides.
 * It is a drawn base over the unchanged ground of the terrain query, not an excavation.
 */
function drawPad(ctx: CanvasRenderingContext2D, mk: Pick<ComplexMark, 'ground' | 'hw' | 'u'>, sealed: boolean) {
  const g = mk.ground;
  if (Math.max(...g.map((q) => q[1])) < 0.8) return;
  const half = mk.hw * 1.02;
  const [l, r] = [g[0]!, g[g.length - 1]!];
  const top = () => {
    ctx.moveTo(l[0], l[1]);
    ctx.quadraticCurveTo(-half - (-half - l[0]) * 0.35, 0, -half, 0);
    ctx.lineTo(half, 0);
    ctx.quadraticCurveTo(half + (r[0] - half) * 0.35, 0, r[0], r[1]);
  };
  ctx.fillStyle = sealed ? 'rgb(74,60,48)' : 'rgb(92,77,56)';
  ctx.beginPath();
  top();
  // A pixel into the ground, so no seam of sky shows along the joint.
  for (let k = g.length - 2; k > 0; k--) ctx.lineTo(g[k]![0], Math.max(0, g[k]![1]) + 1.5);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  top();
  ctx.strokeStyle = sealed ? 'rgba(170,138,104,0.9)' : 'rgba(150,122,86,0.8)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}
/** F6.3-03: an order's progress bar and, while its crew works, a small worker figure. */
function drawOrderBar(ctx: CanvasRenderingContext2D, o: WorkOrder, up: number, w: number, sw: number, prog: { tick: number; now: number } | null, stats: RenderStats) {
  if (!prog) return;
  const pr = orderProgress(o, prog.tick, progressMemo);
  drawProgress(ctx, 0, -up, w, pr);
  if (pr.state === 'work') drawWorker(ctx, sw * 0.55, -sw * 0.05, Math.max(4, Math.min(9, sw / 7)), prog.now / 160 + o.id);
  stats.progressBars = (stats.progressBars ?? 0) + 1;
}
/** Whether a circle (current units) lies wholly outside the canvas. */
function offCanvas(ctx: CanvasRenderingContext2D, t: DOMMatrix, x: number, y: number, r: number): boolean {
  const sx = t.a * x + t.c * y + t.e;
  const sy = t.b * x + t.d * y + t.f;
  const sr = r * Math.hypot(t.a, t.b);
  return sx + sr < 0 || sy + sr < 0 || sx - sr > ctx.canvas.width || sy - sr > ctx.canvas.height;
}

/** KOMPLEKS-1: one complex: its levelled ground, building (or its scaffold), work on its modules, its next slot, demolition. */
function drawMacroComplex(ctx: CanvasRenderingContext2D, x: number, y: number, mk: ComplexMark, c: MacroComplex, damage: number, sealed: boolean, look: SiteArt, native: Biochem | null, work: readonly WorkOrder[], b: Body, r0: number, rotation: number, sg: SiteGround, prog: { tick: number; now: number } | null, stats: RenderStats) {
  // KI-0062: the look is the builder's (stored), never a later owner's.
  const own = c.art ?? look;
  const art: ComplexArt = { style: own.style, base: own.base, craft: own.craft, mark: own.mark ?? look.mark, foreign: native !== null && native !== own.base, family: c.family, width: mk.width, modules: c.modules, seed: c.seed, sealed, damage, color: (t) => BUILDING_STYLE[t].color };
  const mine = work.filter((o) => o.complex === c.id);
  const share = (o: WorkOrder | undefined) => (o ? Math.floor((o.done * 1000) / Math.max(1, o.work)) : 0);
  const hull = mine.find((o) => o.kind === 'hull');
  const frame = (m: Pick<ComplexMark, 'x' | 'y' | 'rot'>, f: () => void) => {
    ctx.save();
    ctx.translate(x + m.x, y + m.y);
    ctx.rotate(m.rot);
    f();
    ctx.restore();
  };
  frame(mk, () => {
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.lineWidth = Math.max(0.8, mk.u / 90);
    drawPad(ctx, mk, sealed);
    if (c.width === 0) {
      drawHullWork(ctx, art, mk.u, share(hull));
      stats.scaffolds = (stats.scaffolds ?? 0) + 1;
    } else {
      drawComplexCached(ctx, art, mk.u);
      const jobs = mine.filter((o) => o.kind === 'build' && o.after === undefined);
      let at = c.modules.length;
      for (const o of jobs) {
        const k = o.module === undefined ? at++ : c.modules.findIndex((m) => m.id === o.module);
        if (k >= 0 && k < mk.width * 5 && mk.u >= 20) drawBayWork(ctx, art, mk.u, k, share(o));
        stats.scaffolds = (stats.scaffolds ?? 0) + 1;
      }
      const raze = mine.find((o) => o.kind === 'demolish' && o.building === null);
      if (raze) drawRazing(ctx, mk.width, mk.u, share(raze));
    }
    const first = mine.find((o) => o.crew) ?? mine[0];
    if (first) {
      const k = first.kind === 'build' && first.after === undefined && first.module === undefined ? c.modules.length : -1;
      ctx.translate(k >= 0 && k < mk.width * 5 && mk.u > 60 ? bayX(mk.width, mk.u, k) : 0, 0);
      drawOrderBar(ctx, first, mk.u * COMPLEX_TOP, Math.max(18, Math.min(46, mk.u * 0.5)), Math.min(60, mk.u * 0.7), prog, stats);
    }
  });
  if (c.width > 0 && c.want) {
    // Enlarging: the scaffold stands only on the slots being added.
    const [s0, w0] = c.want;
    for (let k = s0; k < s0 + w0; k++) {
      if (k >= c.slot && k < c.slot + c.width) continue;
      const nk = placeFoot(b, r0, rotation, mk.sector, k, 1, sg);
      frame(nk, () => {
        ctx.strokeStyle = 'rgba(0,0,0,0.65)';
        ctx.lineWidth = Math.max(0.8, mk.u / 90);
        drawPad(ctx, nk, sealed);
        drawHullWork(ctx, { ...art, width: 1 }, mk.u, share(hull));
      });
      stats.scaffolds = (stats.scaffolds ?? 0) + 1;
    }
  }
  if (damage > 0) stats.damaged = (stats.damaged ?? 0) + 1;
  stats.archForms = (stats.archForms ?? 0) + 1;
  stats.buildingGroups++;
  stats.complexes = (stats.complexes ?? 0) + 1;
}

/** KOMPLEKS-1: the complex being placed over its real footprint, and the three slots of its sector (free, taken, locked). */
function drawGhost(ctx: CanvasRenderingContext2D, b: Body, x: number, y: number, r: number, rotation: number, g: Ghost, stats: RenderStats, look: SiteArt) {
  const sec = b.sectors[g.sector];
  if (!sec) return;
  const sg = siteGround(b, r);
  const sealed = isOcean(b, sec);
  macroSlots(b, sec).forEach((q, k) => {
    const m = placeFoot(b, r, rotation, g.sector, k, 1, sg);
    ctx.save();
    ctx.translate(x + m.x, y + m.y);
    ctx.rotate(m.rot);
    const w = m.u * 0.46;
    ctx.fillStyle = complexAtSlot(sec, k) ? 'rgba(200,170,110,0.85)' : q.usable ? 'rgba(127,216,143,0.85)' : 'rgba(150,80,70,0.85)';
    ctx.fillRect(-w, 3, 2 * w, Math.max(3, m.u * 0.045));
    if (m.u >= 26) {
      ctx.font = `600 ${Math.round(Math.max(9, Math.min(16, m.u * 0.16)))}px system-ui`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(String(k + 1), 0, 5 + Math.max(3, m.u * 0.045));
    }
    ctx.restore();
  });
  stats.ghost = 1;
  if (!g.foot) return;
  const m = placeFoot(b, r, rotation, g.sector, g.foot[0], g.foot[1], sg);
  const tint = g.ok ? '#7fd88f' : '#e46a5a';
  ctx.save();
  ctx.translate(x + m.x, y + m.y);
  ctx.rotate(m.rot);
  ctx.globalAlpha = 0.6;
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.lineWidth = Math.max(0.8, m.u / 90);
  drawPad(ctx, m, sealed);
  drawComplexCached(ctx, { ...look, family: g.family, width: g.foot[1], modules: g.modules.map((type) => ({ type })), seed: 1, sealed, damage: 0, color: () => tint, tint }, m.u);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = tint;
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-m.hw, -m.u * 0.52, m.hw * 2, m.u * 0.54);
  ctx.setLineDash([]);
  ctx.restore();
}

/** Buildings nobody's species is known for. */
const NO_LOOK: SiteArt = { style: 'lattice', base: 'carbon' };
const NO_OUTAGE: ReadonlySet<number> = new Set();
/** Unconnected own sectors, recomputed once per game hour (buildings and the grid change hourly). */
const outageCache = new WeakMap<GameState, Map<string, ReadonlySet<number>>>();
function outageSectors(state: GameState, b: Body, owner: Id, col: Colony): ReadonlySet<number> {
  let m = outageCache.get(state);
  if (!m) outageCache.set(state, (m = new Map()));
  const key = `${b.id}|${owner}|${Math.floor(state.tick / 60)}|${col.orders.length}`;
  let v = m.get(key);
  if (!v) {
    if (m.size > 32) m.clear();
    v = new Set(gridTopology(b, owner, col).unconnected);
    m.set(key, v);
  }
  return v;
}

/** Sector arc (px) from which buildings are drawn as procedural architecture. */
export const ARCH_MIN_ARC_PX = 36;
const ARCH_MAX_FORMS = 6;

/**
 * Close-zoom architecture of one sector: up to ARCH_MAX_FORMS forms side by
 * side along the surface (finished buildings by type with a count, then work
 * orders as scaffolds), standing on the ground and rotating with the sector.
 */
function drawSectorArchitecture(ctx: CanvasRenderingContext2D, gx: number, gy: number, a: number, arc: number, style: ArchStyle, entries: [BuildingType, number][], work: readonly WorkOrder[], damage: number, seed: number, stats: RenderStats, noPower = false, art?: ArtOpts) {
  // Work in progress always shows (up to 3 active orders); finished types fill the remaining places.
  // LOD inside the close level: as many forms as fit at >= 16 px each.
  const room = Math.max(1, Math.min(ARCH_MAX_FORMS, Math.floor(arc / 16)));
  const orders = work.slice(0, Math.min(3, room));
  const items: ({ type: BuildingType; count: number } | { order: WorkOrder })[] = [...entries.slice(0, room - orders.length).map(([type, count]) => ({ type, count })), ...orders.map((order) => ({ order }))];
  const m = items.length;
  const sw = Math.min(42, (arc * 0.92) / Math.max(1, m));
  // Label LOD: count labels only on forms wide enough to read and not under the HUD.
  const labels = sw >= 18 && !underHud(gx, gy, hudRects, sw * 2);
  ctx.save();
  ctx.translate(gx, gy);
  ctx.rotate(a + Math.PI / 2);
  ctx.lineWidth = Math.max(0.8, sw / 28);
  items.forEach((it, k) => {
    ctx.save();
    ctx.translate((k - (m - 1) / 2) * sw, 0);
    if ('order' in it) {
      const o = it.order;
      drawWorkOrder(ctx, style, o.building, sw, o.building ? BUILDING_STYLE[o.building].color : '#9e9e9e', Math.floor((o.done * 1000) / Math.max(1, o.work)), o.kind === 'demolish' || o.kind === 'excavate' ? o.kind : 'build');
      stats.scaffolds = (stats.scaffolds ?? 0) + 1;
    } else {
      drawArchBuildingCached(ctx, style, it.type, sw, BUILDING_STYLE[it.type].color, damage, seed * 13 + k, art);
      if (damage > 0) stats.damaged = (stats.damaged ?? 0) + 1;
      if (it.count > 1 && labels) {
        ctx.fillStyle = '#efe7d7';
        ctx.font = `${Math.round(Math.max(8, sw * 0.26))}px system-ui`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`×${it.count}`, 0, -formSize(it.type, sw).h * 1.5 - 2);
      }
    }
    ctx.restore();
    stats.archForms = (stats.archForms ?? 0) + 1;
    stats.buildingGroups++;
  });
  if (noPower) {
    ctx.translate(0, -sw * 1.9);
    drawOutage(ctx, Math.max(6, sw * 0.35));
    stats.outages = (stats.outages ?? 0) + 1;
  }
  ctx.restore();
}

/** Radius (fraction of r) of a depth below the surface in the underground band. */
function depthRadius(depthM: number): number {
  const dug = MAX_UNDERGROUND_SLOTS * SLOT_DEPTH_M;
  // KOMPLEKS-2.1: below the diggable slots the scale is tighter, down to the deepest veins.
  return 0.985 - 0.26 * Math.min(1, depthM / dug) - 0.22 * Math.min(1, Math.max(0, depthM - dug) / (DEEPEST_M - dug));
}

function ringSegment(ctx: CanvasRenderingContext2D, x: number, y: number, r0: number, r1: number, a0: number, a1: number) {
  ctx.beginPath();
  ctx.arc(x, y, r1, a0, a1);
  ctx.arc(x, y, r0, a1, a0, true);
  ctx.closePath();
}

/**
 * Underground layer view: the surface is dimmed and a band under the rim
 * shows, for the viewer's own sectors only, excavated slots (filled when
 * occupied) and diggable slots (faint); scanned deposits are drawn by app/veins. Other
 * sectors are shown as unknown (knowledge boundary).
 */
function drawUnderground(ctx: CanvasRenderingContext2D, b: Body, x: number, y: number, r: number, rotation: number, viewer: Id | null, stats: RenderStats, overlay: OverlayData | null = null, digs: (q: Sector) => boolean = (q) => !isOcean(b, q)) {
  const n = b.sectors.length;
  ctx.save();
  // Ground nobody scanned is dark, whoever owns it; only the read rock shows.
  ctx.fillStyle = '#0a0c11';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.985, 0, TAU);
  ctx.fill();
  if (overlay) drawScanned(ctx, overlay, { x, y, r, n, rotation }, depthRadius);
  for (let i = 0; i < n; i++) {
    const sec = b.sectors[i]!;
    const a0 = (i / n + rotation) * TAU;
    const a1 = ((i + 1) / n + rotation) * TAU;
    const pad = (a1 - a0) * 0.12;
    if (sec.owner === null || sec.owner !== viewer) {
      stats.undergroundUnknown++;
      continue;
    }
    if (!digs(sec) && !sec.excavatedSlots) continue;
    const max = maxUndergroundSlots(sec.undergroundDepthM);
    const types = (Object.entries(sec.undergroundBuildings) as [BuildingType, number][]).flatMap(([t, c]) => Array.from({ length: c }, () => t));
    for (let k = 0; k < max; k++) {
      const r1 = r * depthRadius(k * SLOT_DEPTH_M + 20);
      const r0 = r * depthRadius((k + 1) * SLOT_DEPTH_M - 20);
      ringSegment(ctx, x, y, r0, r1, a0 + pad, a1 - pad);
      if (k < sec.excavatedSlots) {
        const t = types[k];
        ctx.fillStyle = t ? BUILDING_STYLE[t].color : 'rgba(20,14,10,0.95)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,240,220,0.8)';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else {
        ctx.setLineDash([2, 3]);
        ctx.strokeStyle = 'rgba(255,240,220,0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.setLineDash([]);
      }
      stats.undergroundCells++;
    }
  }
  ctx.restore();
}

/**
 * Schematic cross-section of one sector (only when requested): crust with
 * underground slots, mantle and core. Interior layers are illustrative and
 * not simulated (labelled "şematik").
 */
function drawCutaway(ctx: CanvasRenderingContext2D, b: Body, x: number, y: number, r: number, index: number, rotation: number, viewer: Id | null, digs: (q: Sector) => boolean) {
  const n = b.sectors.length;
  const span = Math.max(1 / n, 0.05);
  const mid = (index + 0.5) / n;
  const a0 = (mid - span / 2 + rotation) * TAU;
  const a1 = (mid + span / 2 + rotation) * TAU;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, r, a0, a1);
  ctx.closePath();
  ctx.clip();
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, '#fff1c4');
  g.addColorStop(0.18, '#f2b45a');
  g.addColorStop(0.3, '#d9762e');
  g.addColorStop(0.32, '#b4532a');
  g.addColorStop(0.7, '#7a3218');
  g.addColorStop(0.72, '#6b5240');
  g.addColorStop(1, '#8a6a4e');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  const sec = b.sectors[index]!;
  if (sec.owner !== null && sec.owner === viewer && (digs(sec) || sec.excavatedSlots > 0)) {
    for (let k = 0; k < maxUndergroundSlots(sec.undergroundDepthM); k++) {
      ringSegment(ctx, x, y, r * depthRadius((k + 1) * SLOT_DEPTH_M - 20), r * depthRadius(k * SLOT_DEPTH_M + 20), a0 + (a1 - a0) * 0.3, a1 - (a1 - a0) * 0.3);
      ctx.fillStyle = k < sec.excavatedSlots ? 'rgba(20,14,10,0.95)' : 'rgba(255,255,255,0.12)';
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, r, a0, a1);
  ctx.closePath();
  ctx.stroke();
  if (r > 120) {
    ctx.fillStyle = '#ffffff';
    ctx.font = `${Math.round(Math.min(14, r / 22))}px system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const m = (mid + rotation) * TAU;
    for (const [f, label] of [
      [0.86, 'kabuk / yeraltı'],
      [0.52, 'manto (şematik)'],
      [0.15, 'çekirdek (şematik)'],
    ] as const) {
      ctx.fillText(label, x + Math.cos(m) * r * f, y + Math.sin(m) * r * f);
    }
  }
  ctx.restore();
}

/**
 * F6.3-07: smallest on-screen spacing (px) between profile samples above which the silhouette is
 * drawn as a quadratic curve through the sample midpoints instead of a polyline (no saw-tooth at
 * near zoom). The curve uses the same samples (deterministic); at a sample it sits at
 * (s[k-1] + 6 s[k] + s[k+1]) / 8, i.e. within an eighth of the local second difference of the
 * terrain query that anchors buildings, units and ghosts.
 */
export const PROFILE_SMOOTH_PX = 4;
type Pt = readonly [number, number];
/** Continue the current path through `pts` (smooth: quadratic through midpoints, ends exact). */
function runTo(ctx: CanvasRenderingContext2D, pts: Pt[], smooth: boolean, move: boolean): void {
  if (!pts.length) return;
  if (move) ctx.moveTo(pts[0]![0], pts[0]![1]);
  else ctx.lineTo(pts[0]![0], pts[0]![1]);
  if (!smooth || pts.length < 3) {
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]![0], pts[i]![1]);
    return;
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i]!;
    const q = pts[i + 1]!;
    ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  }
  const last = pts[pts.length - 1]!;
  ctx.lineTo(last[0], last[1]);
}
/** Smoothed value of a closed profile at sample k (what the curve passes through). */
export function smoothedAt(f: ArrayLike<number>, k: number): number {
  const n = f.length;
  return (f[(k - 1 + n) % n]! + 6 * f[k]! + f[(k + 1) % n]!) / 8;
}

/**
 * F6.3-CLOSE-01: samples of a closed profile that can reach the view. The viewport (plus `margin`) seen
 * from the body centre spans an angular interval (its corners bound it); samples outside it are off screen
 * whatever their radius. Null when the centre itself is inside the view (every sample may be visible).
 */
export function nearWindow(n: number, x: number, y: number, rotation: number, w: number, h: number, margin: number): ((k: number) => boolean) | null {
  if (x > -margin && x < w + margin && y > -margin && y < h + margin) return null;
  const c0 = Math.atan2(h / 2 - y, w / 2 - x);
  const wrap = (a: number) => a - TAU * Math.round(a / TAU);
  let lo = Infinity;
  let hi = -Infinity;
  for (const [cx, cy] of [[-margin, -margin], [w + margin, -margin], [-margin, h + margin], [w + margin, h + margin]] as const) {
    const d = wrap(Math.atan2(cy - y, cx - x) - c0);
    lo = Math.min(lo, d);
    hi = Math.max(hi, d);
  }
  const step = TAU / n;
  lo -= step;
  hi += step;
  return (k: number) => {
    const d = wrap((k / n + rotation) * TAU - c0);
    return d >= lo && d <= hi;
  };
}
/**
 * F6.3-CLOSE-01: a point of the drawn (smoothed) outline and its outward normal. The outline is a chain
 * of quadratics from midpoint to midpoint, each controlled by one sample, so this evaluates that exact
 * curve: flora, fauna and figures stand on the line the player sees (not on the raw sample, which sits
 * off the curve at every peak and trough), tilted to the local slope. `a` is the normal's screen angle.
 */
export function surfacePoint(p: Profile, turns: number, kind: 'top' | 'solid', x: number, y: number, r: number, rotation: number): { x: number; y: number; a: number; up: number; depthPx: number; liquid: boolean } {
  const n = p.n;
  const f = kind === 'top' ? p.top : p.solid;
  const u = turns * n;
  const k0 = Math.round(u);
  const t = u - k0 + 0.5;
  const pt = (k: number): Pt => {
    const i = ((k % n) + n) % n;
    const a = (k / n + rotation) * TAU;
    return [x + r * f[i]! * Math.cos(a), y + r * f[i]! * Math.sin(a)];
  };
  const pm = pt(k0 - 1);
  const pk = pt(k0);
  const pn = pt(k0 + 1);
  const m0x = (pm[0] + pk[0]) / 2;
  const m0y = (pm[1] + pk[1]) / 2;
  const m1x = (pk[0] + pn[0]) / 2;
  const m1y = (pk[1] + pn[1]) / 2;
  const s = 1 - t;
  const bx = s * s * m0x + 2 * s * t * pk[0] + t * t * m1x;
  const by = s * s * m0y + 2 * s * t * pk[1] + t * t * m1y;
  // Tangent (increasing angle); the outward normal is the tangent turned a quarter clockwise on screen.
  const tx = 2 * s * (pk[0] - m0x) + 2 * t * (m1x - pk[0]);
  const ty = 2 * s * (pk[1] - m0y) + 2 * t * (m1y - pk[1]);
  const i = ((k0 % n) + n) % n;
  const radial = (turns + rotation) * TAU;
  const a = tx === 0 && ty === 0 ? radial : Math.atan2(-tx, ty);
  return { x: bx, y: by, a, up: radial, depthPx: r * (smoothedAt(p.top, i) - smoothedAt(p.solid, i)), liquid: p.liquid[i] === 1 };
}

/** Off-screen samples of a smooth outline are joined by straight chords every COARSE_STRIDE samples. */
const COARSE_STRIDE = 8;

/**
 * Closed outline of a profile (radius factors at k/n of the body frame), rotated into the world frame.
 * Smooth (quadratic through the midpoints) where the samples can be seen; F6.3-CLOSE-01: off screen it is
 * a coarse polygon, so a near view clips with a few dozen curves instead of the whole body's.
 */
function profilePath(ctx: CanvasRenderingContext2D, f: Float32Array, x: number, y: number, r: number, rotation: number) {
  const n = f.length;
  ctx.beginPath();
  const smooth = (r * TAU) / n > PROFILE_SMOOTH_PX;
  if (!smooth) {
    for (let k = 0; k < n; k++) {
      const a = (k / n + rotation) * TAU;
      const rr = r * f[k]!;
      if (k === 0) ctx.moveTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
      else ctx.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
    }
    ctx.closePath();
    return;
  }
  const near = nearWindow(n, x, y, rotation, viewW, viewH, 64) ?? (() => true);
  const pt = (k: number): Pt => {
    const i = ((k % n) + n) % n;
    const rr = r * f[i]!;
    const a = (i / n + rotation) * TAU;
    return [x + rr * Math.cos(a), y + rr * Math.sin(a)];
  };
  const mid = (k: number): Pt => {
    const p = pt(k);
    const q = pt(k + 1);
    return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  };
  let open = false;
  let smoothPrev = false;
  for (let k = 0; k < n; k++) {
    if (near(k)) {
      // A quadratic from the midpoint before sample k to the one after it, controlled by sample k.
      const m0 = mid(k - 1);
      if (!open) ctx.moveTo(m0[0], m0[1]);
      else if (!smoothPrev) ctx.lineTo(m0[0], m0[1]);
      const p = pt(k);
      const m1 = mid(k);
      ctx.quadraticCurveTo(p[0], p[1], m1[0], m1[1]);
      open = true;
      smoothPrev = true;
    } else if (k % COARSE_STRIDE === 0 || near(k + 1) || smoothPrev || k === n - 1) {
      const p = pt(k);
      if (!open) ctx.moveTo(p[0], p[1]);
      else ctx.lineTo(p[0], p[1]);
      open = true;
      smoothPrev = false;
    }
  }
  ctx.closePath();
}

/** F6.3-07: on-screen radius from which the ground shows soil and rock strata. */
export const STRATA_MIN_PX = 1200;
const STRATA: readonly [number, string, string][] = [
  // [depth px, fill, edge line]
  [9, 'rgba(92,74,52,0.55)', 'rgba(150,122,86,0.55)'],
  [26, 'rgba(70,58,46,0.62)', 'rgba(118,98,76,0.5)'],
  [58, 'rgba(52,46,42,0.7)', 'rgba(96,84,72,0.45)'],
  [120, 'rgba(34,31,30,0.8)', 'rgba(70,62,56,0.4)'],
];
/** Samples over which a strata run thins to nothing at its ends (no vertical cut at a coast or the fog). */
const STRATA_TAPER = 6;
function drawStrata(ctx: CanvasRenderingContext2D, p: Profile, x: number, y: number, r: number, rotation: number, stats: RenderStats, seabedKnown: (k: number) => boolean, low = false): void {
  const n = p.n;
  const smooth = (r * TAU) / n > PROFILE_SMOOTH_PX;
  const pt = (k: number, f: number): Pt => {
    const a = (k / n + rotation) * TAU;
    return [x + r * f * Math.cos(a), y + r * f * Math.sin(a)];
  };
  // F6.3-CLOSE-01: only the arc that can reach the view (bands reach 120 px under the ground line).
  const near = nearWindow(n, x, y, rotation, viewW, viewH, 140);
  // Runs of visible land samples around the closed profile (a run may cross sample 0: unwrapped indices).
  // F6.3-CLOSE-01: the ground continues under a sea whose seabed the viewer knows (the same condition as
  // the seabed cross-section, so an unexplored sea floor is not revealed by the bands).
  const on = (k: number) => (p.liquid[k % n] === 0 || seabedKnown(k % n)) && (!near || near(k % n));
  const runs: [number, number][] = [];
  let s0 = -1;
  for (let k = 0; k < n && s0 < 0; k++) if (!on(k)) s0 = k;
  if (s0 < 0) runs.push([0, n]);
  else {
    let k0 = -1;
    for (let k = s0 + 1; k <= s0 + n; k++) {
      const v = k < s0 + n && on(k);
      if (v && k0 < 0) k0 = k;
      if (!v && k0 >= 0) {
        runs.push([k0, k - 1]);
        k0 = -1;
      }
    }
  }
  for (const [a0, a1] of runs) {
    let prev = 0;
    // Low quality: the two upper bands only, without edge lines.
    for (const [d, fill, edge] of low ? STRATA.slice(0, 2) : STRATA) {
      const fwd: Pt[] = [];
      const back: Pt[] = [];
      const whole = a1 - a0 >= n - 1;
      for (let k = a0 - 1; k <= a1 + 1; k++) {
        const kk = ((k % n) + n) % n;
        // Bands thicken and thin a little along the ground (deterministic, periodic around the body),
        // and thin out to the ground line over the last samples of a run.
        const end = whole ? 1 : Math.max(0, Math.min(1, (k - a0 + 1) / STRATA_TAPER, (a1 + 1 - k) / STRATA_TAPER));
        const wob = end * (1 + 0.25 * Math.sin((TAU * 37 * kk) / n + d) * Math.sin((TAU * 11 * kk) / n));
        fwd.push(pt(k, p.solid[kk]! - (prev * wob) / r));
        back.push(pt(k, p.solid[kk]! - (d * wob) / r));
      }
      ctx.beginPath();
      runTo(ctx, fwd, smooth, true);
      runTo(ctx, back.reverse(), smooth, false);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      prev = d;
      if (low) continue;
      ctx.beginPath();
      runTo(ctx, back.reverse(), smooth, true);
      ctx.strokeStyle = edge;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    stats.strata = (stats.strata ?? 0) + 1;
  }
}

const SEA_TINT: Record<string, string> = { water: '60,140,200', ammonia: '120,150,190', methane: '170,120,70', formamide: '120,170,110' };

/**
 * Seabed cross-section at the limb (F2.1-03): translucent liquid column over
 * the solid seabed line and a rock band beneath. Only sectors the viewer has
 * explored are shown; elsewhere the liquid stays opaque (seabed unknown).
 */
/** Smallest on-screen relief (px) worth a clipped silhouette, and smallest sea depth worth a seabed cross-section. */
const RELIEF_MIN_VISIBLE_PX = 2;
const SEABED_MIN_VISIBLE_PX = 3;

function drawSeabed(ctx: CanvasRenderingContext2D, b: Body, p: Profile, x: number, y: number, r: number, rotation: number, knows: (bodyId: Id, sector: number) => boolean, liquid: string) {
  const n = p.n;
  const sectors = b.sectors.length;
  const pt = (k: number, f: number): Pt => {
    const a = (k / n + rotation) * TAU;
    return [x + r * f * Math.cos(a), y + r * f * Math.sin(a)] as const;
  };
  // F6.3-CLOSE-01: only runs that can reach the view.
  const near = nearWindow(n, x, y, rotation, viewW, viewH, 64);
  const shown = (k: number) => p.liquid[k % n] === 1 && (!near || near(k % n)) && knows(b.id, Math.floor(((k % n) / n) * sectors));
  const smooth = (r * TAU) / n > PROFILE_SMOOTH_PX;
  ctx.save();
  for (let k = 0; k < n; k++) {
    if (!shown(k) || shown(k - 1 + n)) continue;
    let e = k;
    while (e - k < n - 1 && shown(e + 1)) e++;
    const tint = SEA_TINT[liquid] ?? SEA_TINT.water;
    // Liquid column: lighter at the surface, darker towards the seabed.
    const mid = Math.floor((k + e + 1) / 2) % n;
    const [sx, sy] = pt(mid, p.top[mid]!);
    const [bx, by] = pt(mid, p.solid[mid]!);
    const g = ctx.createLinearGradient(sx, sy, bx, by);
    g.addColorStop(0, `rgba(${tint},0.55)`);
    g.addColorStop(1, `rgba(${tint},0.92)`);
    const run = (f: Float32Array, d = 0, back = false): Pt[] => {
      const out: Pt[] = [];
      for (let j = k; j <= e + 1; j++) out.push(pt(j, f[j % n]! - d));
      return back ? out.reverse() : out;
    };
    ctx.beginPath();
    runTo(ctx, run(p.top), smooth, true);
    runTo(ctx, run(p.solid, 0, true), smooth, false);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    // Rock beneath the seabed line (band thickness in pixels, not in radius).
    const band = Math.min(0.02, 18 / r);
    ctx.beginPath();
    runTo(ctx, run(p.solid), smooth, true);
    runTo(ctx, run(p.solid, band, true), smooth, false);
    ctx.closePath();
    ctx.fillStyle = 'rgba(58,46,38,0.95)';
    ctx.fill();
    ctx.beginPath();
    runTo(ctx, run(p.solid), smooth, true);
    ctx.strokeStyle = 'rgba(170,138,104,0.95)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Liquid surface line.
    ctx.beginPath();
    runTo(ctx, run(p.top), smooth, true);
    ctx.strokeStyle = `rgba(${tint},1)`;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Close-zoom biota along the visible rim (F2.1-02/05): flora of each known
 * sector by its family and cover, regional fauna and a few silhouettes of
 * the population's species. Only sectors the viewer knows, on bodies whose
 * biosphere the viewer knows; sprites come from bounded caches.
 */
function drawBiota(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  b: Body,
  p: Profile,
  x: number,
  y: number,
  r: number,
  rotation: number,
  knows: (bodyId: Id, sector: number) => boolean,
  opts: RenderOptions,
  stats: RenderStats,
) {
  const biota = opts.biota!;
  const n = b.sectors.length;
  const env = knownEnv(b, state, opts.viewer ?? null);
  const dpr = Math.min(2, opts.pxScale ?? 1);
  const frame = Math.floor(opts.now / 140);
  const unit = Math.min(1, r / 2400);
  const at = (turns: number, kind: 'top' | 'solid') => surfacePoint(p, turns, kind, x, y, r, rotation);
  const visible = (q: { x: number; y: number }, m = 60) => q.x > -m && q.y > -m && q.x < viewW + m && q.y < viewH + m;
  const put = (img: HTMLCanvasElement, q: { x: number; y: number; a: number }, w: number, h: number, lift = 0, west = false) => {
    ctx.save();
    ctx.translate(q.x + Math.cos(q.a) * lift, q.y + Math.sin(q.a) * lift);
    ctx.rotate(q.a + Math.PI / 2);
    // Sprites look toward rising angles; whoever moves the other way is mirrored (KOMPLEKS-3).
    if (west) ctx.scale(-1, 1);
    ctx.drawImage(img as unknown as CanvasImageSource, -w / 2, -h, w, h);
    ctx.restore();
  };
  const arcPx = (TAU * r) / n;
  // Flora (only with a known biosphere).
  const eco = env?.life ? ecologyOf(b) : null;
  if (env?.life && eco) {
    // As many of a sector's fixed places as the zoom has room for (KOMPLEKS-3: zooming in only adds plants).
    const share = Math.max(1, Math.min(PLANTS_PER_SECTOR, Math.floor(arcPx / 14))) / PLANTS_PER_SECTOR;
    for (let i = 0; i < n; i++) {
      const sec = b.sectors[i]!;
      if (sec.flora <= 0 || !knows(b.id, i)) continue;
      if (!visible(at((i + 0.5) / n, 'top'), arcPx)) continue;
      const fam = floraFamily(b, sec);
      if (!fam) continue;
      const wet = fam === 'underwater';
      if (wet && r <= 120) continue;
      for (const f of plantsOf(eco, b.id, n, i, fam, sec.flora, share)) {
        const q = at(f.turns, wet ? 'solid' : 'top');
        if (!visible(q) || (wet && q.depthPx < 6)) continue;
        let h = Math.max(7, 34 * unit) * HABITS[f.habit].k * f.size;
        if (wet) h = Math.min(h * 1.3, q.depthPx * 0.85);
        const img = biota.floraSprite(eco, f.habit, f.variant, h, dpr);
        // F6.3-CLOSE-01: plants grow mostly upward (a third of the slope's tilt), rooted on the drawn line:
        // the base is sunk by what the tilt difference lifts off the downhill side.
        const slope = Math.atan2(Math.sin(q.a - q.up), Math.cos(q.a - q.up));
        const w = h * HABITS[f.habit].w;
        const sink = Math.min(h * 0.3, h * 0.6 * Math.abs(Math.sin(slope * 0.65))) + 1;
        const a = q.up + slope * 0.35;
        ctx.save();
        ctx.translate(q.x - Math.cos(a) * sink, q.y - Math.sin(a) * sink);
        ctx.rotate(a + Math.PI / 2);
        // Current or wind bends the image from its root; no extra sprites.
        ctx.transform(1, 0, Math.sin(opts.now / (wet ? 900 : 1500) + f.turns * 400) * (wet ? 0.1 : 0.025), 1, 0, 0);
        ctx.drawImage(img as unknown as CanvasImageSource, -w / 2, -h, w, h);
        ctx.restore();
        stats.flora++;
      }
    }
    // Degraded / desertified ground (F3.0-04/06): a dry tint along known land sectors with poor soil.
    for (let i = 0; i < n; i++) {
      const sec = b.sectors[i]!;
      if (sec.soil >= 700 || !knows(b.id, i) || isLiquidSector(b, sec)) continue;
      const mid = at((i + 0.5) / n, 'top');
      if (!visible(mid, arcPx)) continue;
      ctx.save();
      ctx.strokeStyle = `rgba(196, 160, 104, ${(((700 - sec.soil) / 700) * 0.65).toFixed(3)})`;
      ctx.lineWidth = Math.max(2, 7 * unit);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let k = 0; k <= 6; k++) {
        const q = at((i + k / 6) / n, 'top');
        if (k === 0) ctx.moveTo(q.x, q.y);
        else ctx.lineTo(q.x, q.y);
      }
      ctx.stroke();
      ctx.restore();
      stats.degraded = (stats.degraded ?? 0) + 1;
    }
    // Regional fauna roles (a silhouette per role near its range); hunted-out ranges show none.
    for (const { profile, look } of biota.faunaOf(b)) {
      if (!knows(b.id, profile.sector)) continue;
      const fsec = b.sectors[profile.sector]!;
      if (fsec.fauna * 1000 < faunaCap(b, fsec) * 150) continue;
      const hsh = hash32(b.id, profile.sector, 13);
      const phase = opts.now / 2600 + (hsh % 100);
      const wobble = Math.sin(phase) * 0.35;
      const q = at((profile.sector + 0.5 + wobble) / n, profile.medium === 'liquid' ? 'solid' : 'top');
      if (!visible(q)) continue;
      const h = Math.max(9, 30 * unit) * (0.6 + profile.size * 0.25);
      let lift = 0;
      if (profile.medium === 'air') lift = h * 2.2 + Math.sin(opts.now / 700 + hsh) * h * 0.3;
      else if (profile.medium === 'liquid') {
        if (r <= 120 || q.depthPx < h * 1.1) continue;
        lift = q.depthPx * 0.45;
      }
      const motion = profile.medium === 'air' ? 'fly' : profile.medium === 'liquid' ? 'swim' : 'walk';
      const img = biota.creature(look, look.motions.includes(motion) ? motion : 'idle', frame + (hsh & 7), h, dpr);
      put(img, q, h * 1.6, h, lift, Math.cos(phase) < 0);
      stats.fauna++;
    }
  }
  if (b.atmosphereKm > 0) drawWeather(ctx, state, b, at, x, y, visible, arcPx, unit, knows, env?.liquid ?? null, opts, stats);
  // Population: a few silhouettes of the owning species in known, populated sectors (swimmers in the water itself).
  if (r >= BIOTA_MIN_PX * 1.4) {
    for (let i = 0; i < n; i++) {
      const sec = b.sectors[i]!;
      if (sec.owner === null || sec.population <= 0 || (sec.owner !== opts.viewer && !(knows(b.id, i) && frameSightFn(state, opts.viewer).live(b.id, i)))) continue;
      if (!visible(at((i + 0.5) / n, 'top'), arcPx)) continue;
      const design = designOf(state, sec.owner);
      // KOLONİ-1: nobody walks about where the people cannot live in the open: they are under the roof of their kit.
      if (sec.camp && !openHab(design, b)) continue;
      const look = biota.lookOf(design);
      const swims = speciesSwims(design);
      const count = Math.min(3, 1 + Math.floor(Math.log10(1 + sec.population) / 2));
      for (let j = 0; j < count; j++) {
        const hsh = hash32(b.id, i * 8 + j, 21);
        const phase = opts.now / 3000 + (hsh % 628) / 100;
        const roam = Math.sin(phase) * 0.3;
        const turns = (i + (j + 0.5) / count + roam / count) / n;
        const top = at(turns, 'top');
        const wet = top.liquid && swims;
        const q = wet ? at(turns, 'solid') : top;
        if (!visible(q) || (top.liquid ? !swims : look.habitat === 'aquatic')) continue;
        // TERRAIN-1: swimmers keep inside the water column, each at its own depth.
        const full = Math.max(9, 26 * unit) * look.sizeK;
        const h = wet ? Math.min(full, q.depthPx * 0.7) : full;
        if (h < 4) continue;
        const lift = wet ? (q.depthPx - h) * (0.15 + ((hsh >>> 12) % 100) / 150 + Math.sin(opts.now / 900 + (hsh % 77)) * 0.04) : 0;
        if (wet) stats.swimmers = (stats.swimmers ?? 0) + 1;
        const img = biota.creature(look, wet && look.motions.includes('swim') ? 'swim' : look.motions.includes('walk') ? 'walk' : look.motions[look.motions.length - 1]!, frame + (hsh & 7), h, dpr);
        put(img, wet ? { ...q, a: q.up } : q, h * 1.6, h, lift, Math.cos(phase) < 0);
        stats.creatures++;
      }
    }
  }
}

const PRECIP_RGB: Record<string, string> = { water: '170, 200, 255', methane: '235, 190, 120', ammonia: '190, 225, 255', formamide: '210, 235, 160', none: '200, 210, 225' };

/**
 * Close-zoom regional weather (F3.0-06): presentation only, from the same
 * deterministic weatherKind the simulation uses; never changes the sim.
 * Only known sectors are drawn (no fog leak); 'low' detail keeps only haze
 * bands (fog, dust, cloud), 'high' adds animated precipitation streaks.
 */
function drawWeather(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  b: Body,
  at: (turns: number, kind: 'top' | 'solid') => { x: number; y: number; a: number; up: number },
  cx: number,
  cy: number,
  visible: (q: { x: number; y: number }, m?: number) => boolean,
  arcPx: number,
  unit: number,
  knows: (bodyId: Id, sector: number) => boolean,
  liquid: string | null,
  opts: RenderOptions,
  stats: RenderStats,
) {
  const n = b.sectors.length;
  const detail = opts.weatherDetail ?? 'high';
  const rgb = PRECIP_RGB[liquid ?? 'none'] ?? PRECIP_RGB.none!;
  let kind: WeatherKind = 'none';
  for (let i = 0; i < n; i++) {
    if (i % WEATHER_REGION === 0 || i === 0) kind = weatherKind(b, i, state.tick);
    if (kind === 'none' || kind === 'clear' || !knows(b.id, i)) continue;
    const mid = at((i + 0.5) / n, 'top');
    if (!visible(mid, arcPx)) continue;
    // F6.3-CLOSE-01: the veil follows the drawn (smoothed) ground at a fixed height, sampled every
    // ~24 px so it reads as a soft curve instead of a thick polyline across the scene.
    const steps = Math.max(4, Math.min(48, Math.ceil(arcPx / 24)));
    // The base height is a running mean of the ground (a wider window for high cloud), so a veil does
    // not copy every bump of the terrain below it.
    const band = (alt: number, width: number, color: string, win: number) => {
      const qs: { x: number; y: number; up: number; d: number }[] = [];
      for (let k = -win; k <= steps + win; k++) {
        const q = at((i + k / steps) / n, 'top');
        qs.push({ x: q.x, y: q.y, up: q.up, d: Math.cos(q.up) * (q.x - cx) + Math.sin(q.up) * (q.y - cy) });
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let k = 0; k <= steps; k++) {
        let sum = 0;
        for (let j = 0; j <= 2 * win; j++) sum += qs[k + j]!.d;
        const q = qs[k + win]!;
        const lift = alt + sum / (2 * win + 1) - q.d;
        const px = q.x + Math.cos(q.up) * lift;
        const py = q.y + Math.sin(q.up) * lift;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };
    ctx.save();
    ctx.lineCap = 'round';
    // F5.1-02: a soft, thin veil (the review found the old band too heavy); butt caps avoid blobs between sectors.
    ctx.lineCap = 'butt';
    // Thin layers (the near view's 10 px grey cloud band cut across the scene: CLOSE review).
    if (kind === 'fog') band(6 * unit, Math.max(2, 7 * unit), 'rgba(225, 230, 240, 0.12)', 1);
    else if (kind === 'dust') band(14 * unit, Math.max(2, 8 * unit), 'rgba(205, 165, 105, 0.14)', 2);
    else band(70 * unit, Math.max(1.5, 3.5 * unit), kind === 'storm' ? 'rgba(120, 125, 140, 0.32)' : 'rgba(220, 225, 235, 0.2)', Math.min(steps, 12));
    stats.weather = (stats.weather ?? 0) + 1;
    if ((kind === 'rain' || kind === 'storm') && detail === 'high') {
      const streaks = kind === 'storm' ? 10 : 6;
      const len = Math.max(5, 16 * unit);
      ctx.strokeStyle = `rgba(${rgb}, ${kind === 'storm' ? 0.55 : 0.4})`;
      ctx.lineWidth = Math.max(1, 1.6 * unit);
      ctx.beginPath();
      for (let j = 0; j < streaks; j++) {
        const hsh = hash32(b.id, i * 32 + j, 31);
        const q = at((i + (j + 0.5) / streaks) / n, 'top');
        // Fall from the cloud base to the ground, looping; slanted by the wind.
        const phase = ((opts.now / (kind === 'storm' ? 420 : 650) + (hsh % 1000) / 1000) % 1 + 1) % 1;
        const alt = 64 * unit * (1 - phase);
        const slant = kind === 'storm' ? 0.5 : 0.25;
        const tx = -Math.sin(q.up);
        const ty = Math.cos(q.up);
        const x0 = q.x + Math.cos(q.up) * alt;
        const y0 = q.y + Math.sin(q.up) * alt;
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 - Math.cos(q.up) * len + tx * len * slant, y0 - Math.sin(q.up) * len + ty * len * slant);
      }
      ctx.stroke();
      stats.weather = (stats.weather ?? 0) + streaks;
    }
    ctx.restore();
  }
}

/**
 * F6.3-04 (KI-0061): a large preview of a complex in a card, from the same art
 * renderer as the map (its stored art, else the owner's). DOM canvas
 * drawn once per card render; the map LOD is not changed.
 */
export const CARD_PREVIEW_W = 210;
export const CARD_PREVIEW_H = 70;
export function cardPreview(state: GameState, owner: Id | null, c: Pick<ComplexArt, 'family' | 'width' | 'modules'> & { seed?: number }, opts: { sealed?: boolean; art?: SiteArt; ghost?: boolean | null; damage?: number } = {}): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  cv.width = CARD_PREVIEW_W * dpr;
  cv.height = CARD_PREVIEW_H * dpr;
  cv.className = 'card-preview';
  cv.dataset.role = 'card-preview';
  const ctx = cv.getContext('2d');
  if (!ctx) return cv;
  ctx.scale(dpr, dpr);
  ctx.fillStyle = opts.sealed ? '#13232b' : '#1a1612';
  ctx.fillRect(0, 0, CARD_PREVIEW_W, CARD_PREVIEW_H);
  const ground = CARD_PREVIEW_H - 8;
  ctx.fillStyle = opts.sealed ? '#2c3e44' : '#3a3026';
  ctx.fillRect(0, ground, CARD_PREVIEW_W, CARD_PREVIEW_H - ground);
  // The largest size that shows the whole building.
  const u = Math.min((CARD_PREVIEW_W - 12) / (c.width * COMPLEX_FILL), (ground - 4) / COMPLEX_TOP);
  const tint = opts.ghost == null ? undefined : opts.ghost ? '#7fd88f' : '#e46a5a';
  ctx.translate(CARD_PREVIEW_W / 2, ground);
  drawComplexCached(ctx, { ...(opts.art ?? siteArt(state, owner) ?? NO_LOOK), family: c.family, width: c.width, modules: c.modules, seed: c.seed ?? 1, sealed: !!opts.sealed, damage: opts.damage ?? 0, color: (t) => BUILDING_STYLE[t].color, ...(tint ? { tint } : {}) }, u);
  return cv;
}

/** BİLİM-1: one module with its built-in equipment, large (equipment list, research cards). */
export function fittedPreview(state: GameState, owner: Id | null, type: BuildingType, fits: readonly FitId[], w = 46, h = 40, sealed = false, clear = false): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  cv.width = w * dpr;
  cv.height = h * dpr;
  const ctx = cv.getContext('2d');
  if (!ctx) return cv;
  ctx.scale(dpr, dpr);
  // `clear`: only the module, for a picture with a ground of its own.
  if (!clear) {
    ctx.fillStyle = sealed ? '#13232b' : '#1a1612';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = sealed ? '#2c3e44' : '#3a3026';
    ctx.fillRect(0, h - 5, w, 5);
  }
  ctx.translate(w / 2, h - 5);
  ctx.lineWidth = 0.8;
  const u = Math.min(w * 0.56, h * 0.62);
  drawFitted(ctx, { ...(siteArt(state, owner) ?? NO_LOOK), sealed, color: (t) => BUILDING_STYLE[t].color }, type, fits, u, u);
  return cv;
}
