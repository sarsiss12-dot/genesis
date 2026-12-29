/**
 * ASTEROİT-1.1: the hours in which a route is searched, on a saved state (AST_DUMP of ast1nat). ST_IN: the state; ST_H: hours to run;
 * ST_OUT: a line with every hour over 50 ms and the hash at the end, so that two builds can be compared for time and for being the same.
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Session } from '../src/sim/session';

it('stall', () => {
  const s = new Session(JSON.parse(readFileSync(process.env.ST_IN!, 'utf8')));
  const all: number[] = [];
  const heavy: unknown[] = [];
  for (let h = 0; h < Number(process.env.ST_H ?? 24); h++) {
    const t = performance.now();
    s.run(60);
    const ms = performance.now() - t;
    all.push(ms);
    if (ms > 50) heavy.push([h, Math.round(ms), s.state.states.flatMap((x) => (x.runs ?? []).map((r) => `${x.id}:${r.note}`)).join('|')]);
  }
  all.sort((a, b) => a - b);
  const q = (p: number) => Math.round(10 * all[Math.min(all.length - 1, Math.floor(p * all.length))]!) / 10;
  const line = { in: process.env.ST_IN!.split('/').pop(), hours: all.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1), sum: Math.round(all.reduce((a, b) => a + b, 0)), hash: s.hash(), heavy };
  if (process.env.ST_OUT) appendFileSync(process.env.ST_OUT, `${JSON.stringify(line)}\n`);
  expect(all.length).toBeGreaterThan(0);
}, 900_000);
