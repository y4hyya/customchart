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
