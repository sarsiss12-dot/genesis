import { traceMarks } from './traces';
import { drawnSymbols } from './mapSymbols';
import { DEFAULT_CONFIG } from '../sim/worldgen';
import { relay } from '../persist/storesMigration';
import { equipAll } from '../sim/fits';
import type { MaterialMap, QualityMap, WorldConfig } from '../sim/types';
import { Game } from './game';
import { cardPreview, siteGround } from './render';
import { complexSpriteStats } from './complexArt';
import { isOcean } from '../sim/coords';
import { layoutSystem, renderTime, unitAnchor } from './scale';
import { reliefScale, surfaceFactor } from './relief';
import { complexAtSlot, macroSlots, nearestFoot } from '../sim/macro';
import { planFound } from '../sim/complexes';
import { Pregame } from './pregame';
import { MainMenu } from './menu';
import { readSlot } from '../persist/storage';
import { envMarks, veinMarks } from './veins';

const params = new URLSearchParams(location.search);
const num = (k: string, d: number) => (params.has(k) ? Number(params.get(k)) : d);
const config: WorldConfig = {
  ...DEFAULT_CONFIG,
  seed: params.get('seed') ?? 'genesis',
  starCount: num('stars', 1) as WorldConfig['starCount'],
  planetCount: num('planets', DEFAULT_CONFIG.planetCount),
  maxMoonsPerPlanet: num('moons', DEFAULT_CONFIG.maxMoonsPerPlanet),
  asteroidCount: num('asteroids', DEFAULT_CONFIG.asteroidCount),
  startPopulation: num('pop', DEFAULT_CONFIG.startPopulation),
  meteorsPerDay: num('meteors', 2),
};

const el = (id: string) => document.getElementById(id)!;

/**
 * Start the game. With a `seed` URL parameter the world starts at once (tests,
 * measurements, shared links: classic start, F0/F1.0 behaviour); otherwise the
 * pregame species creator is shown first (F2.0-07).
 */
