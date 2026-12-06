import type { UTCTimestamp } from 'lightweight-charts';

import type { Candle } from './types.ts';

/**
 * Maps Binance klines (`[openTimeMs, "open", "high", "low", "close", "volume", ...]`) to candles.
 * Throws on anything that doesn't look like klines, so the caller can fall back.
 */
export function mapKlines(raw: unknown): Candle[] {
  if (!Array.isArray(raw)) throw new Error('Expected an array of klines');
  const candles = raw.map((kline: unknown, index): Candle => {
    if (!Array.isArray(kline) || kline.length < 6) {
      throw new Error(`Kline ${String(index)} is malformed`);
    }
    const candle: Candle = {
      time: Math.floor(toNumber(kline[0]) / 1000) as UTCTimestamp,
      open: toNumber(kline[1]),
      high: toNumber(kline[2]),
      low: toNumber(kline[3]),
      close: toNumber(kline[4]),
      volume: toNumber(kline[5]),
    };
    if (Object.values(candle).some((value) => !Number.isFinite(value))) {
      throw new Error(`Kline ${String(index)} has non-numeric values`);
    }
    return candle;
  });
  return ascendingUnique(candles);
}

function toNumber(value: unknown): number {
  return typeof value === 'number' || typeof value === 'string' ? Number(value) : Number.NaN;
}

/** lightweight-charts needs strictly ascending, unique times. Binance already sends that. */
function ascendingUnique(candles: Candle[]): Candle[] {
  const isAscending = candles.every(
    (candle, index) => index === 0 || candle.time > (candles[index - 1]?.time ?? -Infinity),
  );
  if (isAscending) return candles;
  const byTime = new Map(candles.map((candle) => [candle.time, candle]));
  return [...byTime.values()].sort((a, b) => a.time - b.time);
}
