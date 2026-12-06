import type {
  SeriesMarkerPosition,
  SeriesMarkerShape,
  SeriesMarkersOptions,
  SeriesPartialOptionsMap,
} from 'lightweight-charts';
import { temporal } from 'zundo';
import { immer } from 'zustand/middleware/immer';
import { createStore } from 'zustand/vanilla';

import type { WatermarkConfig } from '../config/annotations.ts';
import { configProblems } from '../config/constraints.ts';
import type { RuntimeDefaults } from '../config/defaults.ts';
import { nextId, uniqueId } from '../config/ids.ts';
import { normalizeConfig } from '../config/normalizeConfig.ts';
import { deepClone, reuseEqual, setPath, unsetPath } from '../config/paths.ts';
import { isOverlayScaleId, overlayScaleIds } from '../config/scales.ts';
import type {
  BinanceSourceConfig,
  MarkerConfig,
  PriceLineConfig,
  SeriesConfig,
  SeriesOptionsPatch,
  SeriesType,
  StudioConfig,
} from '../config/types.ts';
import { isOhlcType, isVolumeSource } from '../data/seriesData.ts';
import { applyLookTo, type Look } from '../presets/index.ts';
import { SERIES_OPTION_KEYS } from '../registry/index.ts';
import { CHART_SCOPE, editScopeOptions, type OptionScope } from './scopes.ts';

/** Changes closer together than this (a slider drag, typing) become one undo step. */
export const UNDO_GROUP_MS = 400;

/** Where the "Add volume" helper puts the bars. */
export type VolumePlacement = 'overlay' | 'pane';

/** The volume overlay sits in the bottom fifth of the pane, under the price. */
export const VOLUME_OVERLAY_MARGINS = { top: 0.8, bottom: 0 };

/** The candle window of a Binance source. `endTime: undefined` follows the latest candles. */
export type DataWindowPatch = Partial<Pick<BinanceSourceConfig, 'interval' | 'limit' | 'endTime'>>;

/** The editable fields of a marker. A price position needs `price`. */
export interface MarkerFields {
  time: number;
  position: SeriesMarkerPosition;
  shape: SeriesMarkerShape;
  color: string;
  text?: string;
  size?: number;
  price?: number;
}

/** A new price line: its price and any options. */
export type PriceLineFields = Omit<PriceLineConfig, 'id'>;

export interface StudioState {
  /** Only non-default values. Replace it through the actions below, never by mutation. */
  config: StudioConfig;

  /** Sets one option. A value equal to the default removes it from the config. */
  setOption: (scope: OptionScope, path: string, value: unknown) => void;
  resetOption: (scope: OptionScope, path: string) => void;
  resetOptions: (scope: OptionScope, paths: readonly string[]) => void;
  setChartOption: (path: string, value: unknown) => void;
  resetChartOption: (path: string) => void;
  resetChartOptions: (paths: readonly string[]) => void;
  /** Every option back to its default. Series, panes and price scale choices stay. */
  resetAll: () => void;
  /** Series options, pane sizes, overlay scales and volume colors back to their defaults. */
  resetSeriesAndPanes: () => void;

  /** Adds a series to the main pane and returns its id. */
  addSeries: (type: SeriesType, options?: SeriesOptionsPatch) => string;
  /** Adds volume bars derived from the candles, as an overlay or in a pane of their own. */
  addVolume: (placement: VolumePlacement) => string;
  duplicateSeries: (id: string) => string | undefined;
  removeSeries: (id: string) => void;
  /** Moves a series one place up or down among the series of its pane (draw order). */
  moveSeries: (id: string, offset: -1 | 1) => void;
  /** Changes the type, keeping the options the new type also has. */
  setSeriesType: (id: string, type: SeriesType) => void;
  /** Moves a series to another pane, or to a new pane at the bottom with `'new'`. */
  setSeriesPane: (id: string, paneId: string) => void;
  setPaneStretch: (paneId: string, value: number | undefined) => void;
  /** Removes a pane and its series. The last pane can't be removed. */
  removePane: (paneId: string) => void;
  setVolumeColor: (
    sourceId: string,
    key: 'upColor' | 'downColor',
    value: string | undefined,
  ) => void;

  setDataWindow: (sourceId: string, patch: DataWindowPatch) => void;

  /** Adds markers to a series and returns their ids. */
  addMarkers: (seriesId: string, markers: readonly MarkerFields[]) => string[];
  updateMarker: (seriesId: string, markerId: string, patch: Partial<MarkerFields>) => void;
  removeMarker: (seriesId: string, markerId: string) => void;
  clearMarkers: (seriesId: string) => void;
  /** Options of the series' markers plugin; `undefined` resets one. */
  setMarkersOption: <K extends keyof SeriesMarkersOptions>(
    seriesId: string,
    key: K,
    value: SeriesMarkersOptions[K] | undefined,
  ) => void;

