import { describe, expect, it } from 'vitest';

import type { BinanceSourceConfig } from '../../src/config/types.ts';
import { BINANCE_HOSTS, klinesUrl } from '../../src/data/binance.ts';
import { mapKlines } from '../../src/data/mapKlines.ts';

/**
 * The only test that talks to the real Binance API. Run it by hand (`npm run test:live`) to
 * check the endpoint still answers in the shape the app and the exported code expect.
 * Never part of CI. A host can be geo-blocked (HTTP 451) where you run it; that's reported,
 * not failed, as long as one host works.
 */
const source: BinanceSourceConfig = {
  kind: 'binance',
  symbol: 'BTCUSDT',
  interval: '1h',
  limit: 5,
};

describe('Binance klines (live)', () => {
  it('answers on at least one host with CORS-friendly klines', async () => {
    const working: string[] = [];
    for (const host of BINANCE_HOSTS) {
      const response = await fetch(klinesUrl(host, source), {
        headers: { Origin: 'null' },
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        console.warn(`${host} answered HTTP ${String(response.status)}`);
        continue;
      }
      expect(response.headers.get('access-control-allow-origin')).toBe('*');
      const candles = mapKlines(await response.json());
      expect(candles).toHaveLength(5);
      for (const candle of candles) {
        expect(candle.high).toBeGreaterThanOrEqual(candle.low);
        expect(Number.isInteger(candle.time)).toBe(true);
      }
      working.push(host);
    }
    expect(working.length).toBeGreaterThan(0);
  });
});
