import type { RuntimeDefaults } from './defaults.ts';
import { normalizeOptions } from './normalize.ts';
import type { StudioConfig } from './types.ts';

/** Strips every value that equals the library default, so the config holds only real choices. */
export function normalizeConfig(defaults: RuntimeDefaults, config: StudioConfig): StudioConfig {
  return {
    ...config,
    chart: normalizeOptions(defaults.chart, config.chart),
    series: config.series.map((series) => ({
      ...series,
      options: normalizeOptions(defaults.series[series.type], series.options),
    })),
  };
}
