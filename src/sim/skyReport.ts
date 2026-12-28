/**
 * BİLİM-2 (DEC-0121): what the sky screen shows, read from the same rules the observing hour uses (sim/sky): every
 * observatory tile with its people, power, instruments and the sky over it now, and every body the state knows of with
 * its next step and what holds that step up. Read only. Bodies nobody has found are never named, counted or hinted at.
 */
import { gridHour, labInput } from './economy';
import { hasFit } from './fits';
import { colonyFlows } from './life';
import { bodyPositions, findBody, timeAt } from './orbit';
import { labStaff } from './research';
import { hasTech } from './researchState';
import { aboveHorizon, arcLeft, arraysOf, effortOf, hardness, nextStep, REACH, reaches, scopesOf, sightOf, siteSky, SKY_TOOLS, skyLevel, SPECTRUM_LOSS, stepCost, stepGain, uncertainty, type Scope, type SiteSky, type SkyLevel, type SkyStep, type SkyTool } from './sky';
import type { Body, GameState, Id, PoliticalState, SciencePoints, SkyPlan } from './types';

export type SiteHalt = 'crew' | 'power' | 'broken' | 'off' | null;
export interface SiteLine {
  bodyId: Id;
  sector: number;
  count: number;
  staff: number;
  power: number;
  condition: number;
  sky: SiteSky;
  sea: boolean;
  tools: SkyTool[];
  /** Built, but not (yet) working: why. */
  halt: SiteHalt;
}
/** Why the next step does not go on now. */
export type SkyHold =
  | { kind: 'tech'; tech: string }
  | { kind: 'none' }
  | { kind: 'halt'; halt: Exclude<SiteHalt, null> }
  | { kind: 'tool'; tool: SkyTool }
  | { kind: 'glare' }
  | { kind: 'behind' }
  | { kind: 'day' }
  | { kind: 'weather' }
  | { kind: 'horizon' }
  | { kind: 'off' }
  | { kind: 'arc'; hours: number }
  | null;
export interface TargetLine {
  id: Id;
  level: SkyLevel;
  read: boolean;
  step: SkyStep | null;
  /** Milli observatory-hours of the running step: done and needed. */
  done: number;
  need: number;
  uncertainty: number;
  seen: number | null;
  hold: SkyHold;
  /** What this hour is worth (milli), and with it the hours of clear sight still needed. */
  now: number;
  hours: number | null;
  gain: SciencePoints | null;
}
export interface SkyReport {
  plan: SkyPlan;
  sites: SiteLine[];
  scopes: Scope[];
  targets: TargetLine[];
}

/** What the plain need of a step asks for that no observatory here has. */
function toolFor(step: SkyStep, hard: number, scopes: readonly Scope[]): SkyTool {
  if (step === 'read' && !scopes.some((s) => s.tools.spectrograph)) return 'spectrograph';
  const has = (t: SkyTool) => scopes.some((s) => s.tools[t]);
  if (!has('telescope') && hard <= REACH.telescope - (step === 'read' ? SPECTRUM_LOSS : 0)) return 'telescope';
  return step !== 'read' && hard <= REACH.infrared && !has('infrared') ? 'infrared' : 'array';
}

