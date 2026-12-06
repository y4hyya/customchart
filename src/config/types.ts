import type {
  DeepPartial,
  PriceLineOptions,
  PriceScaleOptions,
  SeriesMarker,
  SeriesMarkersOptions,
  SeriesPartialOptionsMap,
  TextWatermarkOptions,
  TimeChartOptions,
  UTCTimestamp,
} from 'lightweight-charts';

/** Bump this when the shape changes, and add a step to `src/config/migrations/`. */
export const CONFIG_VERSION = 1;

export const SERIES_TYPES = [
  'Candlestick',
  'Bar',
  'Line',
  'Area',
  'Baseline',
  'Histogram',
] as const;
export type SeriesType = (typeof SERIES_TYPES)[number];

export const BINANCE_INTERVALS = ['1m', '5m', '15m', '1h', '4h', '1d', '1w'] as const;
export type BinanceInterval = (typeof BINANCE_INTERVALS)[number];

/** Chart options as stored in the config: only the values that differ from the library defaults. */
export type ChartOptionsPatch = DeepPartial<TimeChartOptions>;

export interface PaneConfig {
  id: string;
  stretchFactor?: number;
  /** Overrides for this pane's price scales, keyed by scale id ('right', 'left' or an overlay id). */
  priceScales?: Record<string, DeepPartial<PriceScaleOptions>>;
  watermark?: DeepPartial<TextWatermarkOptions>;
}

export type MarkerConfig = SeriesMarker<UTCTimestamp> & { id: string };

export type PriceLineConfig = Partial<PriceLineOptions> & { id: string; price: number };

interface SeriesConfigOf<T extends SeriesType> {
  id: string;
  type: T;
  paneId: string;
  dataSourceId: string;
  /** Only the values that differ from the library defaults for this series type. */
  options: SeriesPartialOptionsMap[T];
  markers: MarkerConfig[];
  markersOptions?: Partial<SeriesMarkersOptions>;
  priceLines: PriceLineConfig[];
}

export type SeriesConfig = { [T in SeriesType]: SeriesConfigOf<T> }[SeriesType];

/** The parts of a series that decide its data and price scale (a config or a plan has them). */
export type SeriesBase = Pick<SeriesConfig, 'id' | 'type' | 'paneId' | 'dataSourceId' | 'options'>;

/** Series options as stored in the config, for any series type. */
export type SeriesOptionsPatch = SeriesPartialOptionsMap[SeriesType];

export interface BinanceSourceConfig {
  kind: 'binance';
  symbol: 'BTCUSDT';
  interval: BinanceInterval;
  limit: number;
  /** Pins the window to candles that opened at or before this time (ms). Omitted = latest. */
  endTime?: number;
}

export interface DerivedSourceConfig {
  kind: 'derived';
  from: string;
  transform: 'closeToLine' | 'volumeHistogram';
  upColor?: string;
  downColor?: string;
}

export type DataSourceConfig = BinanceSourceConfig | DerivedSourceConfig;

export interface StudioConfig {
  version: typeof CONFIG_VERSION;
  /** The lightweight-charts version this config was made with. */
  libVersion: string;
  chartKind: 'time';
  chart: ChartOptionsPatch;
  /** Index 0 is the main pane. */
  panes: PaneConfig[];
  series: SeriesConfig[];
  dataSources: Record<string, DataSourceConfig>;
}
