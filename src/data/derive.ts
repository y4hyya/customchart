import type { HistogramData, LineData, UTCTimestamp } from 'lightweight-charts';

import type { Candle } from './types.ts';

/** Line, Area and Baseline series plot the close price. */
export function closeToLine(candles: readonly Candle[]): LineData<UTCTimestamp>[] {
  return candles.map((candle) => ({ time: candle.time, value: candle.close }));
}

/** Volume bars colored by whether the candle closed up or down. */
export function volumeHistogram(
  candles: readonly Candle[],
  upColor: string,
  downColor: string,
): HistogramData<UTCTimestamp>[] {
  return candles.map((candle) => ({
    time: candle.time,
    value: candle.volume,
    color: candle.close >= candle.open ? upColor : downColor,
  }));
}
