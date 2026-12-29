import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { coreSector, reconcileAll } from '../src/sim/economy';
import type { Body, GameState, Id, WorldConfig } from '../src/sim/types';

export function testConfig(over: Partial<WorldConfig> = {}): WorldConfig {
  return { ...DEFAULT_CONFIG, seed: 'test-seed', ...over };
}

/**
 * Remove fields added after a schema so a state can be compared with what
 * older code produced: spin (schema 3, F2.0-01), climates and species
 * (schema 4, F2.0-03/04), flora, life/knowledge and the explore flag
 * (schema 5, F2.1-01/06; schema-4 species designs are restored by the caller),
 * fauna, soil and the species life cycle (schema 6, F3.0; life ledgers cannot
 * be stripped back: classic worlds have life null), the life clock and the
 * state controller (schema 7, F4.0-01).
 */
export function stripNewerFields(state: unknown, toSchema: number): Record<string, unknown> {
  const s = structuredClone(state) as { schema: number; species?: unknown; bodies: { sectors: Record<string, unknown>[] }[]; states: Record<string, unknown>[]; units: Record<string, unknown>[] } & Record<string, unknown>;
  s.schema = toSchema;
  for (const b of s.bodies as unknown as Record<string, unknown>[]) {
    if (toSchema < 3) delete b.spin;
    if (toSchema < 4) delete b.climate;
  }
  if (toSchema < 30) delete (s.config as { nearAsteroids?: boolean } | undefined)?.nearAsteroids;
  // ASTEROİT-1.1: a setting of new worlds only, as nearAsteroids is; without near small bodies it lays nothing (tests/asteroit11).
  if (toSchema < 30) delete (s.config as { richStones?: boolean } | undefined)?.richStones;
  if (toSchema < 4) {
    delete s.species;
    for (const x of s.states) delete x.speciesIndex;
  }
  if (toSchema < 6) {
    for (const b of s.bodies)
      for (const sec of b.sectors) {
        delete sec.fauna;
        delete sec.soil;
      }
    for (const sp of (s.species ?? []) as { design: Record<string, unknown> }[]) delete sp.design.lifecycle;
    const cfg = s.config as { species?: Record<string, unknown> } | undefined;
    if (cfg?.species) delete cfg.species.lifecycle;
  }
  if (toSchema < 5) {
    for (const b of s.bodies) for (const sec of b.sectors) delete sec.flora;
    for (const x of s.states) {
      delete x.life;
      delete x.known;
    }
    for (const u of s.units) delete u.explore;
  }
  if (toSchema < 9) {
    for (const x of s.states) {
      delete x.research;
      const life = x.life as { colonies: { powerOrder: string[] }[] } | null | undefined;
      for (const c of life?.colonies ?? []) c.powerOrder = c.powerOrder.filter((u) => u !== 'lab');
    }
  }
  if (toSchema < 7) {
    delete s.lifeNext;
    for (const x of s.states) {
      delete x.controller;
      delete x.assayed;
    }
    for (const u of s.units) delete u.surveyEnd;
    for (const sp of (s.species ?? []) as Record<string, unknown>[]) delete sp.style;
  }
  return s as unknown as Record<string, unknown>;
}

/** Declared test setup: only the first depot is left (scattered starts get a store in their far part). */
export function onlyCoreDepot(state: GameState, body: Body, owner: Id): void {
  const core = coreSector(body, owner);
  for (const q of body.sectors) {
    if (q.owner !== owner || q.index === core || !q.buildings.storage) continue;
    delete q.buildings.storage;
    for (const c of q.macro ?? []) c.modules = c.modules.filter((m) => m.type !== 'storage');
  }
  reconcileAll(state);
}
