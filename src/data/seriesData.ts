import type { ChartPlan } from '../config/plan.ts';
import type { BinanceSourceConfig, DataSourceConfig, SeriesConfig } from '../config/types.ts';
import { closeToLine, volumeHistogram } from './derive.ts';
import type { Candle } from './types.ts';

export const DEFAULT_VOLUME_UP_COLOR = 'rgba(38, 166, 154, 0.5)';
export const DEFAULT_VOLUME_DOWN_COLOR = 'rgba(239, 83, 80, 0.5)';

/** Walks derived sources back to the Binance source they read from. */
export function rootSource(
  sources: Record<string, DataSourceConfig>,
  sourceId: string,
): BinanceSourceConfig | undefined {
  const seen = new Set<string>();
  let current = sources[sourceId];
  while (current?.kind === 'derived') {
    if (seen.has(current.from)) return undefined;
    seen.add(current.from);
    current = sources[current.from];
  }
  return current;
}

/**
 * The data items a series should display, or undefined while its candles are loading.
 * OHLC series get candles as they are; value series get closes unless a transform says otherwise.
 */
export function dataForSeries(
  series: SeriesConfig,
  sources: Record<string, DataSourceConfig>,
  candles: readonly Candle[] | undefined,
): readonly unknown[] | undefined {
  if (!candles) return undefined;
  const source = sources[series.dataSourceId];
  if (source?.kind === 'derived' && source.transform === 'volumeHistogram') {
    return volumeHistogram(
      candles,
      source.upColor ?? DEFAULT_VOLUME_UP_COLOR,
      source.downColor ?? DEFAULT_VOLUME_DOWN_COLOR,
    );
  }
  if (series.type === 'Candlestick' || series.type === 'Bar') return candles;
  return closeToLine(candles);
}

/** Which transformation a series needs, so equal transformations share one data array. */
function dataKey(series: SeriesConfig, sources: Record<string, DataSourceConfig>): string {
  const source = sources[series.dataSourceId];
  if (source?.kind === 'derived' && source.transform === 'volumeHistogram') {
    return `volume|${source.upColor ?? ''}|${source.downColor ?? ''}`;
  }
  return series.type === 'Candlestick' || series.type === 'Bar' ? 'ohlc' : 'close';
}

const derivedData = new WeakMap<readonly Candle[], Map<string, readonly unknown[]>>();

/**
 * The data for every series of the plan that has candles loaded. Arrays are cached per candles
 * array and transformation, so an option change never hands the chart "new" data to re-set.
 */
export function seriesDataFor(
  plan: ChartPlan,
  candlesFor: (source: BinanceSourceConfig) => readonly Candle[] | undefined,
): Map<string, readonly unknown[]> {
  const result = new Map<string, readonly unknown[]>();
  for (const series of plan.series) {
    const source = rootSource(plan.dataSources, series.dataSourceId);
    const candles = source ? candlesFor(source) : undefined;
    if (!candles) continue;
    let cache = derivedData.get(candles);
    if (!cache) {
      cache = new Map();
      derivedData.set(candles, cache);
    }
    const key = dataKey(series, plan.dataSources);
    let data = cache.get(key);
    if (!data) {
      data = dataForSeries(series, plan.dataSources, candles);
      if (data) cache.set(key, data);
    }
    if (data) result.set(series.id, data);
  }
  return result;
}
