import type { PlainObject } from '../paths.ts';
import { CONFIG_VERSION } from '../types.ts';

/** Turns a config of one version into the next version's shape. */
export type Migration = (config: PlainObject) => PlainObject;

/**
 * `MIGRATIONS[n]` upgrades a version-n config to version n + 1. Version 1 is the first, so there
 * are none yet. When the config shape changes: bump `CONFIG_VERSION`, add the step here and a
 * config of the old shape to the migration tests, so links shared before keep working.
 */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {};

export type MigrationResult = { ok: true; config: PlainObject } | { ok: false; error: string };

/** Brings a config of any earlier version up to `target`, one step at a time. */
export function migrate(
  input: PlainObject,
  migrations: Readonly<Record<number, Migration>> = MIGRATIONS,
  target: number = CONFIG_VERSION,
): MigrationResult {
  const { version } = input;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { ok: false, error: "It has no version number, so it isn't a customchart config." };
  }
  if (version > target) {
    return {
      ok: false,
      error: 'It was made with a newer version of customchart. Reload the page to get it.',
    };
  }
  let config = input;
  for (let from = version; from < target; from += 1) {
    const step = migrations[from];
    if (!step) return { ok: false, error: `There is no upgrade from version ${String(from)}.` };
    config = { ...step(config), version: from + 1 };
  }
  return { ok: true, config };
}
