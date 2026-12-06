import { readFileSync } from 'node:fs';

import type { Page } from '@playwright/test';

import type { SnapshotFile } from '../../src/data/snapshot.ts';

const snapshot = JSON.parse(
  readFileSync(new URL('../../src/data/snapshot/btcusdt-1h.json', import.meta.url), 'utf8'),
) as SnapshotFile;

const KLINES = /^https:\/\/(data-api\.binance\.vision|api\.binance\.com)\/api\/v3\/klines\?/;

/** The bundled snapshot in Binance's kline format: the last `limit` candles up to `endTime`. */
export function klinesFor(url: URL): unknown[][] {
  const limit = Number(url.searchParams.get('limit') ?? '500');
  const endTime = url.searchParams.get('endTime');
  return snapshot.candles
    .filter(([time]) => endTime === null || time * 1000 <= Number(endTime))
    .slice(-limit)
    .map(([time, open, high, low, close, volume]) => [
      time * 1000,
      String(open),
      String(high),
      String(low),
      String(close),
      String(volume),
      time * 1000 + 3_599_999,
      '0',
      0,
      '0',
      '0',
      '0',
    ]);
}

export interface NetworkLog {
  /** Kline requests the mock answered. */
  binance: string[];
  /** Requests to anywhere not explicitly allowed. They are aborted. */
  blocked: string[];
}

/**
 * Makes the page hermetic: Binance is answered from the bundled snapshot (both hosts), the
 * given origins load normally, and everything else is aborted and recorded.
 */
export async function isolateNetwork(
  page: Page,
  { allow = [], binanceDown = false }: { allow?: string[]; binanceDown?: boolean } = {},
): Promise<NetworkLog> {
  const log: NetworkLog = { binance: [], blocked: [] };
  // Routes registered later take precedence, so the catch-all goes first.
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (allow.includes(url.origin)) {
      await route.continue();
      return;
    }
    log.blocked.push(url.toString());
    await route.abort();
  });
  await page.route(KLINES, async (route) => {
    const url = new URL(route.request().url());
    log.binance.push(url.toString());
    if (binanceDown) {
      await route.abort('internetdisconnected');
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(klinesFor(url)),
    });
  });
  return log;
}

/** Console errors and warnings, plus uncaught exceptions. */
export function collectProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') {
      problems.push(`${message.type()}: ${message.text()}`);
    }
  });
  page.on('pageerror', (error) => {
    problems.push(`pageerror: ${error.message}`);
  });
  return problems;
}
