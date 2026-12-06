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
    /** Charts created by an exported page, captured by the init scripts below. */
    __exportedCharts?: IChartApi[];
    /** Markers plugins by series, with the options they were created with. */
    __exportedMarkers?: Map<unknown, { plugin: unknown; options: unknown }>;
    /** Text watermark options by pane. */
    __exportedWatermarks?: Map<unknown, unknown>;
  }
}

type Factory = (...args: unknown[]) => unknown;

interface Library {
  createChart: Factory;
  createSeriesMarkers: Factory;
  createTextWatermark: Factory;
}

/**
 * Runs in the exported page before its scripts. The standalone build assigns a frozen namespace
 * to `window.LightweightCharts`; this setter swaps in a copy whose factories remember what they
 * create (the chart, markers plugins, watermarks), so the generated code itself never needs a
 * test hook.
 */
function captureCharts(): void {
  const charts: unknown[] = [];
  const markers = new Map<unknown, { plugin: unknown; options: unknown }>();
  const watermarks = new Map<unknown, unknown>();
  let library: unknown;
  Object.defineProperty(window, '__exportedCharts', { value: charts });
  Object.defineProperty(window, '__exportedMarkers', { value: markers });
  Object.defineProperty(window, '__exportedWatermarks', { value: watermarks });
  Object.defineProperty(window, 'LightweightCharts', {
    configurable: true,
    get: () => library,
    set: (namespace: Library) => {
      library = {
        ...namespace,
        createChart: (...args: unknown[]) => {
          const chart = namespace.createChart(...args);
          charts.push(chart);
          return chart;
        },
        createSeriesMarkers: (series: unknown, list: unknown, options: unknown) => {
          const plugin = namespace.createSeriesMarkers(series, list, options);
          markers.set(series, { plugin, options });
          return plugin;
        },
        createTextWatermark: (pane: unknown, options: unknown) => {
          const plugin = namespace.createTextWatermark(pane, options);
          watermarks.set(pane, options);
          return plugin;
        },
      };
    },
  });
}

export interface OpenedExport {
  problems: string[];
  network: NetworkLog;
}

/** Waits until the exported page has created its chart and every series has data. */
async function waitForExportedChart(page: Page): Promise<void> {
  await page.waitForFunction(
    () => {
      const chart = window.__exportedCharts?.[0];
      if (!chart) return false;
      // Series are added in the same task as the chart, so none missing here means none at all.
      const series = chart.panes().flatMap((pane) => pane.getSeries());
      return series.every((item) => item.data().length > 0);
    },
    undefined,
    { timeout: 15_000 },
  );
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
  await waitForExportedChart(page);
  return { problems, network };
}

const NODE_MODULES = new URL('../../node_modules/', import.meta.url);

/**
 * What the page imports as `lightweight-charts`: the real ES module build, with factories that
 * remember what they create. (Module namespaces are frozen, so this stands in for the trap that
 * `captureCharts` sets on the global.) Local exports win over the `export *` names.
 */
const LIBRARY_WRAPPER = `import * as library from '/lib/lightweight-charts.mjs';
export * from '/lib/lightweight-charts.mjs';
export function createChart(...args) {
  const chart = library.createChart(...args);
  window.__exportedCharts.push(chart);
  return chart;
}
export function createSeriesMarkers(series, markers, options) {
  const plugin = library.createSeriesMarkers(series, markers, options);
  window.__exportedMarkers.set(series, { plugin, options });
  return plugin;
}
export function createTextWatermark(pane, options) {
  const plugin = library.createTextWatermark(pane, options);
  window.__exportedWatermarks.set(pane, options);
  return plugin;
}
`;

const IMPORT_MAP = JSON.stringify({
  imports: {
    'lightweight-charts': '/lib/lightweight-charts-wrapper.mjs',
    'fancy-canvas': '/lib/fancy-canvas/index.mjs',
  },
});

/**
 * Serves an exported ES module project the way its bundler would run it: index.html with an
 * import map in place of Vite's resolution, the files under /src, and the npm packages from
 * node_modules. Waits until every series of the chart has data.
 */
export async function openModuleExport(
  page: Page,
  files: readonly { path: string; content: string }[],
): Promise<OpenedExport> {
  const problems = collectProblems(page);
  const network = await isolateNetwork(page);
  const file = (path: string) => files.find((item) => item.path === path)?.content;
  const index = file('index.html') ?? '';
  const html = index.replace(
    '<head>',
    `<head>\n    <script type="importmap">${IMPORT_MAP}</script>`,
  );
  await page.route(`${EXPORT_ORIGIN}/**`, async (route) => {
    const path = new URL(route.request().url()).pathname.slice(1);
    const javascript = { contentType: 'text/javascript' };
    if (path === '') {
      await route.fulfill({ contentType: 'text/html', body: html });
    } else if (path === 'lib/lightweight-charts-wrapper.mjs') {
      await route.fulfill({ ...javascript, body: LIBRARY_WRAPPER });
    } else if (path === 'lib/lightweight-charts.mjs') {
      const url = new URL(
        'lightweight-charts/dist/lightweight-charts.production.mjs',
        NODE_MODULES,
      );
      await route.fulfill({ ...javascript, body: readFileSync(url, 'utf8') });
    } else if (path.startsWith('lib/fancy-canvas/')) {
      const name = path.slice('lib/fancy-canvas/'.length);
      await route.fulfill({
        ...javascript,
        body: readFileSync(new URL(`fancy-canvas/${name}`, NODE_MODULES), 'utf8'),
      });
    } else if (file(path) !== undefined) {
      await route.fulfill({ ...javascript, body: file(path) });
    } else {
      await route.fulfill({ status: 404, body: '' });
    }
  });
  await page.addInitScript(() => {
    Object.defineProperty(window, '__exportedCharts', { value: [] });
    Object.defineProperty(window, '__exportedMarkers', { value: new Map() });
    Object.defineProperty(window, '__exportedWatermarks', { value: new Map() });
  });
  await page.goto(`${EXPORT_ORIGIN}/`);
  await waitForExportedChart(page);
  return { problems, network };
}

/** The same snapshot the app takes of its preview, taken inside the exported page. */
export function exportSnapshot(page: Page): Promise<unknown> {
  const extras = '{ markers: window.__exportedMarkers, watermarks: window.__exportedWatermarks }';
  return page.evaluate(`(${takeChartSnapshot.toString()})(window.__exportedCharts[0], ${extras})`);
}
