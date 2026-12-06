/**
 * Small helpers for reading and writing nested option objects by dotted path
 * ('grid.vertLines.color'). Option objects only ever contain plain objects, arrays,
 * primitives and functions, so these stay deliberately simple.
 */

export type PlainObject = Record<string, unknown>;

export function isPlainObject(value: unknown): value is PlainObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function getPath(source: unknown, path: string): unknown {
  let current = source;
  for (const key of path.split('.')) {
    if (!isPlainObject(current)) return undefined;
    current = current[key];
  }
  return current;
}

/** Sets a value, creating intermediate objects. Mutates `target` (fine on immer drafts). */
export function setPath(target: PlainObject, path: string, value: unknown): void {
  const keys = path.split('.');
  const last = keys.pop();
  if (last === undefined) return;
  let current = target;
  for (const key of keys) {
    const next = current[key];
    if (isPlainObject(next)) {
      current = next;
    } else {
      const created: PlainObject = {};
      current[key] = created;
      current = created;
    }
  }
  current[last] = value;
}

/** Deletes a value and removes any parent objects left empty. Mutates `target`. */
export function unsetPath(target: PlainObject, path: string): void {
  const keys = path.split('.');
  const parents: PlainObject[] = [];
  let current: PlainObject = target;
  for (const key of keys.slice(0, -1)) {
    const next = current[key];
    if (!isPlainObject(next)) return;
    parents.push(current);
    current = next;
  }
  const last = keys[keys.length - 1];
  if (last === undefined) return;
  Reflect.deleteProperty(current, last);
  for (let index = parents.length - 1; index >= 0; index -= 1) {
    const parent = parents[index];
    const key = keys[index];
    if (parent === undefined || key === undefined) break;
    const child = parent[key];
    if (isPlainObject(child) && Object.keys(child).length === 0) {
      Reflect.deleteProperty(parent, key);
    } else {
      break;
    }
  }
}

export function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, index) => deepEqual(item, b[index]));
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keysA = Object.keys(a).filter((key) => a[key] !== undefined);
    const keysB = Object.keys(b).filter((key) => b[key] !== undefined);
    return keysA.length === keysB.length && keysA.every((key) => deepEqual(a[key], b[key]));
  }
  return false;
}

/** Deep copy of plain data. Functions are copied by reference. */
export function deepClone<T>(value: T): T {
  if (Array.isArray(value)) return value.map((item: unknown) => deepClone(item)) as T;
  if (isPlainObject(value)) {
    const copy: PlainObject = {};
    for (const [key, item] of Object.entries(value)) copy[key] = deepClone(item);
    return copy as T;
  }
  return value;
}

/** Every leaf path (non-object value) in `source`. Arrays count as leaves. */
export function leafPaths(source: unknown, prefix = ''): string[] {
  if (!isPlainObject(source)) return prefix === '' ? [] : [prefix];
  const paths: string[] = [];
  for (const [key, value] of Object.entries(source)) {
    if (value === undefined) continue;
    const path = prefix === '' ? key : `${prefix}.${key}`;
    if (isPlainObject(value)) paths.push(...leafPaths(value, path));
    else paths.push(path);
  }
  return paths;
}
