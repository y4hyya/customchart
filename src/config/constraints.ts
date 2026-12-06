import type { TimeChartOptions } from 'lightweight-charts';

import type { RuntimeDefaults } from './defaults.ts';
import { getPath, isPlainObject } from './paths.ts';
import { overlayBaseline } from './scales.ts';
import type { ChartOptionsPatch, StudioConfig } from './types.ts';

/** The chart-wide price scale options. */
export const CHART_SCALES = ['leftPriceScale', 'rightPriceScale', 'overlayPriceScales'] as const;

/**
 * The library throws unless a scale's margins are 0 or more and add up to at most 1; at 1 the
 * series has no height left, so that's refused too.
 */
export function marginsFit(margins: { top: number; bottom: number }): boolean {
  return margins.top >= 0 && margins.bottom >= 0 && margins.top + margins.bottom < 1;
}

export const MARGINS_RULE = 'the margins must be 0 or more and add up to less than 1';

/**
 * Option combinations the library rejects by throwing (after it has already stored them).
 * The store refuses any edit that introduces one, so the preview can always render the config.
 */
export function chartOptionProblems(
  chart: ChartOptionsPatch,
  defaults: TimeChartOptions,
): string[] {
  const problems: string[] = [];
  for (const scale of CHART_SCALES) {
    const stored = getPath(chart, `${scale}.scaleMargins`);
    const margins = { ...defaults[scale].scaleMargins, ...(isPlainObject(stored) ? stored : {}) };
    if (!marginsFit(margins)) {
      problems.push(`${scale}: ${MARGINS_RULE}.`);
    }
  }
  return problems;
}

/** `chartOptionProblems`, plus the same margin rule for every pane's overlay scale overrides. */
export function configProblems(config: StudioConfig, defaults: RuntimeDefaults): string[] {
  const problems = chartOptionProblems(config.chart, defaults.chart);
  const baseline = overlayBaseline(defaults, config.chart).scaleMargins;
  for (const pane of config.panes) {
    for (const [scaleId, options] of Object.entries(pane.priceScales ?? {})) {
      const margins = { ...baseline, ...options.scaleMargins };
      if (!marginsFit(margins)) {
        problems.push(`Pane ${pane.id}, scale ${scaleId}: ${MARGINS_RULE}.`);
      }
    }
  }
  return problems;
}
