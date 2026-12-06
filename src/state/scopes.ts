import {
  MARKERS_OPTIONS_DEFAULTS,
  WATERMARK_DEFAULTS,
  WATERMARK_LINE_DEFAULTS,
} from '../config/annotations.ts';
import type { RuntimeDefaults } from '../config/defaults.ts';
import type { PlainObject } from '../config/paths.ts';
import { overlayBaseline } from '../config/scales.ts';
import type { StudioConfig } from '../config/types.ts';

/**
 * Where an option lives: the chart, one series, an overlay price scale of one pane, or one of the
 * annotations: a price line, a series' markers plugin, a pane's text watermark or one of its lines.
 */
export type OptionScope =
  | { kind: 'chart' }
  | { kind: 'series'; seriesId: string }
  | { kind: 'priceScale'; paneId: string; scaleId: string }
  | { kind: 'priceLine'; seriesId: string; lineId: string }
  | { kind: 'markers'; seriesId: string }
  | { kind: 'watermark'; paneId: string }
  | { kind: 'watermarkLine'; paneId: string; index: number };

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
    case 'priceLine':
      return config.series
        .find((series) => series.id === scope.seriesId)
        ?.priceLines.find((line) => line.id === scope.lineId);
    case 'markers': {
      const series = config.series.find((item) => item.id === scope.seriesId);
      return series ? (series.markersOptions ?? {}) : undefined;
    }
    case 'watermark': {
      const pane = config.panes.find((item) => item.id === scope.paneId);
      return pane ? (pane.watermark ?? {}) : undefined;
    }
    case 'watermarkLine':
      return config.panes.find((pane) => pane.id === scope.paneId)?.watermark?.lines?.[scope.index];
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
    case 'priceLine':
      return defaults.priceLine;
    case 'markers':
      return MARKERS_OPTIONS_DEFAULTS;
    case 'watermark':
      return WATERMARK_DEFAULTS;
    case 'watermarkLine':
      return WATERMARK_LINE_DEFAULTS;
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
    case 'priceLine': {
      const line = draft.series
        .find((series) => series.id === scope.seriesId)
        ?.priceLines.find((item) => item.id === scope.lineId);
      if (line) edit(line);
      return;
    }
    case 'markers': {
      const series = draft.series.find((item) => item.id === scope.seriesId);
      if (series) edit((series.markersOptions ??= {}));
      return;
    }
    case 'watermark': {
      // Options of a pane without a watermark have nothing to show; the normalizer drops them.
      const pane = draft.panes.find((item) => item.id === scope.paneId);
      if (pane) edit((pane.watermark ??= { lines: [] }));
      return;
    }
    case 'watermarkLine': {
      const line = draft.panes.find((pane) => pane.id === scope.paneId)?.watermark?.lines?.[
        scope.index
      ];
      if (line) edit(line);
      return;
    }
  }
}