  addPriceLine: (seriesId: string, line: PriceLineFields) => string;
  /** Sets one option of a price line; `undefined` resets it. */
  setPriceLineOption: (seriesId: string, lineId: string, key: string, value: unknown) => void;
  removePriceLine: (seriesId: string, lineId: string) => void;

  /** Removes every marker, markers option and price line, in one undo step. */
  clearAnnotations: () => void;

  /** Replaces a pane's text watermark; `undefined` removes it. */
  setWatermark: (paneId: string, watermark: WatermarkConfig | undefined) => void;
  /** Removes every pane's text watermark, in one undo step. */
  clearWatermarks: () => void;

  /** Restyles the chart with a built-in look; series, data and annotations stay. */
  applyLook: (look: Look) => void;

  /** Replaces the whole config (fixtures, imports, share links). */
  loadConfig: (config: StudioConfig) => void;
}

export const NEW_PANE = 'new';

/** An overlay scale id that no series of the pane uses yet. */
export function newOverlayScaleId(config: StudioConfig, paneId: string): string {
  return uniqueId('overlay', overlayScaleIds(config.series, paneId));
}

/** The Binance source every series reads from in v1. */
function rootSourceId(config: StudioConfig): string {
  const entry = Object.entries(config.dataSources).find(([, source]) => source.kind === 'binance');
  if (entry) return entry[0];
  config.dataSources.btcusdt = { kind: 'binance', symbol: 'BTCUSDT', interval: '1h', limit: 500 };
  return 'btcusdt';
}

function seriesIdBase(series: SeriesConfig, config: StudioConfig): string {
  return !isOhlcType(series.type) && isVolumeSource(config.dataSources[series.dataSourceId])
    ? 'volume'
    : series.type.toLowerCase();
}

function clearOptionChoices(config: StudioConfig): void {
  config.series = config.series.map((series) => {
    const { priceScaleId } = series.options;
    return {
      ...series,
      options: priceScaleId === undefined ? {} : { priceScaleId },
    };
  });
  for (const pane of config.panes) {
    delete pane.stretchFactor;
    delete pane.priceScales;
  }
  for (const source of Object.values(config.dataSources)) {
    if (source.kind === 'derived') {
      delete source.upColor;
      delete source.downColor;
    }
  }
}

