/**
 * Local species templates (F2.0-06, v2 since F2.1-01; GEN-BIO-06 partial): a versioned JSON
 * document holding one species design (biology, anatomy, traits and its
 * appearance: colour and anatomy parts). Untrusted on load: every field is
 * validated and invalid data is rejected with a readable reason. Templates
 * are separate from world saves; sharing/export is out of scope.
 */
import { canonicalize } from '../sim/canonical';
import { canonicalDesign, isDesignV1, upgradeDesign, validateSpecies, type SpeciesDesign } from '../sim/species';

export const TEMPLATE_FORMAT = 'genesis-species';
/** 1: F2.0 slot anatomy. 2 (F2.1-01): diet + parametric body plan. 3 (F3.0-03): life-cycle profile. Older templates are converted on load. */
export const TEMPLATE_VERSION = 3;

const V1_KEYS = ['name', 'color', 'biochem', 'solvent', 'metabolism', 'habitat', 'anatomy', 'traits', 'pointBudget', 'fantasy'] as const;
const V1_SLOTS = ['body', 'locomotion', 'manipulator', 'covering', 'senses'];

export interface SpeciesTemplate {
  format: typeof TEMPLATE_FORMAT;
  version: number;
  design: SpeciesDesign;
}

export class TemplateError extends Error {
  constructor(
    readonly code: 'parse' | 'format' | 'version-newer' | 'version-invalid' | 'invalid',
    message: string,
  ) {
    super(message);
    this.name = 'TemplateError';
  }
}

/** Serialise a valid design. Throws for an invalid one (never writes bad templates). */
export function serializeTemplate(design: SpeciesDesign): string {
  const v = validateSpecies(design);
  if (v.errors.length) throw new TemplateError('invalid', `geçersiz tür: ${v.errors.join('; ')}`);
  const t: SpeciesTemplate = { format: TEMPLATE_FORMAT, version: TEMPLATE_VERSION, design: canonicalDesign(design) };
  return canonicalize(t);
}

/** Parse and validate an untrusted template text. */
export function parseTemplate(text: string): SpeciesDesign {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new TemplateError('parse', 'şablon geçerli JSON değil');
  }
  if (typeof raw !== 'object' || raw === null || (raw as Record<string, unknown>).format !== TEMPLATE_FORMAT) throw new TemplateError('format', 'bu bir GENESIS tür şablonu değil');
  const t = raw as Record<string, unknown>;
  if (!Number.isSafeInteger(t.version) || (t.version as number) < 1) throw new TemplateError('version-invalid', `geçersiz şablon sürümü: ${String(t.version)}`);
  if ((t.version as number) > TEMPLATE_VERSION) throw new TemplateError('version-newer', `şablon sürümü ${String(t.version)} bu oyundan yeni (desteklenen ${TEMPLATE_VERSION})`);
  let d = t.design;
  if (typeof d !== 'object' || d === null || Array.isArray(d)) throw new TemplateError('invalid', 'şablonda tür verisi yok');
  if (t.version === 1) {
    // F2.0 template: strict v1 shape check, then convert (new parts get defaults).
    const extra = Object.keys(d).filter((k) => !(V1_KEYS as readonly string[]).includes(k));
    if (extra.length) throw new TemplateError('invalid', `bilinmeyen alan(lar): ${extra.join(', ')}`);
    const an = (d as { anatomy?: unknown }).anatomy;
    if (!isDesignV1(d) || typeof an !== 'object' || an === null || !V1_SLOTS.every((k) => typeof (an as Record<string, unknown>)[k] === 'string') || Object.keys(an).length !== V1_SLOTS.length || !Array.isArray(d.traits))
      throw new TemplateError('invalid', 'v1 şablonunun anatomisi bozuk');
    d = upgradeDesign(d);
  } else if (t.version === 2) {
    // F2.1 template: the life-cycle profile (F3.0-03) did not exist; it becomes 'balanced'.
    if ('lifecycle' in d) throw new TemplateError('invalid', 'v2 şablonunda yaşam döngüsü alanı olamaz');
    d = { ...d, lifecycle: 'balanced' };
  }
  const v = validateSpecies(d);
  if (v.errors.length) throw new TemplateError('invalid', `geçersiz tür: ${v.errors.join('; ')}`);
  return canonicalDesign(structuredClone(d) as SpeciesDesign);
}

/** Minimal storage interface (localStorage in the browser, a Map in tests). */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  readonly length: number;
  key(index: number): string | null;
}

const PREFIX = 'genesis.species.';

/** Template names stored locally, sorted. */
export function listTemplates(store: KeyValueStore): string[] {
  const out: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (k?.startsWith(PREFIX)) out.push(k.slice(PREFIX.length));
  }
  return out.sort();
}

export function saveTemplate(store: KeyValueStore, name: string, design: SpeciesDesign): void {
  const n = name.trim();
  if (!n || n.length > 32) throw new TemplateError('invalid', 'şablon adı 1–32 karakter olmalı');
  store.setItem(PREFIX + n, serializeTemplate(design));
}

/** Load a stored template; corrupted entries throw TemplateError (they are never used silently). */
export function loadTemplate(store: KeyValueStore, name: string): SpeciesDesign {
  const text = store.getItem(PREFIX + name);
  if (text === null) throw new TemplateError('format', `şablon bulunamadı: ${name}`);
  return parseTemplate(text);
}

export function deleteTemplate(store: KeyValueStore, name: string): void {
  store.removeItem(PREFIX + name);
}
