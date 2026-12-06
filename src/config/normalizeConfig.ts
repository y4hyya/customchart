import { DEFAULT_VOLUME_DOWN_COLOR, DEFAULT_VOLUME_UP_COLOR } from '../data/volume.ts';
import {
  normalizeMarkers,
  normalizeMarkersOptions,
  normalizePriceLine,
  normalizeWatermark,
} from './annotations.ts';
import { defaultStretchFactor, type RuntimeDefaults } from './defaults.ts';
import { normalizePriceFormatter, normalizeTimeFormatter } from './formatters.ts';
import { normalizeOptions } from './normalize.ts';
import type { PlainObject } from './paths.ts';
import {
  normalizeScaleOverride,
  overlayBaseline,
  overlayScaleIds,
  type PriceScalePatch,
} from './scales.ts';
import type {
  BinanceSourceConfig,
  ChartOptionsPatch,
  DataSourceConfig,
  PaneConfig,
  PriceLineConfig,
  SeriesConfig,
  StudioConfig,
} from './types.ts';

/** Binance returns at most this many klines per request. */
export const MAX_CANDLES = 1000;

/**
 * Brings a config to its canonical form, so it holds only real choices:
 * - options equal to the library default are removed (series options per series type), except a
 *   locale the user set (its default is the browser's language);
 * - formatter presets are kept only when valid, in canonical form;
 * - markers are sorted by time, price lines and watermarks keep only non-default values, and
 *   annotations the library couldn't draw are dropped (so are watermarks of panes without series);
 * - panes without series are removed, as the library removes them (one pane always stays);
 * - pane overrides are kept only for overlay scales that a series of the pane uses;
 * - derived data sources nothing reads from are removed.
 */
export function normalizeConfig(defaults: RuntimeDefaults, config: StudioConfig): StudioConfig {
  const chart = normalizeFormatters(normalizeOptions(chartBaseline(defaults), config.chart));
  const firstPane = config.panes[0] ?? { id: 'main' };
  const paneIds = new Set(config.panes.map((pane) => pane.id));
  const series = config.series.map((item): SeriesConfig => {
    const { markersOptions: _markersOptions, ...rest } = item;
    const markersOptions = normalizeMarkersOptions(item.markersOptions);
    return {
      ...rest,
      paneId: paneIds.has(item.paneId) ? item.paneId : firstPane.id,
      options: normalizeOptions(defaults.series[item.type], item.options),
      markers: normalizeMarkers(item.markers),
      ...(markersOptions ? { markersOptions } : {}),
      priceLines: item.priceLines
        .map((line) => normalizePriceLine(line, defaults.priceLine))
        .filter((line): line is PriceLineConfig => line !== undefined),
    };
  });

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
    // A watermark goes on through the pane's first series (see the exported code), so a pane
    // without series (only the main pane of a chart without series) has none.
    const watermark = usedPanes.has(pane.id) ? normalizeWatermark(pane.watermark) : undefined;
    if (watermark) result.watermark = watermark;
    return result;
  });

  return { ...config, chart, panes, series, dataSources: usedSources(config, series) };
}

const baselines = new WeakMap<RuntimeDefaults, PlainObject>();

/**
 * The chart defaults a config is compared with. The locale defaults to the browser's language, so
 * a locale the user sets stays in the config even when it matches this browser: the exported
 * chart then formats the same for every visitor. (Its key stays, to keep the key order.)
 */
export function chartBaseline(defaults: RuntimeDefaults): PlainObject {
  let baseline = baselines.get(defaults);
  if (!baseline) {
    baseline = {
      ...defaults.chart,
      localization: { ...defaults.chart.localization, locale: undefined },
    };
    baselines.set(defaults, baseline);
  }
  return baseline;
}

/** Keeps the formatter presets that are valid, in canonical form; drops the rest. */
function normalizeFormatters(chart: ChartOptionsPatch): ChartOptionsPatch {
  const localization = chart.localization as PlainObject | undefined;
  if (!localization || !('priceFormatter' in localization || 'timeFormatter' in localization)) {
    return chart;
  }
  const { priceFormatter, timeFormatter, ...rest } = localization;
  const price = normalizePriceFormatter(priceFormatter);
  const time = normalizeTimeFormatter(timeFormatter);
  const next: PlainObject = {
    ...rest,
    ...(price ? { priceFormatter: price } : {}),
    ...(time ? { timeFormatter: time } : {}),
  };
  const result = { ...chart, localization: next } as ChartOptionsPatch;
  if (Object.keys(next).length === 0) delete result.localization;
  return result;
}

/** A window Binance can serve: a whole number of candles up to 1000, and a valid end time. */
function normalizeBinanceSource(source: BinanceSourceConfig): BinanceSourceConfig {
  const { endTime, ...rest } = source;
  const limit = Math.min(Math.max(Math.round(source.limit), 1), MAX_CANDLES);
  const pinned = typeof endTime === 'number' && Number.isFinite(endTime) && endTime > 0;
  return { ...rest, limit: Number.isFinite(limit) ? limit : 500, ...(pinned ? { endTime } : {}) };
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
      result[id] = normalizeBinanceSource(source);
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
