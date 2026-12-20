/**
 * Canonical serialization: object keys sorted, arrays in order, -0 written as
 * 0, non-finite numbers and undefined array slots rejected. Two structurally
 * equal values always produce the same string, so its hash identifies state.
 */
import { sha256Hex } from './sha256';

export function canonicalize(value: unknown): string {
  return write(value, '$');
}

function write(value: unknown, path: string): string {
  if (value === null) return 'null';
  switch (typeof value) {
    case 'boolean':
      return value ? 'true' : 'false';
    case 'number':
      if (!Number.isFinite(value)) throw new Error(`canonicalize: non-finite number at ${path}`);
      return Object.is(value, -0) ? '0' : JSON.stringify(value);
    case 'string':
      return JSON.stringify(value);
    case 'object': {
      if (Array.isArray(value)) {
        const parts: string[] = [];
        for (let i = 0; i < value.length; i++) {
          if (value[i] === undefined) throw new Error(`canonicalize: undefined array element at ${path}[${i}]`);
          parts.push(write(value[i], `${path}[${i}]`));
        }
        return `[${parts.join(',')}]`;
      }
      const obj = value as Record<string, unknown>;
      const keys = Object.keys(obj)
        .filter((k) => obj[k] !== undefined)
        .sort();
      return `{${keys.map((k) => `${JSON.stringify(k)}:${write(obj[k], `${path}.${k}`)}`).join(',')}}`;
    }
    default:
      throw new Error(`canonicalize: unsupported ${typeof value} at ${path}`);
  }
}

/** SHA-256 hex hash of the canonical form of `value`. */
export function canonicalHash(value: unknown): string {
  return sha256Hex(canonicalize(value));
}
