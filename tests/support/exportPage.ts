import { readFileSync } from 'node:fs';

import type { Page } from '@playwright/test';
import type { IChartApi } from 'lightweight-charts';

import { takeChartSnapshot } from '../../src/preview/chartSnapshot.ts';
import { collectProblems, isolateNetwork, type NetworkLog } from './network.ts';
import { EXPORT_ORIGIN } from './origins.ts';

const STANDALONE = readFileSync(
  new URL(
    '../../node_modules/lightweight-charts/dist/lightweight-charts.standalone.production.js',
    import.meta.url,
  ),
  'utf8',
);

declare global {
  interface Window {
    /** Charts created by an exported page, captured by the init script below. */
    __exportedCharts?: IChartApi[];
  }
}

/**
 * Runs in the exported page before its scripts. The standalone build assigns a frozen namespace
 * to `window.LightweightCharts`; this setter swaps in a copy whose createChart remembers the
 * chart, so the generated code itself never needs a test hook.
 */
function captureCharts(): void {
  const charts: unknown[] = [];
  let library: unknown;
  Object.defineProperty(window, '__exportedCharts', { value: charts });
  Object.defineProperty(window, 'LightweightCharts', {
    configurable: true,
    get: () => library,
    set: (namespace: { createChart: (...args: unknown[]) => unknown }) => {
      library = {
        ...namespace,
        createChart: (...args: unknown[]) => {
          const chart = namespace.createChart(...args);
          charts.push(chart);
          return chart;
        },
      };
    },
  });
}

export interface OpenedExport {
  problems: string[];
  network: NetworkLog;
}

/**
 * Serves `html` at a fake origin (unpkg answered from node_modules, Binance from the snapshot)
 * and waits until every series of the chart it creates has data.
 */
export async function openExport(page: Page, html: string): Promise<OpenedExport> {
  const problems = collectProblems(page);
  const network = await isolateNetwork(page);
  await page.route('https://unpkg.com/lightweight-charts@*/dist/*', async (route) => {
    await route.fulfill({
      contentType: 'text/javascript',
      headers: { 'access-control-allow-origin': '*' },
      body: STANDALONE,
    });
  });
  await page.route(`${EXPORT_ORIGIN}/`, async (route) => {
    await route.fulfill({ contentType: 'text/html', body: html });
  });
  await page.addInitScript(captureCharts);
  await page.goto(`${EXPORT_ORIGIN}/`);
  await page.waitForFunction(
    () => {
      const chart = window.__exportedCharts?.[0];
      if (!chart) return false;
      const series = chart.panes().flatMap((pane) => pane.getSeries());
      return series.length > 0 && series.every((item) => item.data().length > 0);
    },
    undefined,
    { timeout: 15_000 },
  );
  return { problems, network };
}

/** The same snapshot the app takes of its preview, taken inside the exported page. */
export function exportSnapshot(page: Page): Promise<unknown> {
  return page.evaluate(`(${takeChartSnapshot.toString()})(window.__exportedCharts[0])`);
}
