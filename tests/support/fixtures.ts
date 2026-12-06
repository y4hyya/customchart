import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { StudioConfig } from '../../src/config/types.ts';

const DIRECTORY = join(import.meta.dirname, '..', 'fixtures', 'configs');

export interface ConfigFixture {
  name: string;
  config: StudioConfig;
}

/** Round-trip fixtures: every JSON file in tests/fixtures/configs. */
export function readConfigFixtures(): ConfigFixture[] {
  return readdirSync(DIRECTORY)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .map((file) => ({
      name: file.replace(/\.json$/, ''),
      config: JSON.parse(readFileSync(join(DIRECTORY, file), 'utf8')) as StudioConfig,
    }));
}
