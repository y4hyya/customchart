import type { RuntimeDefaults } from '../config/defaults.ts';
import { normalizeConfig } from '../config/normalizeConfig.ts';
import {
  deepClone,
  deepEqual,
  getPath,
  leafPaths,
  setPath,
  unsetPath,
  type PlainObject,
} from '../config/paths.ts';
import type { SeriesType, StudioConfig } from '../config/types.ts';
import { isVolumeSource } from '../data/seriesData.ts';
import { CHART_OPTIONS, seriesOptionsFor } from '../registry/index.ts';
import { LOOKS, type Look } from './looks.ts';

export { LOOKS, type Look };

/** The registry option a path belongs to: `layout.background.color` → `layout.background`. */
export function optionPathOf(
  path: string,
  options: readonly { path: string }[],
): string | undefined {
  return options.find((option) => path === option.path || path.startsWith(`${option.path}.`))?.path;
}

function optionPaths(patches: readonly unknown[], options: readonly { path: string }[]): string[] {
  const paths = patches.flatMap((patch) =>
    leafPaths(patch).map((leaf) => optionPathOf(leaf, options) ?? leaf),
  );
  return [...new Set(paths)];
}

/**
 * The chart options any look sets. Applying a look resets all of them first, so switching from
 * one look to another leaves nothing of the first behind.
 */
export const LOOK_CHART_PATHS: readonly string[] = optionPaths(
  LOOKS.map((look) => look.chart),
  CHART_OPTIONS,
);

/** The series options any look sets, per series type. */
export const LOOK_SERIES_PATHS: Readonly<Record<SeriesType, readonly string[]>> = {
  Candlestick: seriesLookPaths('Candlestick'),
  Bar: seriesLookPaths('Bar'),
  Line: seriesLookPaths('Line'),
  Area: seriesLookPaths('Area'),
  Baseline: seriesLookPaths('Baseline'),
  Histogram: seriesLookPaths('Histogram'),
};

function seriesLookPaths(type: SeriesType): string[] {
  return optionPaths(
    LOOKS.map((look) => look.series[type]),
    seriesOptionsFor(type),
  );
}

function setLeaves(target: PlainObject, patch: unknown): void {
  for (const leaf of leafPaths(patch)) setPath(target, leaf, getPath(patch, leaf));
}

/** Restyles a config (a draft) with a look. Series, panes, data and annotations stay. */
export function applyLookTo(config: StudioConfig, look: Look): void {
  const chart = config.chart as PlainObject;
  for (const path of LOOK_CHART_PATHS) unsetPath(chart, path);
  setLeaves(chart, look.chart);
  for (const series of config.series) {
    const options = series.options as PlainObject;
    for (const path of LOOK_SERIES_PATHS[series.type]) unsetPath(options, path);
    setLeaves(options, look.series[series.type]);
  }
  for (const source of Object.values(config.dataSources)) {
    if (!isVolumeSource(source)) continue;
    delete source.upColor;
    delete source.downColor;
    if (look.volume) Object.assign(source, look.volume);
  }
}

/** The config with the look applied, normalized like any edit. */
export function withLook(
  config: StudioConfig,
  look: Look,
  defaults: RuntimeDefaults,
): StudioConfig {
  const draft = deepClone(config);
  applyLookTo(draft, look);
  return normalizeConfig(defaults, draft);
}

/** Whether the chart wears this look now: applying it again would change nothing. */
export function lookMatches(config: StudioConfig, look: Look, defaults: RuntimeDefaults): boolean {
  return deepEqual(withLook(config, look, defaults), config);
}
