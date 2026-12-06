import { createStore } from 'zustand/vanilla';

import { nextId } from '../config/ids.ts';
import { isPlainObject } from '../config/paths.ts';
import type { StudioConfig } from '../config/types.ts';
import { readStored, STORAGE_KEYS, writeStored, type KeyValueStorage } from './storage.ts';

/** A whole chart the user saved in this browser, to open again later. */
export interface SavedChart {
  id: string;
  name: string;
  /** When it was saved, in ms since 1970. */
  savedAt: number;
  /** Checked again (importConfig) when it's opened, like any config from outside. */
  config: StudioConfig;
}

export interface SavedState {
  /** Newest first. */
  charts: readonly SavedChart[];
  /** False when the browser can't keep anything (storage blocked). */
  available: boolean;
  /** Saves a chart; undefined when the browser refused (storage full). */
  save: (name: string, config: StudioConfig) => SavedChart | undefined;
  remove: (id: string) => void;
  /** Puts a removed chart back where it was (undo). */
  restore: (chart: SavedChart, index: number) => void;
  /** Reads the list again, after another tab changed it. */
  reload: () => void;
}

const FILE_VERSION = 1;

/** The saved charts in storage; entries that don't look like one are skipped. */
export function readSavedCharts(storage: KeyValueStorage | undefined): SavedChart[] {
  const stored = readStored(storage, STORAGE_KEYS.saved);
  if (!isPlainObject(stored) || !Array.isArray(stored.charts)) return [];
  return (stored.charts as unknown[]).filter(
    (chart): chart is SavedChart =>
      isPlainObject(chart) &&
      typeof chart.id === 'string' &&
      typeof chart.name === 'string' &&
      typeof chart.savedAt === 'number' &&
      isPlainObject(chart.config),
  );
}

export function createSavedStore(storage: KeyValueStorage | undefined) {
  const write = (charts: readonly SavedChart[]) =>
    writeStored(storage, STORAGE_KEYS.saved, { version: FILE_VERSION, charts });

  return createStore<SavedState>()((set, get) => ({
    charts: readSavedCharts(storage),
    available: storage !== undefined,
    save(name, config) {
      const chart: SavedChart = {
        id: nextId(
          'chart',
          get().charts.map((item) => item.id),
        ),
        name: name.trim() || 'Untitled chart',
        savedAt: Date.now(),
        config,
      };
      const charts = [chart, ...get().charts];
      if (!write(charts)) return undefined;
      set({ charts });
      return chart;
    },
    remove(id) {
      const charts = get().charts.filter((chart) => chart.id !== id);
      write(charts);
      set({ charts });
    },
    restore(chart, index) {
      const charts = [...get().charts];
      charts.splice(Math.min(index, charts.length), 0, chart);
      write(charts);
      set({ charts });
    },
    reload() {
      set({ charts: readSavedCharts(storage) });
    },
  }));
}

export type SavedStore = ReturnType<typeof createSavedStore>;
