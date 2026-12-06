/** `base`, or `base-2`, `base-3`… whichever isn't taken. */
export function uniqueId(base: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  if (!used.has(base)) return base;
  for (let index = 2; ; index += 1) {
    const id = `${base}-${String(index)}`;
    if (!used.has(id)) return id;
  }
}

/** `prefix1`, `prefix2`… the first that isn't taken. */
export function nextId(prefix: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  for (let index = 1; ; index += 1) {
    const id = `${prefix}${String(index)}`;
    if (!used.has(id)) return id;
  }
}
