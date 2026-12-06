/**
 * Refreshes the bundled offline snapshot (1000 BTCUSDT 1h candles) from Binance.
 * The app falls back to it when Binance is unreachable, and the tests serve it instead of
 * calling Binance. Usage: npm run update-snapshot
 */
import { writeFileSync } from 'node:fs';

import { BINANCE_HOSTS, klinesUrl } from '../src/data/binance.ts';
import { mapKlines } from '../src/data/mapKlines.ts';
import type { SnapshotFile } from '../src/data/snapshot.ts';

const OUTPUT = 'src/data/snapshot/btcusdt-1h.json';

const response = await fetch(
  klinesUrl(BINANCE_HOSTS[0], { kind: 'binance', symbol: 'BTCUSDT', interval: '1h', limit: 1000 }),
);
if (!response.ok) throw new Error(`Binance answered ${String(response.status)}`);
const candles = mapKlines(await response.json());

const file: SnapshotFile = {
  symbol: 'BTCUSDT',
  interval: '1h',
  fetchedAt: new Date().toISOString(),
  candles: candles.map((c) => [c.time, c.open, c.high, c.low, c.close, c.volume]),
};

// One candle per line keeps diffs readable.
const rows = file.candles.map((row) => `    ${JSON.stringify(row)}`).join(',\n');
writeFileSync(
  OUTPUT,
  `{\n  "symbol": "BTCUSDT",\n  "interval": "1h",\n  "fetchedAt": "${file.fetchedAt}",\n  "candles": [\n${rows}\n  ]\n}\n`,
);
console.log(`Wrote ${String(candles.length)} candles to ${OUTPUT}`);
