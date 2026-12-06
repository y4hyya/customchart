import type { ChartPlan } from '../config/plan.ts';
import type {
  BinanceSourceConfig,
  DataSourceConfig,
  DerivedSourceConfig,
  SeriesBase,
  SeriesType,
} from '../config/types.ts';
import { closeToLine, volumeHistogram } from './derive.ts';
import type { Candle } from './types.ts';
import { DEFAULT_VOLUME_DOWN_COLOR, DEFAULT_VOLUME_UP_COLOR } from './volume.ts';

/**
 * What a series plots. OHLC series (Candlestick, Bar) always take the candles. The others plot the
 * close, or the volume when they read from a volume source (the "Add volume" helper makes one).
 */
export type SeriesDataKind =
  { kind: 'ohlc' } | { kind: 'close' } | { kind: 'volume'; upColor: string; downColor: string };

export function isOhlcType(type: SeriesType): boolean {
  return type === 'Candlestick' || type === 'Bar';
}

export function isVolumeSource(
  source: DataSourceConfig | undefined,
): source is DerivedSourceConfig & { transform: 'volumeHistogram' } {
  return source?.kind === 'derived' && source.transform === 'volumeHistogram';
}

export function seriesDataKind(
  series: SeriesBase,
  sources: Record<string, DataSourceConfig>,
): SeriesDataKind {
  if (isOhlcType(series.type)) return { kind: 'ohlc' };
  const source = sources[series.dataSourceId];
  if (isVolumeSource(source)) {
    return {
      kind: 'volume',
      upColor: source.upColor ?? DEFAULT_VOLUME_UP_COLOR,
      downColor: source.downColor ?? DEFAULT_VOLUME_DOWN_COLOR,
    };
  }
  return { kind: 'close' };
}

/** Walks derived sources back to the id of the Binance source they read from. */
export function rootSourceId(
  sources: Record<string, DataSourceConfig>,
  sourceId: string,
): string | undefined {
  const seen = new Set<string>();
  let id = sourceId;
  let current = sources[id];
  while (current?.kind === 'derived') {
    if (seen.has(current.from)) return undefined;
    seen.add(current.from);
    id = current.from;
    current = sources[id];
  }
  return current ? id : undefined;
}

/** Walks derived sources back to the Binance source they read from. */
export function rootSource(
  sources: Record<string, DataSourceConfig>,
  sourceId: string,
): BinanceSourceConfig | undefined {
  const id = rootSourceId(sources, sourceId);
  const source = id === undefined ? undefined : sources[id];
  return source?.kind === 'binance' ? source : undefined;
}

/** The data items for a kind of series data. */
export function dataForKind(kind: SeriesDataKind, candles: readonly Candle[]): readonly unknown[] {
  switch (kind.kind) {
    case 'ohlc':
      return candles;
    case 'close':
      return closeToLine(candles);
    case 'volume':
      return volumeHistogram(candles, kind.upColor, kind.downColor);
  }
}

function dataKey(kind: SeriesDataKind): string {
  return kind.kind === 'volume' ? `volume|${kind.upColor}|${kind.downColor}` : kind.kind;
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
    const kind = seriesDataKind(series, plan.dataSources);
    const key = dataKey(kind);
    let data = cache.get(key);
    if (!data) {
      data = dataForKind(kind, candles);
      cache.set(key, data);
    }
    result.set(series.id, data);
  }
  return result;
}
