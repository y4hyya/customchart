import { DEFAULT_VOLUME_DOWN_COLOR, DEFAULT_VOLUME_UP_COLOR } from '../data/volume.ts';
import { defaultStretchFactor, type RuntimeDefaults } from './defaults.ts';
import { normalizeOptions } from './normalize.ts';
import {
  normalizeScaleOverride,
  overlayBaseline,
  overlayScaleIds,
  type PriceScalePatch,
} from './scales.ts';
import type { DataSourceConfig, PaneConfig, SeriesConfig, StudioConfig } from './types.ts';

/**
 * Brings a config to its canonical form, so it holds only real choices:
 * - options equal to the library default are removed (series options per series type);
 * - panes without series are removed, as the library removes them (one pane always stays);
 * - pane overrides are kept only for overlay scales that a series of the pane uses;
 * - derived data sources nothing reads from are removed.
 */
export function normalizeConfig(defaults: RuntimeDefaults, config: StudioConfig): StudioConfig {
  const chart = normalizeOptions(defaults.chart, config.chart);
  const firstPane = config.panes[0] ?? { id: 'main' };
  const paneIds = new Set(config.panes.map((pane) => pane.id));
  const series = config.series.map((item) => ({
    ...item,
    paneId: paneIds.has(item.paneId) ? item.paneId : firstPane.id,
    options: normalizeOptions(defaults.series[item.type], item.options),
  }));

  const usedPanes = new Set(series.map((item) => item.paneId));
  const kept = config.panes.filter((pane) => usedPanes.has(pane.id));
  const baseline = overlayBaseline(defaults, chart);
  const panes = (kept.length > 0 ? kept : [firstPane]).map((pane, index): PaneConfig => {
    const result: PaneConfig = { id: pane.id };
    if (
      pane.stretchFactor !== undefined &&
      pane.stretchFactor !== defaultStretchFactor(defaults, index)
    ) {
      result.stretchFactor = pane.stretchFactor;
    }
    const scales: Record<string, PriceScalePatch> = {};
    for (const scaleId of overlayScaleIds(series, pane.id)) {
      const override = pane.priceScales?.[scaleId];
      if (!override) continue;
      const normalized = normalizeScaleOverride(baseline, override);
      if (Object.keys(normalized).length > 0) scales[scaleId] = normalized;
    }
    if (Object.keys(scales).length > 0) result.priceScales = scales;
    if (pane.watermark !== undefined) result.watermark = pane.watermark;
    return result;
  });

  return { ...config, chart, panes, series, dataSources: usedSources(config, series) };
}

/** Binance sources always stay; derived ones only while a series reads from them. */
function usedSources(
  config: StudioConfig,
  series: readonly SeriesConfig[],
): Record<string, DataSourceConfig> {
  const needed = new Set(series.map((item) => item.dataSourceId));
  // Derived sources can read from other derived sources.
  for (const id of [...needed]) {
    let source = config.dataSources[id];
    while (source?.kind === 'derived' && !needed.has(source.from)) {
      needed.add(source.from);
      source = config.dataSources[source.from];
    }
  }
  const result: Record<string, DataSourceConfig> = {};
  for (const [id, source] of Object.entries(config.dataSources)) {
    if (source.kind === 'binance') {
      result[id] = source;
    } else if (needed.has(id)) {
      const { upColor, downColor, ...rest } = source;
      result[id] = {
        ...rest,
        ...(upColor !== undefined && upColor !== DEFAULT_VOLUME_UP_COLOR ? { upColor } : {}),
        ...(downColor !== undefined && downColor !== DEFAULT_VOLUME_DOWN_COLOR
          ? { downColor }
          : {}),
      };
    }
  }
  return result;
}
