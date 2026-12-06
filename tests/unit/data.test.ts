import type { UTCTimestamp } from 'lightweight-charts';
import { describe, expect, it, vi } from 'vitest';

import type { BinanceSourceConfig } from '../../src/config/types.ts';
import { BINANCE_HOSTS, klinesUrl, loadCandles, sourceKey } from '../../src/data/binance.ts';
import { closeToLine, volumeHistogram } from '../../src/data/derive.ts';
import { mapKlines } from '../../src/data/mapKlines.ts';
import type { Candle } from '../../src/data/types.ts';
import { createDataStore } from '../../src/state/dataStore.ts';

const source: BinanceSourceConfig = {
  kind: 'binance',
  symbol: 'BTCUSDT',
  interval: '1h',
  limit: 2,
};

const klines = [
  [1700000000000, '100.5', '110', '90.25', '105', '12.5', 1700003599999, '0', 1, '0', '0', '0'],
  [1700003600000, '105', '120', '100', '101.75', '8', 1700007199999, '0', 1, '0', '0', '0'],
];

function urlOf(input: RequestInfo | URL): string {
  return input instanceof Request ? input.url : input.toString();
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

const snapshotCandles: Candle[] = [1, 2, 3].map((i) => ({
  time: (1600000000 + i * 3600) as UTCTimestamp,
  open: i,
  high: i,
  low: i,
  close: i,
  volume: i,
}));

describe('mapKlines', () => {
  it('turns string prices into numbers and milliseconds into seconds', () => {
    expect(mapKlines(klines)).toEqual([
      { time: 1700000000, open: 100.5, high: 110, low: 90.25, close: 105, volume: 12.5 },
      { time: 1700003600, open: 105, high: 120, low: 100, close: 101.75, volume: 8 },
    ]);
  });

  it('rejects payloads that are not klines', () => {
    expect(() => mapKlines({ code: -1121, msg: 'Invalid symbol.' })).toThrow();
    expect(() => mapKlines([[1700000000000, 'abc', '1', '1', '1', '1']])).toThrow();
    expect(() => mapKlines([[1700000000000, '1']])).toThrow();
  });

  it('sorts and de-duplicates out-of-order data', () => {
    const [first, second] = klines;
    if (!first || !second) throw new Error('fixture');
    expect(mapKlines([second, first, second]).map((c) => c.time)).toEqual([1700000000, 1700003600]);
  });
});

describe('klinesUrl', () => {
  it('builds the klines request, with endTime only when pinned', () => {
    expect(klinesUrl(BINANCE_HOSTS[0], source)).toBe(
      'https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1h&limit=2',
    );
    expect(klinesUrl(BINANCE_HOSTS[1], { ...source, endTime: 1700003600000 })).toBe(
      'https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=1h&limit=2&endTime=1700003600000',
    );
  });
});

describe('loadCandles', () => {
  it('uses the market-data host first', async () => {
    const fetch = vi.fn(() => Promise.resolve(jsonResponse(klines)));
    const result = await loadCandles(source, { fetch, now: () => 42 });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ origin: 'live', host: BINANCE_HOSTS[0], loadedAt: 42 });
    expect(result.candles).toHaveLength(2);
  });

  it('falls back to the second host when the first fails', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(jsonResponse(klines));
    const result = await loadCandles(source, { fetch });
    const urls = fetch.mock.calls.map(([url]) => urlOf(url));
    expect(urls[0]).toContain(BINANCE_HOSTS[0]);
    expect(urls[1]).toContain(BINANCE_HOSTS[1]);
    expect(result).toMatchObject({ origin: 'live', host: BINANCE_HOSTS[1] });
  });

  it('treats HTTP errors such as geo-blocks as failures', async () => {
    const fetch = vi.fn(() => Promise.resolve(jsonResponse({ msg: 'restricted' }, 451)));
    const result = await loadCandles(source, {
      fetch,
      loadSnapshot: () => Promise.resolve(snapshotCandles),
    });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(result.origin).toBe('snapshot');
  });

  it('serves the last `limit` snapshot candles when both hosts fail', async () => {
    const fetch = vi.fn(() => Promise.reject(new TypeError('offline')));
    const result = await loadCandles(source, {
      fetch,
      loadSnapshot: () => Promise.resolve(snapshotCandles),
    });
    expect(result).toMatchObject({ origin: 'snapshot', host: null });
    expect(result.candles).toEqual(snapshotCandles.slice(-2));
  });

  it('moves on when a host hangs past the timeout', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockImplementationOnce(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(new DOMException('timeout', 'TimeoutError'));
            });
          }),
      )
      .mockResolvedValueOnce(jsonResponse(klines));
    const result = await loadCandles(source, { fetch, timeoutMs: 20 });
    expect(result.host).toBe(BINANCE_HOSTS[1]);
  });
});

describe('data store', () => {
  it('fetches each window once, and again only on refresh', async () => {
    const fetch = vi.fn(() => Promise.resolve(jsonResponse(klines)));
    const store = createDataStore({ fetch });
    const entry = () => store.getState().entries[sourceKey(source)];

    store.getState().load(source);
    expect(entry()).toEqual({ status: 'loading' });
    store.getState().load({ ...source });
    await vi.waitFor(() => {
      expect(entry()?.status).toBe('ready');
    });
    expect(fetch).toHaveBeenCalledTimes(1);

    store.getState().load({ ...source, interval: '4h' });
    expect(fetch).toHaveBeenCalledTimes(2);
    store.getState().load(source, { refresh: true });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('keeps the candles and where they came from', async () => {
    const fetch = vi.fn(() => Promise.resolve(jsonResponse(klines)));
    const store = createDataStore({ fetch, now: () => 7 });
    store.getState().load(source);
    await vi.waitFor(() => {
      expect(store.getState().entries[sourceKey(source)]).toMatchObject({
        status: 'ready',
        result: { origin: 'live', host: BINANCE_HOSTS[0], loadedAt: 7 },
      });
    });
  });
});

describe('derived data', () => {
  const candles = mapKlines(klines);

  it('plots the close price for line-like series', () => {
    expect(closeToLine(candles)).toEqual([
      { time: 1700000000, value: 105 },
      { time: 1700003600, value: 101.75 },
    ]);
  });

  it('colors volume bars by candle direction', () => {
    expect(volumeHistogram(candles, 'green', 'red')).toEqual([
      { time: 1700000000, value: 12.5, color: 'green' },
      { time: 1700003600, value: 8, color: 'red' },
    ]);
  });
});
