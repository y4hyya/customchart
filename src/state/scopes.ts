import type { RuntimeDefaults } from '../config/defaults.ts';
import type { PlainObject } from '../config/paths.ts';
import { overlayBaseline } from '../config/scales.ts';
import type { StudioConfig } from '../config/types.ts';

/** Where an option lives: the chart, one series, or an overlay price scale of one pane. */
export type OptionScope =
  | { kind: 'chart' }
  | { kind: 'series'; seriesId: string }
  | { kind: 'priceScale'; paneId: string; scaleId: string };

export const CHART_SCOPE: OptionScope = { kind: 'chart' };

/** The stored (non-default) options of a scope, or undefined when its target doesn't exist. */
export function storedOptions(config: StudioConfig, scope: OptionScope): object | undefined {
  switch (scope.kind) {
    case 'chart':
      return config.chart;
    case 'series':
      return config.series.find((series) => series.id === scope.seriesId)?.options;
    case 'priceScale': {
      const pane = config.panes.find((item) => item.id === scope.paneId);
      return pane ? (pane.priceScales?.[scope.scaleId] ?? {}) : undefined;
    }
  }
}

/** What the scope's unset options fall back to. */
export function scopeDefaults(
  defaults: RuntimeDefaults,
  config: StudioConfig,
  scope: OptionScope,
): object | undefined {
  switch (scope.kind) {
    case 'chart':
      return defaults.chart;
    case 'series': {
      const series = config.series.find((item) => item.id === scope.seriesId);
      return series ? defaults.series[series.type] : undefined;
    }
    case 'priceScale':
      return overlayBaseline(defaults, config.chart);
  }
}

/** Runs `edit` on the scope's options inside a mutable copy of the config. */
export function editScopeOptions(
  draft: StudioConfig,
  scope: OptionScope,
  edit: (options: PlainObject) => void,
): void {
  switch (scope.kind) {
    case 'chart':
      edit(draft.chart);
      return;
    case 'series': {
      const series = draft.series.find((item) => item.id === scope.seriesId);
      if (series) edit(series.options);
      return;
    }
    case 'priceScale': {
      const pane = draft.panes.find((item) => item.id === scope.paneId);
      if (!pane) return;
      pane.priceScales ??= {};
      const options = (pane.priceScales[scope.scaleId] ??= {});
      edit(options);
      return;
    }
  }
}
