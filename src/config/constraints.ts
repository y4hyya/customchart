import type { TimeChartOptions } from 'lightweight-charts';

import type { RuntimeDefaults } from './defaults.ts';
import { getPath, isPlainObject } from './paths.ts';
import { overlayBaseline } from './scales.ts';
import type { ChartOptionsPatch, StudioConfig } from './types.ts';

const SCALES = ['leftPriceScale', 'rightPriceScale', 'overlayPriceScales'] as const;

/**
 * Option combinations the library rejects by throwing (after it has already stored them).
 * The store refuses any edit that introduces one, so the preview can always render the config.
 */
export function chartOptionProblems(
  chart: ChartOptionsPatch,
  defaults: TimeChartOptions,
): string[] {
  const problems: string[] = [];
  for (const scale of SCALES) {
    const stored = getPath(chart, `${scale}.scaleMargins`);
    const margins = { ...defaults[scale].scaleMargins, ...(isPlainObject(stored) ? stored : {}) };
    if (margins.top + margins.bottom >= 1) {
      problems.push(`${scale}: the top and bottom margins must add up to less than 1.`);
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
      if (margins.top + margins.bottom >= 1) {
        problems.push(
          `Pane ${pane.id}, scale ${scaleId}: the top and bottom margins must add up to less than 1.`,
        );
      }
    }
  }
  return problems;
}