function startGame(config: WorldConfig, loadQuick = false): void {
  let game: Game;
  try {
    game = new Game(el('view') as HTMLCanvasElement, el('hud'), el('details'), el('perf'), config);
    if (loadQuick) game.load();
    else if (!params.has('seed')) game.hudUi.showFirstDecision();
    const speed = num('speed', 1);
    game.setSpeed(speed);
    game.start();
    // Test/measurement hook (read-only helpers used by e2e/*.mjs).
    (window as unknown as { __genesis: unknown }).__genesis = {
      game,
      config,
      homeScreen: () => {
        const vis = layoutSystem(game.state, renderTime(game.state, game.clock.alpha)).get(game.state.homeBodyId)!;
        return {
          ...game.camera.worldToScreen(vis),
          r: vis.r * game.camera.zoom,
        };
      },
      /** Screen point of the drawn ground of a tile at `frac` of its width, `up` px above it. */
      /** YERSEC-04: the "?" marks of the last drawn frame. */
      traceMarks,
      groundScreen: (bodyId: number, sector: number, frac = 0.5, up = 0) => {
        const vis = layoutSystem(game.state, renderTime(game.state, game.clock.alpha)).get(bodyId)!;
        const body = game.state.bodies.find((b) => b.id === bodyId)!;
        const ang = (sector + frac) / body.sectors.length;
        const r = vis.r * siteGround(body, vis.r * game.camera.zoom).at(ang) + up / game.camera.zoom;
        const a = (ang + vis.rotation) * Math.PI * 2;
        return game.camera.worldToScreen({ x: vis.x + Math.cos(a) * r, y: vis.y + Math.sin(a) * r });
      },
      /** A unit's drawn anchor on the screen, with the radii (px) of the ground and the visible top under it. */
      unitScreen: (id: number) => {
        const u = game.state.units.find((q) => q.id === id)!;
        const body = game.state.bodies.find((b) => b.id === u.bodyId)!;
        const vis = layoutSystem(game.state, renderTime(game.state, game.clock.alpha)).get(body.id)!;
        const z = game.camera.zoom;
        const w = unitAnchor(game.state, body, vis, u, z);
        const sc = reliefScale(vis.r * z);
        return { ...game.camera.worldToScreen(w), r: Math.hypot(w.x - vis.x, w.y - vis.y) * z, solid: vis.r * z * surfaceFactor(body, u.angle, 'solid', sc), top: vis.r * z * surfaceFactor(body, u.angle, 'top', sc) };
      },
      /** The own place nearest to the core where `width` slots can be founded (the panel's own rule). */
      freePlace: (width: number) => {
        const me = game.player;
        const body = game.state.bodies.find((b) => b.id === game.state.homeBodyId)!;
        const core = body.sectors.filter((q) => q.owner === me).sort((a, b) => b.population - a.population || a.index - b.index)[0]!;
        const at = nearestFoot(body, me, core.index, width, (q) => planFound(game.state, me!, body.id, q.index, null, width, [{ type: 'housing', n: 1 }], 'life').ok);
        return at && { bodyId: body.id, ...at };
      },
      /** Declared test set-up: the own colony has so much of these classes, laid out over its stores like an older save's stock. */
      setStock: (mats: MaterialMap, quality?: QualityMap) => {
        const st = game.state.states.find((s) => s.id === game.player)!;
        const col = st.life!.colonies[0]!;
        const all = { stock: { ...col.stock, ...mats }, ...(quality ? { quality } : {}) };
        const loose = col.stores.find((s) => s.loose)?.loose;
        col.stores = [];
        relay(game.state, st, game.state.bodies.find((b) => b.id === col.bodyId)!, col, all);
        if (loose && col.stores[0]) col.stores[0].loose = loose;
      },
      /** Declared test set-up: the own plants carry the equipment the own technologies open (BİLİM-1). */
      equip: () => equipAll(game.state, game.state.states.find((s) => s.id === game.player)!),
      /** Deposit symbols of the last drawn frame (KOMPLEKS-2.1). */
      veinMarks: () => [...veinMarks()],
      /** Role discs of the last drawn frame. */
      symbolMarks: () => [...drawnSymbols()],
      envMarks: () => [...envMarks()],
      /** Free slots of a tile that can carry a complex. */
      freeSlots: (bodyId: number, sector: number) => {
        const body = game.state.bodies.find((b) => b.id === bodyId)!;
        const sec = body.sectors[sector]!;
        return macroSlots(body, sec).filter((q, k) => q.usable && !complexAtSlot(sec, k)).length;
      },
      /** Drawn form of a standing complex: opaque share, centre height and a hash of the picture (KOMPLEKS-3 checks). */
      complexForm: (id: number) => {
        for (const b of game.state.bodies)
          for (const q of b.sectors) {
            const c = q.macro?.find((x) => x.id === id);
            if (!c) continue;
            const cv = cardPreview(game.state, q.owner, c, { sealed: isOcean(b, q) });
            const d = cv.getContext('2d')!.getImageData(0, 0, cv.width, cv.height).data;
            let lit = 0;
            let hash = 7;
            for (let k = 0; k < d.length; k += 4) {
              if (Math.abs(d[k]! - d[0]!) + Math.abs(d[k + 1]! - d[1]!) + Math.abs(d[k + 2]! - d[2]!) > 24) lit++;
              hash = (Math.imul(hash, 31) + d[k]! * 65536 + d[k + 1]! * 256 + d[k + 2]!) | 0;
            }
            return { lit: Math.round((lit * 4000) / d.length), hash, sprites: complexSpriteStats() };
          }
        return null;
      },
      /** Pictures of vehicles made and used (ARAÇ-TASARIM-3 checks). */
      vehicleSprites: () => ({ made: game.vehicleSprites.made, used: game.vehicleSprites.used, direct: game.vehicleSprites.direct, stood: game.vehicleSprites.stood, kept: game.vehicleSprites.size }),
      workload: () => ({
        bodies: game.state.bodies.length,
        sectors: game.state.bodies.reduce((a, b) => a + b.sectors.length, 0),
        units: game.state.units.length,
        meteors: game.state.meteors.length,
        impacts: game.state.impacts.length,
        tick: game.state.tick,
        speed: game.clock.speed,
        zoom: game.camera.zoom,
        viewport: {
          w: game.camera.width,
          h: game.camera.height,
          dpr: devicePixelRatio,
        },
        render: game.lastRenderStats,
        art: { ...game.art.stats },
      }),
    };
  } catch (err) {
    el('hud').textContent = `Başlatılamadı: ${(err as Error).message}`;
    throw err;
  }
}

/**
 * Normal first entry: the main menu (F2.1-07). "Yeni Oyun" opens the pregame
 * creator (kept while going back and forth, no data loss); "Devam Et" loads
 * the quick save. Shared seed links (?seed=...) still start at once.
 */
function showMenu(): void {
  let pg: Pregame | null = null;
  const menu = new MainMenu(document.body, {
    hasSave: readSlot('quick') !== null,
    onNew: () => {
      menu.hide();
      if (pg) pg.show();
      else {
        pg = new Pregame(document.body, {
          base: config,
          store: localStorage,
          onStart: (cfg) => {
            menu.close();
            startGame(cfg);
          },
          onBack: () => menu.show(),
        });
        (window as unknown as { __genesisPregame: unknown }).__genesisPregame = pg;
      }
    },
    onContinue: () => {
      menu.close();
      pg?.close();
      startGame(config, true);
    },
  });
  (window as unknown as { __genesisMenu: unknown }).__genesisMenu = menu;
}

if (params.has('seed')) startGame(config);
else showMenu();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js').catch((err: unknown) => console.warn('SW registration failed', err));
}