export function createStudioStore(defaults: RuntimeDefaults, initial: StudioConfig) {
  /** Set around actions that are one undo step each, whatever was edited just before or after. */
  let ownStep = false;
  return createStore<StudioState>()(
    temporal(
      immer((set, get) => {
        /**
         * Applies an edit to a copy of the config and normalizes it. Skips no-ops, and refuses edits
         * that create a combination the library would throw on. Unchanged parts keep their
         * identity, so the preview and the UI only see what really changed.
         */
        const update = (edit: (draft: StudioConfig) => void): void => {
          const current = get().config;
          const draft = deepClone(current);
          edit(draft);
          const next = reuseEqual(current, normalizeConfig(defaults, draft));
          if (next === current) return;
          const before = new Set(configProblems(current, defaults));
          if (configProblems(next, defaults).some((problem) => !before.has(problem))) return;
          set((state) => {
            state.config = next;
          });
        };

        /** Runs a whole-chart action (opening a config, a look, a reset) as its own undo step. */
        const ownUndoStep = (run: () => void): void => {
          ownStep = true;
          run();
          ownStep = true;
        };

        const findSeries = (config: StudioConfig, id: string) =>
          config.series.find((series) => series.id === id);

        return {
          config: normalizeConfig(defaults, initial),

          setOption(scope, path, value) {
            update((draft) => {
              editScopeOptions(draft, scope, (options) => {
                setPath(options, path, value);
              });
            });
          },
          resetOption(scope, path) {
            update((draft) => {
              editScopeOptions(draft, scope, (options) => {
                unsetPath(options, path);
              });
            });
          },
          resetOptions(scope, paths) {
            update((draft) => {
              editScopeOptions(draft, scope, (options) => {
                for (const path of paths) unsetPath(options, path);
              });
            });
          },
          setChartOption: (path, value) => {
            get().setOption(CHART_SCOPE, path, value);
          },
          resetChartOption: (path) => {
            get().resetOption(CHART_SCOPE, path);
          },
          resetChartOptions: (paths) => {
            get().resetOptions(CHART_SCOPE, paths);
          },
          resetAll() {
            ownUndoStep(() => {
              update((draft) => {
                draft.chart = {};
                clearOptionChoices(draft);
              });
            });
          },
          resetSeriesAndPanes() {
            ownUndoStep(() => {
              update(clearOptionChoices);
            });
          },

          addSeries(type, options = {}) {
            let id = '';
            update((draft) => {
              id = uniqueId(
                type.toLowerCase(),
                draft.series.map((series) => series.id),
              );
              draft.series.push({
                id,
                type,
                paneId: draft.panes[0]?.id ?? 'main',
                dataSourceId: rootSourceId(draft),
                options,
                markers: [],
                priceLines: [],
              });
            });
            return id;
          },
          addVolume(placement) {
            let id = '';
            update((draft) => {
              const sourceId = uniqueId('volume', Object.keys(draft.dataSources));
              draft.dataSources[sourceId] = {
                kind: 'derived',
                from: rootSourceId(draft),
                transform: 'volumeHistogram',
              };
              id = uniqueId(
                'volume',
                draft.series.map((series) => series.id),
              );
              let paneId = draft.panes[0]?.id ?? 'main';
              const options: SeriesPartialOptionsMap['Histogram'] = {
                priceFormat: { type: 'volume' },
              };
              if (placement === 'overlay') {
                const pane = draft.panes[0];
                const scaleId = uniqueId('volume', overlayScaleIds(draft.series, paneId));
                options.priceScaleId = scaleId;
                if (pane) {
                  pane.priceScales = {
                    ...pane.priceScales,
                    [scaleId]: { scaleMargins: { ...VOLUME_OVERLAY_MARGINS } },
                  };
                }
              } else {
                paneId = uniqueId(
                  'pane',
                  draft.panes.map((pane) => pane.id),
                );
                draft.panes.push({ id: paneId });
              }
              draft.series.push({
                id,
                type: 'Histogram',
                paneId,
                dataSourceId: sourceId,
                options,
                markers: [],
                priceLines: [],
              });
            });
            return id;
          },
          duplicateSeries(id) {
            let copyId: string | undefined;
            update((draft) => {
              const index = draft.series.findIndex((series) => series.id === id);
              const series = draft.series[index];
              if (!series) return;
              copyId = uniqueId(
                seriesIdBase(series, draft),
                draft.series.map((item) => item.id),
              );
              draft.series.splice(index + 1, 0, { ...deepClone(series), id: copyId });
            });
            return copyId;
          },
          removeSeries(id) {
            update((draft) => {
              draft.series = draft.series.filter((series) => series.id !== id);
            });
          },
          moveSeries(id, offset) {
            update((draft) => {
              const index = draft.series.findIndex((series) => series.id === id);
              const series = draft.series[index];
              if (!series) return;
              let other = index + offset;
              let neighbour = draft.series[other];
              while (neighbour && neighbour.paneId !== series.paneId) {
                other += offset;
                neighbour = draft.series[other];
              }
              if (!neighbour) return;
              draft.series[index] = neighbour;
              draft.series[other] = series;
            });
          },
          setSeriesType(id, type) {
            update((draft) => {
              const index = draft.series.findIndex((series) => series.id === id);
              const series = draft.series[index];
              if (!series || series.type === type) return;
              const keys = SERIES_OPTION_KEYS[type];
              const options = Object.fromEntries(
                Object.entries(series.options).filter(([key]) => keys.has(key)),
              );
              const keepsSource = !(
                isOhlcType(type) && isVolumeSource(draft.dataSources[series.dataSourceId])
              );
              draft.series[index] = {
                ...series,
                type,
                options,
                dataSourceId: keepsSource ? series.dataSourceId : rootSourceId(draft),
              };
            });
          },
          setSeriesPane(id, paneId) {
            update((draft) => {
              const series = findSeries(draft, id);
              if (!series) return;
              let target = draft.panes.find((pane) => pane.id === paneId);
              if (paneId === NEW_PANE) {
                target = {
                  id: uniqueId(
                    'pane',
                    draft.panes.map((pane) => pane.id),
                  ),
                };
                draft.panes.push(target);
              }
              if (!target || target.id === series.paneId) return;
              // An overlay scale's settings move along when this series was its only user.
              const scaleId = series.options.priceScaleId;
              const source = draft.panes.find((pane) => pane.id === series.paneId);
              const override = isOverlayScaleId(scaleId)
                ? source?.priceScales?.[scaleId]
                : undefined;
              const shared = draft.series.some(
                (other) =>
                  other !== series &&
                  other.paneId === series.paneId &&
                  other.options.priceScaleId === scaleId,
              );
              if (scaleId && override && !shared && !target.priceScales?.[scaleId]) {
                target.priceScales = { ...target.priceScales, [scaleId]: override };
              }
              series.paneId = target.id;
            });
          },
          setPaneStretch(paneId, value) {
            update((draft) => {
              const pane = draft.panes.find((item) => item.id === paneId);
              if (!pane) return;
              if (value === undefined) delete pane.stretchFactor;
              else if (value > 0) pane.stretchFactor = value;
            });
          },
          removePane(paneId) {
            update((draft) => {
              if (draft.panes.length <= 1) return;
              draft.panes = draft.panes.filter((pane) => pane.id !== paneId);
              draft.series = draft.series.filter((series) => series.paneId !== paneId);
            });
          },
          setVolumeColor(sourceId, key, value) {
            update((draft) => {
              const source = draft.dataSources[sourceId];
              if (source?.kind !== 'derived') return;
              // The normalizer drops undefined colors.
              source[key] = value;
            });
          },

          setDataWindow(sourceId, patch) {
            update((draft) => {
              const source = draft.dataSources[sourceId];
              if (source?.kind !== 'binance') return;
              // The normalizer drops an undefined end time (follow the latest candles).
              Object.assign(source, patch);
            });
          },

          addMarkers(seriesId, markers) {
            const ids: string[] = [];
            update((draft) => {
              const series = findSeries(draft, seriesId);
              if (!series) return;
              for (const fields of markers) {
                const id = nextId(
                  'm',
                  series.markers.map((marker) => marker.id),
                );
                series.markers.push({ ...fields, id } as MarkerConfig);
                ids.push(id);
              }
            });
            return ids;
          },
          updateMarker(seriesId, markerId, patch) {
            update((draft) => {
              const marker = findSeries(draft, seriesId)?.markers.find(
                (item) => item.id === markerId,
              );
              if (marker) Object.assign(marker, patch);
            });
          },
          removeMarker(seriesId, markerId) {
            update((draft) => {
              const series = findSeries(draft, seriesId);
              if (series) series.markers = series.markers.filter((item) => item.id !== markerId);
            });
          },
          clearMarkers(seriesId) {
            update((draft) => {
              const series = findSeries(draft, seriesId);
              if (series) series.markers = [];
            });
          },
          setMarkersOption(seriesId, key, value) {
            update((draft) => {
              const series = findSeries(draft, seriesId);
              if (!series) return;
              // The normalizer drops undefined and default values.
              series.markersOptions = { ...series.markersOptions, [key]: value };
            });
          },

          addPriceLine(seriesId, line) {
            let id = '';
            update((draft) => {
              const series = findSeries(draft, seriesId);
              if (!series) return;
              id = nextId(
                'line',
                series.priceLines.map((item) => item.id),
              );
              series.priceLines.push({ ...line, id });
            });
            return id;
          },
          setPriceLineOption(seriesId, lineId, key, value) {
            update((draft) => {
              const line = findSeries(draft, seriesId)?.priceLines.find(
                (item) => item.id === lineId,
              );
              // The normalizer drops undefined and default values; the price always stays.
              if (line && !(key === 'price' && value === undefined)) {
                (line as Record<string, unknown>)[key] = value;
              }
            });
          },
          removePriceLine(seriesId, lineId) {
            update((draft) => {
              const series = findSeries(draft, seriesId);
              if (series) {
                series.priceLines = series.priceLines.filter((item) => item.id !== lineId);
              }
            });
          },

          clearAnnotations() {
            update((draft) => {
              for (const series of draft.series) {
                series.markers = [];
                delete series.markersOptions;
                series.priceLines = [];
              }
            });
          },

          setWatermark(paneId, watermark) {
            update((draft) => {
              const pane = draft.panes.find((item) => item.id === paneId);
              if (!pane) return;
              if (watermark === undefined) delete pane.watermark;
              else pane.watermark = watermark;
            });
          },
          clearWatermarks() {
            update((draft) => {
              for (const pane of draft.panes) delete pane.watermark;
            });
          },

          applyLook(look) {
            ownUndoStep(() => {
              update((draft) => {
                applyLookTo(draft, look);
              });
            });
          },
          loadConfig(config) {
            ownUndoStep(() => {
              const next = reuseEqual(get().config, normalizeConfig(defaults, config));
              set((state) => {
                state.config = next;
              });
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
            const startsGroup = ownStep || now - lastChange >= UNDO_GROUP_MS;
            ownStep = false;
            lastChange = now;
            if (startsGroup) record(pastState, replace, currentState, deltaState);
          };
        },
      },
    ),
  );
}

export type StudioStore = ReturnType<typeof createStudioStore>;
