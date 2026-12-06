import { temporal } from 'zundo';
import { immer } from 'zustand/middleware/immer';
import { createStore } from 'zustand/vanilla';

import { chartOptionProblems } from '../config/constraints.ts';
import type { RuntimeDefaults } from '../config/defaults.ts';
import { normalizeOptions } from '../config/normalize.ts';
import { normalizeConfig } from '../config/normalizeConfig.ts';
import { deepClone, deepEqual, setPath, unsetPath, type PlainObject } from '../config/paths.ts';
import type { ChartOptionsPatch, StudioConfig } from '../config/types.ts';

/** Changes closer together than this (a slider drag, typing) become one undo step. */
export const UNDO_GROUP_MS = 400;

export interface StudioState {
  /** Only non-default values. Replace it through the actions below, never by mutation. */
  config: StudioConfig;
  /** Sets one chart option. Setting a value equal to the default removes it from the config. */
  setChartOption: (path: string, value: unknown) => void;
  resetChartOption: (path: string) => void;
  resetChartOptions: (paths: readonly string[]) => void;
  /** Every chart option back to the library default. */
  resetAllChartOptions: () => void;
  /** Replaces the whole config (fixtures, imports, share links). */
  loadConfig: (config: StudioConfig) => void;
}

export function createStudioStore(defaults: RuntimeDefaults, initial: StudioConfig) {
  return createStore<StudioState>()(
    temporal(
      immer((set, get) => {
        /**
         * Applies an edit to a copy of the chart options and normalizes it. Skips no-ops, and
         * refuses edits that create a combination the library would throw on.
         */
        const updateChart = (edit: (chart: PlainObject) => void) => {
          const current = get().config.chart;
          const draft = deepClone(current) as PlainObject;
          edit(draft);
          const next = normalizeOptions<ChartOptionsPatch>(defaults.chart, draft);
          if (deepEqual(next, current)) return;
          const before = new Set(chartOptionProblems(current, defaults.chart));
          if (chartOptionProblems(next, defaults.chart).some((problem) => !before.has(problem))) {
            return;
          }
          set((state) => {
            state.config.chart = next;
          });
        };

        return {
          config: normalizeConfig(defaults, initial),
          setChartOption(path, value) {
            updateChart((chart) => {
              setPath(chart, path, value);
            });
          },
          resetChartOption(path) {
            updateChart((chart) => {
              unsetPath(chart, path);
            });
          },
          resetChartOptions(paths) {
            updateChart((chart) => {
              for (const path of paths) unsetPath(chart, path);
            });
          },
          resetAllChartOptions() {
            updateChart((chart) => {
              for (const key of Object.keys(chart)) Reflect.deleteProperty(chart, key);
            });
          },
          loadConfig(config) {
            const normalized = normalizeConfig(defaults, config);
            set((state) => {
              state.config = normalized;
            });
          },
        };
      }),
      {
        partialize: (state) => ({ config: state.config }),
        equality: (past, current) => past.config === current.config,
        limit: 200,
        handleSet: (handleSet) => {
          // zundo types this as setState, but it's the recorder (pastState, replace, current, delta).
          const record = handleSet as unknown as (...args: unknown[]) => void;
          let lastChange = Number.NEGATIVE_INFINITY;
          return (pastState, replace, currentState, deltaState) => {
            const now = performance.now();
            const startsGroup = now - lastChange >= UNDO_GROUP_MS;
            lastChange = now;
            if (startsGroup) record(pastState, replace, currentState, deltaState);
          };
        },
      },
    ),
  );
}

export type StudioStore = ReturnType<typeof createStudioStore>;
