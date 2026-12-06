import {
  AreaSeries,
  BarSeries,
  BaselineSeries,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  type SeriesDefinition,
  version,
} from 'lightweight-charts';

import type { SeriesType } from './types.ts';

/** The exact lightweight-charts version bundled with the app (pinned in package.json). */
export const LIB_VERSION = version();

export const SERIES_DEFINITIONS: { [T in SeriesType]: SeriesDefinition<T> } = {
  Candlestick: CandlestickSeries,
  Bar: BarSeries,
  Line: LineSeries,
  Area: AreaSeries,
  Baseline: BaselineSeries,
  Histogram: HistogramSeries,
};

/** Name of the exported series definition, e.g. `CandlestickSeries`. */
export function seriesDefinitionName(type: SeriesType): string {
  return `${type}Series`;
}

/** Chart options that only take effect when the chart is created. */
export const CREATION_ONLY_CHART_PATHS = [
  'layout.colorSpace',
  'layout.colorParsers',
  'addDefaultPane',
];

/**
 * Chart options the preview can't change in place without drifting from a freshly created chart
 * (which is what the exported code builds). The preview rebuilds instead, keeping the visible range.
 */
export const REBUILD_CHART_PATHS = [
  ...CREATION_ONLY_CHART_PATHS,
  // They decide which price scale a new series lands on (the model's
  // defaultVisiblePriceScaleId()); existing series don't move.
  'leftPriceScale.visible',
  'rightPriceScale.visible',
  'defaultVisiblePriceScaleId',
  // At creation the library forces autoScale on for the Percentage and IndexedTo100 modes, but a
  // later applyOptions() can turn it off, so in-place edits would depend on their order.
  'leftPriceScale.mode',
  'leftPriceScale.autoScale',
  'rightPriceScale.mode',
  'rightPriceScale.autoScale',
];

/**
 * Option groups the library only accepts whole in `applyOptions()`: it reads both margins with
 * `ensureDefined()`, so `{ scaleMargins: { top: 0 } }` alone throws. Creation merges defaults first,
 * so only in-place updates need the complete group.
 */
export const WHOLE_CHART_GROUPS = [
  'leftPriceScale.scaleMargins',
  'rightPriceScale.scaleMargins',
  'overlayPriceScales.scaleMargins',
];

/**
 * Series options that only take full effect when the series is created, so the preview re-adds
 * the series instead of calling `applyOptions()`:
 * - `priceFormat`: at creation a `minMove` without `precision` also sets the precision;
 * - `borderColor`, `wickColor` (Candlestick): at creation they overwrite the up and down colors,
 *   and nothing else reads them.
 */
export const REBUILD_SERIES_PATHS = ['priceFormat', 'borderColor', 'wickColor'];
