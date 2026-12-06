import { LIB_VERSION } from './library.ts';
import { CONFIG_VERSION, type BinanceSourceConfig, type StudioConfig } from './types.ts';

/** The candle window a first-time visitor sees, and what the Data section resets to. */
export const DEFAULT_DATA_WINDOW = {
  interval: '1h',
  limit: 500,
} as const satisfies Pick<BinanceSourceConfig, 'interval' | 'limit'>;

/** What a first-time visitor sees: library defaults, one candlestick series of BTCUSDT 1h. */
export function createInitialConfig(): StudioConfig {
  return {
    version: CONFIG_VERSION,
    libVersion: LIB_VERSION,
    chartKind: 'time',
    // Hourly candles read better with times on the axis.
    chart: { timeScale: { timeVisible: true } },
    panes: [{ id: 'main' }],
    series: [
      {
        id: 'candles',
        type: 'Candlestick',
        paneId: 'main',
        dataSourceId: 'btcusdt',
        options: {},
        markers: [],
        priceLines: [],
      },
    ],
    dataSources: {
      btcusdt: { kind: 'binance', symbol: 'BTCUSDT', ...DEFAULT_DATA_WINDOW },
    },
  };
}
