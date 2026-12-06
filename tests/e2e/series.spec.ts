import { expect, test, type Page } from '@playwright/test';

import { appCode, appConfig, appSnapshot, openApp, waitForChart } from '../support/app.ts';

const card = (page: Page, name: string) => page.getByRole('group', { name, exact: true });
const code = (page: Page) => page.locator('.code-lines');
const option = (page: Page, path: string) => page.locator(`[data-option-path="${path}"]`);

async function addFromMenu(page: Page, menu: string, item: string): Promise<void> {
  await page.getByRole('button', { name: menu }).click();
  await page.getByRole('menuitem', { name: item, exact: true }).click();
}

async function seriesTypesByPane(page: Page): Promise<string[][] | undefined> {
  await waitForChart(page);
  const snapshot = await appSnapshot(page);
  return snapshot?.panes.map((pane) => pane.series.map((series) => series.type));
}

test('adds a line series and edits its options', async ({ page }) => {
  const app = await openApp(page);
  await addFromMenu(page, 'Add series', 'Line');
  // A new series opens, ready to edit.
  await expect(card(page, 'Line').getByRole('button').first()).toHaveAttribute(
    'aria-expanded',
    'true',
  );

  await option(page, 'series.line.color').getByRole('textbox').fill('#ff00aa');
  await expect(code(page)).toContainText('const lineSeries = chart.addSeries(LineSeries, {');
  await expect(code(page)).toContainText("color: '#ff00aa',");
  expect(await seriesTypesByPane(page)).toEqual([['Candlestick', 'Line']]);
  const snapshot = await appSnapshot(page);
  expect(snapshot?.panes[0]?.series[1]?.options).toMatchObject({ color: '#ff00aa' });
  expect(app.problems).toEqual([]);
});

test('adds volume under the price, on an overlay scale of its own', async ({ page }) => {
  await openApp(page);
  await addFromMenu(page, 'Add volume', 'Under the price (overlay)');
  await expect(card(page, 'Volume')).toBeVisible();
  await expect(code(page)).toContainText('volumeSeries.priceScale().applyOptions({');
  await expect(code(page)).toContainText('top: 0.8,');
  await expect(option(page, 'panes.main.priceScales.volume.scaleMargins.top')).toBeVisible();

  expect(await seriesTypesByPane(page)).toEqual([['Candlestick', 'Histogram']]);
  const pane = (await appSnapshot(page))?.panes[0];
  expect(pane?.priceScales.volume).toMatchObject({ scaleMargins: { top: 0.8, bottom: 0 } });
  // Each bar takes the color of its candle's direction.
  const bars = pane?.series[1]?.data as { color?: string }[];
  expect(new Set(bars.map((bar) => bar.color))).toEqual(
    new Set(['rgba(38, 166, 154, 0.5)', 'rgba(239, 83, 80, 0.5)']),
  );
});

test('moves a series to a new pane, then removes the pane', async ({ page }) => {
  await openApp(page);
  await addFromMenu(page, 'Add series', 'Line');
  await card(page, 'Line').getByLabel('Pane').selectOption({ label: 'New pane' });
  await expect(code(page)).toContainText('const lineSeries = chart.addSeries(LineSeries, {}, 1);');
  expect(await seriesTypesByPane(page)).toEqual([['Candlestick'], ['Line']]);
  expect((await appConfig(page))?.panes.map((pane) => pane.id)).toEqual(['main', 'pane']);

  await page.getByRole('button', { name: 'Remove pane 2 and its series' }).click();
  await expect(card(page, 'Line')).toHaveCount(0);
  expect(await seriesTypesByPane(page)).toEqual([['Candlestick']]);
  expect(await appCode(page)).not.toContain('LineSeries');
});

test('hides, duplicates and removes a series', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Hide Candlestick' }).click();
  await expect(page.getByRole('button', { name: 'Show Candlestick' })).toBeVisible();
  await expect(code(page)).toContainText('visible: false,');

  await page.getByRole('button', { name: 'Candlestick: more actions' }).click();
  await page.getByRole('menuitem', { name: 'Duplicate' }).click();
  await expect(card(page, 'Candlestick 2')).toBeVisible();
  expect(await seriesTypesByPane(page)).toEqual([['Candlestick', 'Candlestick']]);

  await page.getByRole('button', { name: 'Candlestick: more actions' }).click();
  await page.getByRole('menuitem', { name: 'Remove' }).click();
  await expect(card(page, 'Candlestick 2')).toHaveCount(0);
  // The copy is the only series left, so it takes the plain name.
  await expect(card(page, 'Candlestick')).toBeVisible();
  expect((await appConfig(page))?.series.map((series) => series.id)).toEqual(['candlestick']);
});

test('search finds series options by name and series type', async ({ page }) => {
  await openApp(page);
  await page.getByRole('searchbox', { name: 'Search options' }).fill('candlestick wick');
  await expect(option(page, 'series.candles.wickUpColor')).toBeVisible();
  await expect(option(page, 'series.candles.upColor')).toHaveCount(0);
  await expect(option(page, 'layout.textColor')).toHaveCount(0);
});
