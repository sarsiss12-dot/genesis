/**
 * Name registry rules (F3.0-07, GEN-WORLD-08). Deterministic and locale-free
 * so every client agrees:
 * - cleanName: trims, collapses spaces, drops control characters, max 32.
 * - normalizeName: the comparison key (case, Turkish dotted/dotless i and
 *   diacritics folded, punctuation ignored): "Işık", "ISIK" and "işik" clash.
 * - uniqueName: a name already taken gets " II", " III", ... (deterministic).
 * - generateName: a pronounceable name from any random source: the pregame
 *   dice uses its own UI randomness, never the simulation's streams.
 * Namespaces: species and state names are one in-game namespace per world;
 * species templates are a separate namespace (local device storage).
 * Future name fields (planets, colonies, ships...) follow the same rules.
 */
import type { GameState } from './types';

export const NAME_MAX = 32;

export function cleanName(raw: string): string {
  return (
    raw
      // eslint-disable-next-line no-control-regex -- removing control characters is the point
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, NAME_MAX)
      .trim()
  );
}

export function normalizeName(raw: string): string {
  return cleanName(raw)
    .replace(/[İIı]/g, 'i')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

const ROMAN = ['II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

/** The name itself if free, else the first free "name II", "name III"...; then a number. */
export function uniqueName(name: string, taken: ReadonlySet<string>): string {
  const base = cleanName(name) || 'Adsız';
  if (!taken.has(normalizeName(base))) return base;
  for (const r of ROMAN) {
    const v = `${base.slice(0, NAME_MAX - r.length - 1)} ${r}`;
    if (!taken.has(normalizeName(v))) return v;
  }
  for (let k = 11; ; k++) {
    const v = `${base.slice(0, NAME_MAX - String(k).length - 1)} ${k}`;
    if (!taken.has(normalizeName(v))) return v;
  }
}

/** A small registry: claim() returns the (possibly suffixed) name and reserves it. */
export class NameRegistry {
  private taken = new Set<string>();
  has(name: string): boolean {
    return this.taken.has(normalizeName(name));
  }
  claim(name: string): string {
    const v = uniqueName(name, this.taken);
    this.taken.add(normalizeName(v));
    return v;
  }
}

const ONSET = ['', 'b', 'd', 'k', 'l', 'm', 'n', 'r', 's', 't', 'v', 'z', 'th', 'sh', 'kr', 'dr', 'vel', 'or'];
const VOWEL = ['a', 'e', 'i', 'o', 'u', 'ae', 'ia', 'y'];
const CODA = ['', '', 'n', 'r', 's', 'l', 'th', 'k', 'x'];

/** A pronounceable 2–3 syllable name; `next` returns values in [0, 1). */
export function generateName(next: () => number): string {
  const pick = <T>(a: readonly T[]) => a[Math.min(a.length - 1, Math.floor(next() * a.length))]!;
  const n = 2 + (next() < 0.4 ? 1 : 0);
  let s = '';
  for (let i = 0; i < n; i++) s += pick(ONSET) + pick(VOWEL) + (i === n - 1 ? pick(CODA) : '');
  s = s.slice(0, 14);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Name clashes in a (loaded) world: species or state names that normalize to
 * the same key. Old saves are never renamed silently; callers show a warning.
 */
export function nameConflicts(state: Pick<GameState, 'species' | 'states'>): string[] {
  const out: string[] = [];
  const check = (kind: string, names: readonly string[]) => {
    const seen = new Map<string, string>();
    for (const n of names) {
      const k = normalizeName(n);
      const prev = seen.get(k);
      if (prev !== undefined) out.push(`${kind} adı çakışıyor: "${prev}" ve "${n}"`);
      else seen.set(k, n);
    }
  };
  check('Tür', state.species.map((s) => s.design.name));
  check('Devlet', state.states.map((s) => s.name));
  return out;
}
