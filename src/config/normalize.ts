import { deepEqual, getPath, isPlainObject, leafPaths, type PlainObject } from './paths.ts';

/**
 * Returns only the parts of `value` that differ from `defaults`, or `undefined` when nothing
 * differs. Keys come out in the defaults' order (extra keys last), so the same options always
 * produce the same config and the same generated code, whatever order they were edited in.
 */
export function diffAgainst(defaults: unknown, value: unknown): unknown {
  if (!isPlainObject(value)) {
    return deepEqual(defaults, value) ? undefined : value;
  }
  const base = isPlainObject(defaults) ? defaults : {};
  const result: PlainObject = {};
  for (const key of orderedKeys(base, value)) {
    if (value[key] === undefined) continue;
    const difference = diffAgainst(base[key], value[key]);
    if (difference !== undefined) result[key] = difference;
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

/** `diffAgainst` for an options object: always returns an object (empty when all defaults). */
export function normalizeOptions<T extends object>(defaults: unknown, value: T): T {
  return (diffAgainst(defaults, value) ?? {}) as T;
}

function orderedKeys(base: PlainObject, value: PlainObject): string[] {
  const keys = Object.keys(base).filter((key) => key in value);
  for (const key of Object.keys(value)) if (!(key in base)) keys.push(key);
  return keys;
}

export interface LeafChange {
  path: string;
  previous: unknown;
  next: unknown;
}

/** Leaf-level differences between two option patches (arrays and functions count as leaves). */
export function diffLeaves(previous: unknown, next: unknown): LeafChange[] {
  const paths = new Set([...leafPaths(previous), ...leafPaths(next)]);
  const changes: LeafChange[] = [];
  for (const path of paths) {
    const before = getPath(previous, path);
    const after = getPath(next, path);
    if (!deepEqual(before, after)) changes.push({ path, previous: before, next: after });
  }
  return changes;
}
