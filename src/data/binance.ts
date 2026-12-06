import type { BinanceInterval, BinanceSourceConfig } from '../config/types.ts';
import { mapKlines } from './mapKlines.ts';
import { loadBundledSnapshot } from './snapshot.ts';
import type { Candle, LoadedCandles } from './types.ts';

/** Market-data-only host first; it's the one meant for this and blocked in fewer regions. */
export const BINANCE_HOSTS = [
  'https://data-api.binance.vision',
  'https://api.binance.com',
] as const;

const DEFAULT_TIMEOUT_MS = 4000;

/** How long one candle of each interval lasts, in milliseconds. */
export const INTERVAL_MS: Readonly<Record<BinanceInterval, number>> = {
  '1m': 60_000,
  '5m': 300_000,
  '15m': 900_000,
  '1h': 3_600_000,
  '4h': 14_400_000,
  '1d': 86_400_000,
  '1w': 604_800_000,
};

/**
 * The `endTime` that pins a window to end with the candle that opened at `openTime` (seconds):
 * that candle's close time. The window then keeps that candle whether Binance compares the end
 * time with open or close times, and never takes the next one.
 */
export function pinnedEndTime(openTime: number, interval: BinanceInterval): number {
  return openTime * 1000 + INTERVAL_MS[interval] - 1;
}

export function klinesUrl(host: string, source: BinanceSourceConfig): string {
  const params = new URLSearchParams({
    symbol: source.symbol,
    interval: source.interval,
    limit: String(source.limit),
  });
  if (source.endTime !== undefined) params.set('endTime', String(source.endTime));
  return `${host}/api/v3/klines?${params.toString()}`;
}

export interface LoadCandlesOptions {
  fetch?: typeof globalThis.fetch;
  timeoutMs?: number;
  signal?: AbortSignal;
  loadSnapshot?: () => Promise<Candle[]>;
  now?: () => number;
}

/**
 * Tries each Binance host in order and falls back to the bundled snapshot when all fail,
 * so the chart is never empty because of the network.
 */
export async function loadCandles(
  source: BinanceSourceConfig,
  options: LoadCandlesOptions = {},
): Promise<LoadedCandles> {
  const fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis);
  const now = options.now ?? Date.now;
  for (const host of BINANCE_HOSTS) {
    options.signal?.throwIfAborted();
    try {
      const signals = [AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS)];
      if (options.signal) signals.push(options.signal);
      const response = await fetchImpl(klinesUrl(host, source), {
        signal: AbortSignal.any(signals),
      });
      if (!response.ok) continue;
      const candles = mapKlines(await response.json());
      if (candles.length > 0) return { candles, origin: 'live', host, loadedAt: now() };
    } catch (error) {
      if (options.signal?.aborted === true) throw error;
      // Network error, timeout, geo-block or bad payload: try the next host.
    }
  }
  const snapshot = await (options.loadSnapshot ?? loadBundledSnapshot)();
  // A pinned window shows the snapshot up to its end, unless that leaves nothing to show.
  const { endTime } = source;
  const pinned =
    endTime === undefined ? snapshot : snapshot.filter((candle) => candle.time * 1000 <= endTime);
  return {
    candles: (pinned.length > 0 ? pinned : snapshot).slice(-source.limit),
    origin: 'snapshot',
    host: null,
    loadedAt: now(),
  };
}

export function sourceKey(source: BinanceSourceConfig): string {
  return [source.symbol, source.interval, source.limit, source.endTime ?? 'latest'].join('|');
}