export function skyReport(state: GameState, st: PoliticalState): SkyReport {
  const out: SkyReport = { plan: st.skyPlan ?? {}, sites: [], scopes: [], targets: [] };
  for (const col of st.life?.colonies ?? []) {
    const body = findBody(state, col.bodyId)!;
    const f = colonyFlows(state, st, col);
    const inp = labInput(body, st, col, gridHour(state, body, st, col, state.tick, false, f.staffing, f.powerStaff), f, state.tick);
    out.scopes.push(...scopesOf(st, body, inp));
    const staff = labStaff(st, inp);
    const seen = new Set<number>();
    inp.labs.forEach((l, i) => {
      if (l.building !== 'observatory' || l.sector === undefined) return;
      seen.add(l.sector);
      const crew = Math.floor((staff[i]! * (l.share ?? 1000)) / 1000);
      out.sites.push(lineOf(state, body, l.sector, l.count, crew, l.power, l.condition));
    });
    // Switched off by hand: it stands there and does nothing.
    for (const s of body.sectors) {
      if (s.owner !== st.id || seen.has(s.index)) continue;
      const n = (s.macro ?? []).reduce((a, c) => a + c.modules.filter((m) => m.type === 'observatory').length, 0);
      if (n) out.sites.push({ ...lineOf(state, body, s.index, n, 0, 0, 1000 - s.damage), halt: 'off' });
    }
  }
  if (!st.sky) return out;
  const pos = bodyPositions(state.bodies, timeAt(state.tick));
  const own = new Set((st.life?.colonies ?? []).map((c) => c.bodyId));
  for (const b of state.bodies) {
    const lv = skyLevel(st, b);
    if (b.kind === 'star' || own.has(b.id) || lv === 0 || lv === 4) continue;
    out.targets.push(targetOf(state, st, b, lv, pos, out));
  }
  return out;
}
function lineOf(state: GameState, body: Body, sector: number, count: number, staff: number, power: number, condition: number): SiteLine {
  const s = body.sectors[sector]!;
  const mods = (s.macro ?? []).flatMap((c) => c.modules).filter((m) => m.type === 'observatory' && !m.off);
  return {
    bodyId: body.id,
    sector,
    count,
    staff,
    power,
    condition,
    sky: siteSky(body, sector, state.tick),
    sea: s.elevationM < body.seaLevelM,
    tools: SKY_TOOLS.filter((t) => mods.some((m) => hasFit(m, t))),
    halt: condition <= 0 ? 'broken' : power <= 0 ? 'power' : staff <= 0 ? 'crew' : null,
  };
}
function targetOf(state: GameState, st: PoliticalState, b: Body, lv: SkyLevel, pos: ReturnType<typeof bodyPositions>, rep: SkyReport): TargetLine {
  const e = st.sky![String(b.id)] ?? { level: 0 as const, progress: 0 };
  const step = nextStep(st, b);
  const line: TargetLine = { id: b.id, level: lv, read: !!e.read, step, done: e.progress, need: 0, uncertainty: uncertainty(e), seen: e.seen ?? null, hold: null, now: 0, hours: null, gain: step ? stepGain(b, step) : null };
  if (!step) {
    if (!e.read) line.hold = { kind: 'tech', tech: lv === 2 ? 'C_CELESTIAL' : 'C_ASTRONOMY' };
    return line;
  }
  const from = rep.scopes[0]?.body ?? findBody(state, state.species[st.speciesIndex]!.homeBodyId)!;
  const star = state.bodies.find((x) => x.kind === 'star');
  line.need = stepCost(step, hardness(sightOf(pos, from, b, star).dist, b.radiusKm)) * 1000;
  if (!rep.scopes.length) {
    const halt = rep.sites.find((s) => s.halt)?.halt;
    line.hold = halt ? { kind: 'halt', halt } : hasTech(st, 'C_OBSERVATION') ? { kind: 'none' } : { kind: 'tech', tech: 'C_OBSERVATION' };
    return line;
  }
  const n = arraysOf(rep.scopes);
  // A body nobody has found is not betrayed by what it hides (UZAY-ARAÇ-1.1 C, sim/skyField).
  const block = state.bodies.filter((x) => skyLevel(st, x) >= 3);
  let hard = 99;
  let up = false;
  let dark = false;
  let clear = false;
  let why: 'glare' | 'behind' | null = null;
  for (const s of rep.scopes) {
    const sight = sightOf(pos, s.body, b, star, block);
    const h = hardness(sight.dist, b.radiusKm);
    hard = Math.min(hard, h);
    why = sight.why;
    if (!aboveHorizon(s, sight.back, timeAt(state.tick))) continue;
    up = true;
    const sky = siteSky(s.body, s.sector!, state.tick);
    if (!sky.air || !sky.sun || sky.light > 0) dark = true;
    if (sky.light > 0) clear = true;
    line.now += effortOf(s, sky, step, h, sight, n).work;
  }
  const left = Math.max(0, line.need - e.progress);
  line.hours = line.now > 0 ? Math.ceil(left / line.now) : null;
  const plan = rep.plan;
  if (plan.target !== b.id && (step === 'find' ? plan.scan === false : plan.track === false)) line.hold = { kind: 'off' };
  else if (!reaches(rep.scopes, step, hard)) line.hold = { kind: 'tool', tool: toolFor(step, hard, rep.scopes) };
  // Everything measured, but the arc is still too short to close the orbit.
  else if (left === 0 && step === 'orbit' && arcLeft(e, false, state.tick) > 0) line.hold = { kind: 'arc', hours: Math.ceil(arcLeft(e, false, state.tick) / 60) };
  else if (line.now > 0) line.hold = null;
  else if (why) line.hold = { kind: why };
  else line.hold = !up ? { kind: 'horizon' } : !dark ? { kind: 'day' } : !clear ? { kind: 'weather' } : { kind: 'horizon' };
  return line;
}
