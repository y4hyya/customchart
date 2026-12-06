import { createStore } from 'zustand/vanilla';

import type { BinanceSourceConfig } from '../config/types.ts';
import { loadCandles, sourceKey, type LoadCandlesOptions } from '../data/binance.ts';
import type { LoadedCandles } from '../data/types.ts';

export type CandleEntry =
  | { status: 'loading' }
  | { status: 'ready'; result: LoadedCandles }
  | { status: 'error'; message: string };

export interface DataState {
  /** Loaded candles by `sourceKey()`. Each window is fetched once, so toggling back is instant. */
  entries: Readonly<Record<string, CandleEntry>>;
  load: (source: BinanceSourceConfig, options?: { refresh?: boolean }) => void;
}

export function createDataStore(options: LoadCandlesOptions = {}) {
  return createStore<DataState>()((set, get) => {
    const put = (key: string, entry: CandleEntry) => {
      set((state) => ({ entries: { ...state.entries, [key]: entry } }));
    };
    return {
      entries: {},
      load(source, { refresh = false } = {}) {
        const key = sourceKey(source);
        const existing = get().entries[key];
        if (existing && (!refresh || existing.status === 'loading')) return;
        put(key, { status: 'loading' });
        loadCandles(source, options).then(
          (result) => {
            put(key, { status: 'ready', result });
          },
          (error: unknown) => {
            put(key, {
              status: 'error',
              message: error instanceof Error ? error.message : 'Unknown error',
            });
          },
        );
      },
    };
  });
}

export type DataStore = ReturnType<typeof createDataStore>;
