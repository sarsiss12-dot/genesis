import { DEFAULT_CONFIG } from '../sim/worldgen';
import type { WorldConfig } from '../sim/types';
import { Game } from './game';
import { layoutSystem, renderTime } from './scale';
import { Pregame } from './pregame';
import { readSlot } from '../persist/storage';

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

if (params.has('seed')) startGame(config);
else {
  const pg = new Pregame(document.body, {
    base: config,
    store: localStorage,
    onStart: (cfg) => startGame(cfg),
    ...(readSlot('quick') ? { onLoadSave: () => startGame(config, true) } : {}),
  });
  (window as unknown as { __genesisPregame: unknown }).__genesisPregame = pg;
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js').catch((err: unknown) => console.warn('SW registration failed', err));
}
