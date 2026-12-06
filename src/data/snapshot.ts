import type { UTCTimestamp } from 'lightweight-charts';

import type { Candle } from './types.ts';

/** Compact on-disk format: `[timeSeconds, open, high, low, close, volume]` per candle. */
export interface SnapshotFile {
  symbol: string;
  interval: string;
  fetchedAt: string;
  candles: [number, number, number, number, number, number][];
}

export function candlesFromSnapshot(file: SnapshotFile): Candle[] {
  return file.candles.map(([time, open, high, low, close, volume]) => ({
    time: time as UTCTimestamp,
    open,
    high,
    low,
    close,
    volume,
  }));
}

/** Lazy, so the snapshot only downloads when Binance is unreachable. */
export async function loadBundledSnapshot(): Promise<Candle[]> {
  const module = await import('./snapshot/btcusdt-1h.json');
  return candlesFromSnapshot(module.default as SnapshotFile);
}
