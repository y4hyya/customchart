import type { TimeChartOptions } from 'lightweight-charts';

import { getPath, isPlainObject } from './paths.ts';
import type { ChartOptionsPatch } from './types.ts';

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
