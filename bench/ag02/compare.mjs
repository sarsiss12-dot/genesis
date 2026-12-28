import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const json = async name => JSON.parse(await readFile(new URL(name, import.meta.url), 'utf8'));
const [before, after] = await Promise.all([json('capture-before.json'), json('capture-after.json')]);
assert.deepEqual(before.errors, []);
assert.deepEqual(after.errors, []);
assert.deepEqual(Object.keys(before.scenes), Object.keys(after.scenes));
for (const [id, a] of Object.entries(before.scenes)) {
  const b = after.scenes[id];
  assert.equal(a.terrainJobs, 0, id + ' before terrain jobs');
  assert.equal(b.terrainJobs, 0, id + ' after terrain jobs');
  for (const k of ['seed', 'tick', 'rotation0', 'climate', 'camera', 'viewport', 'hud', 'activity', 'fixture', 'traces', 'symbols']) {
    assert.deepEqual(a[k], b[k], id + ' ' + k);
  }
  for (const k of ['archForms', 'buildingGroups', 'flora', 'mines', 'sky', 'traces']) {
    assert.deepEqual(a.stats[k], b.stats[k], id + ' ' + k);
  }
}
const scenePairs = Object.keys(before.scenes).length;
const shots = new URL('../../docs/screenshots/AG-02-VISUAL/', import.meta.url);
const [farBefore, farAfter] = await Promise.all(['before', 'after'].map(kind => readFile(new URL(kind + '/normal-far.png', shots))));
const normalFarPngMatch = farBefore.equals(farAfter);
assert(normalFarPngMatch, 'Still world at far LOD should have the same PNG');
const growth = [1, 3, 5, 10, 15].map(n => {
  const id = 'modules-' + String(n).padStart(2, '0');
  return { n, before: before.scenes[id].form.lit, after: after.scenes[id].form.lit };
});
for (let i = 1; i < growth.length; i++) assert(growth[i].after > growth[i - 1].after);
console.log(scenePairs, 'matched pairs. Growth coverage (permille):', growth);

const { environment, runs } = await json('perf-results.json');
assert.equal(runs.length, 48);
const median = values => {
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
const p95 = values => values.slice().sort((a, b) => a - b)[Math.floor(0.95 * values.length)];
const groups = new Map();
for (const r of runs) {
  const key = [r.distance, r.probes, r.activity].join(':');
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(r);
}
const summary = [...groups].map(([scenario, group]) => {
  assert.deepEqual(group.map(r => [r.repetition, r.build]), [['AB', 'before'], ['AB', 'after'], ['BA', 'after'], ['BA', 'before']]);
  const { local, probes, chosenRadius, complexes, modules } = group[0].initial;
  const { firstTick, endTick } = group[0].replay;
  for (const r of group) {
    assert.deepEqual(
      [r.initial.local, r.initial.probes, r.initial.chosenRadius, r.initial.complexes, r.initial.modules, r.replay.firstTick, r.replay.endTick],
      [local, probes, chosenRadius, complexes, modules, firstTick, endTick],
      scenario,
    );
  }
  const stats = build => {
    const rows = group.filter(r => r.build === build);
    const medianOf = fn => median(rows.map(fn));
    const time = (metric, percentile) => medianOf(r => r.measured.fpsAndTimes[metric][percentile]);
    return {
      fps: medianOf(r => r.measured.fpsAndTimes.fps),
      frameMs: { p50: time('frameMs', 'p50'), p95: time('frameMs', 'p95') },
      tickMs: { p50: time('tickMs', 'p50'), p95: time('tickMs', 'p95') },
      renderMs: { p50: time('renderMs', 'p50'), p95: time('renderMs', 'p95') },
      replayMs: {
        frameP50: median(rows.flatMap(r => r.replay.frames)), frameP95: p95(rows.flatMap(r => r.replay.frames)),
        tickP50: median(rows.flatMap(r => r.replay.ticks)), tickP95: p95(rows.flatMap(r => r.replay.ticks)),
      },
      jsHeapMiB: medianOf(r => r.jsHeapUsedBytes / 2 ** 20),
      cache: {
        complexBakes: medianOf(r => r.measured.cache.complex.draws - r.initial.cache.complex.draws),
        floraHits: medianOf(r => r.measured.cache.flora.hits - r.initial.cache.flora.hits),
        floraMisses: medianOf(r => r.measured.cache.flora.misses - r.initial.cache.flora.misses),
      },
    };
  };
  return { scenario, before: stats('before'), after: stats('after') };
});
await writeFile(new URL('summary.json', import.meta.url), JSON.stringify({ scenePairs, normalFarPngMatch, growth, environment, summary }, null, 2) + '\n');
console.table(summary.map(({ scenario, before, after }) => ({
  scenario, FPS_A: before.fps.toFixed(1), FPS_B: after.fps.toFixed(1),
  live95_A: before.frameMs.p95.toFixed(1), live95_B: after.frameMs.p95.toFixed(1),
  replay95_A: before.replayMs.frameP95.toFixed(1), replay95_B: after.replayMs.frameP95.toFixed(1),
})));
