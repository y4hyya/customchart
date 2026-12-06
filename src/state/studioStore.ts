import { immer } from 'zustand/middleware/immer';
import { createStore } from 'zustand/vanilla';

import type { RuntimeDefaults } from '../config/defaults.ts';
import { normalizeOptions } from '../config/normalize.ts';
import { normalizeConfig } from '../config/normalizeConfig.ts';
import { deepClone, setPath, unsetPath, type PlainObject } from '../config/paths.ts';
import type { ChartOptionsPatch, StudioConfig } from '../config/types.ts';

export interface StudioState {
  /** Only non-default values. Replace it through the actions below, never by mutation. */
  config: StudioConfig;
  /** Sets one chart option. Setting a value equal to the default removes it from the config. */
  setChartOption: (path: string, value: unknown) => void;
  resetChartOption: (path: string) => void;
  /** Replaces the whole config (fixtures, imports, share links). */
  loadConfig: (config: StudioConfig) => void;
}

export function createStudioStore(defaults: RuntimeDefaults, initial: StudioConfig) {
  const updateChart = (config: StudioConfig, edit: (chart: PlainObject) => void) => {
    const chart = deepClone(config.chart) as PlainObject;
    edit(chart);
    return normalizeOptions<ChartOptionsPatch>(defaults.chart, chart);
  };

  return createStore<StudioState>()(
    immer((set, get) => ({
      config: normalizeConfig(defaults, initial),
      setChartOption(path, value) {
        const chart = updateChart(get().config, (draft) => {
          setPath(draft, path, value);
        });
        set((state) => {
          state.config.chart = chart;
        });
      },
      resetChartOption(path) {
        const chart = updateChart(get().config, (draft) => {
          unsetPath(draft, path);
        });
        set((state) => {
          state.config.chart = chart;
        });
      },
      loadConfig(config) {
        const normalized = normalizeConfig(defaults, config);
        set((state) => {
          state.config = normalized;
        });
      },
    })),
  );
}

export type StudioStore = ReturnType<typeof createStudioStore>;
