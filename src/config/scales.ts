import type { DeepPartial, PriceScaleOptions } from 'lightweight-charts';

import type { RuntimeDefaults } from './defaults.ts';
import { normalizeOptions } from './normalize.ts';
import { isPlainObject, mergeOptions, type PlainObject } from './paths.ts';
import type { ChartOptionsPatch, SeriesConfig } from './types.ts';

export type PriceScalePatch = DeepPartial<PriceScaleOptions>;

/** 'left' and 'right' exist in every pane; any other id is an overlay scale. */
export function isOverlayScaleId(id: string | undefined): id is string {
  return id !== undefined && id !== 'left' && id !== 'right';
}

/** The price scale id a series asked for, if any (the library picks one when it's unset). */
export function seriesScaleId(series: SeriesConfig): string | undefined {
  return series.options.priceScaleId;
}

/** Overlay scale ids used by the series of a pane, in order of first use. */
export function overlayScaleIds(series: readonly SeriesConfig[], paneId: string): string[] {
  const ids: string[] = [];
  for (const item of series) {
    const id = seriesScaleId(item);
    if (item.paneId === paneId && isOverlayScaleId(id) && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

/**
 * The options an overlay scale gets when the library creates it: the chart's `overlayPriceScales`
 * (library defaults plus the config's changes). Per-pane overrides are stored relative to this.
 */
export function overlayBaseline(
  defaults: RuntimeDefaults,
  chart: ChartOptionsPatch,
): PriceScaleOptions {
  return mergeOptions(defaults.priceScales.overlay, chart.overlayPriceScales);
}

/**
 * Only the values that differ from the baseline. `scaleMargins` stays whole: the library's
 * `priceScale().applyOptions()` throws on a partial group.
 */
export function normalizeScaleOverride(
  baseline: PriceScaleOptions,
  override: PriceScalePatch,
): PriceScalePatch {
  const result = normalizeOptions(baseline, override) as PlainObject;
  if (isPlainObject(result.scaleMargins)) {
    result.scaleMargins = {
      top: override.scaleMargins?.top ?? baseline.scaleMargins.top,
      bottom: override.scaleMargins?.bottom ?? baseline.scaleMargins.bottom,
    };
  }
  return result;
}
