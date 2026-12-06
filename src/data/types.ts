import type { UTCTimestamp } from 'lightweight-charts';

/** One OHLCV bar. `time` is in seconds (lightweight-charts' UTCTimestamp), not milliseconds. */
export interface Candle {
  time: UTCTimestamp;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface LoadedCandles {
  candles: Candle[];
  /** 'snapshot' means both Binance hosts failed and the bundled snapshot is shown instead. */
  origin: 'live' | 'snapshot';
  host: string | null;
  loadedAt: number;
}
