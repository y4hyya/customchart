import { expect, test, type Page } from '@playwright/test';

import {
  appCode,
  appConfig,
  appSnapshot,
  loadConfig,
  openApp,
  waitForChart,
} from '../support/app.ts';
import { readConfigFixtures } from '../support/fixtures.ts';

/** Formatted values below depend on the locale; the app's own labels are UTC. */
test.use({ locale: 'en-US', timezoneId: 'UTC' });

const code = (page: Page) => page.locator('.code-lines');
const option = (page: Page, path: string) => page.locator(`[data-option-path="${path}"]`);
const panel = (page: Page) => page.getByRole('complementary', { name: 'Chart options' });

/** Opens a section of the controls panel unless it's open. */
async function openSection(page: Page, title: RegExp): Promise<void> {
  const trigger = panel(page).getByRole('button', { name: title });
  if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click();
}

interface Bar {
  time: number;
  close: number;
}

/** The last candle the preview shows in its first series. */
async function lastBar(page: Page): Promise<Bar> {
  await waitForChart(page);
  const snapshot = await appSnapshot(page);
  const bars = (snapshot?.panes[0]?.series[0]?.data ?? []) as Bar[];
  const bar = bars.at(-1);
  if (!bar) throw new Error('no candles');
  return bar;
}

test('the Data section changes the candle window, pins it and refreshes it', async ({ page }) => {
  const app = await openApp(page);
  await openSection(page, /^Data/);
  const data = page.locator('[data-source-id="btcusdt"]');

  await data.getByLabel('Interval', { exact: true }).selectOption({ label: '4 hours' });
  await expect(code(page)).toContainText("interval: '4h',");
  await expect
    .poll(() => app.network.binance.some((url) => url.includes('interval=4h')))
    .toBe(true);
  await data.getByRole('spinbutton', { name: 'Candles' }).fill('300');
  await expect(code(page)).toContainText("limit: '300',");

  // Pinning ends the window with the last candle on the chart (its close time).
  const last = await lastBar(page);
  await data.getByRole('switch', { name: 'Pin window' }).click();
  const endTime = last.time * 1000 + 4 * 3_600_000 - 1;
  expect((await appConfig(page))?.dataSources.btcusdt).toEqual({
    kind: 'binance',
    symbol: 'BTCUSDT',
    interval: '4h',
    limit: 300,
    endTime,
  });
  await expect(code(page)).toContainText(`endTime: '${String(endTime)}',`);
  await expect(data).toContainText('Ends with the candle of');
  await expect
    .poll(() => app.network.binance.some((url) => url.includes(`endTime=${String(endTime)}`)))
    .toBe(true);

  const requests = app.network.binance.length;
  await data.getByRole('button', { name: 'Refresh candles' }).click();
  await expect.poll(() => app.network.binance.length).toBeGreaterThan(requests);
  await waitForChart(page);

  await page.getByRole('button', { name: 'Reset Data' }).click();
  expect((await appConfig(page))?.dataSources.btcusdt).toEqual({
    kind: 'binance',
    symbol: 'BTCUSDT',
    interval: '1h',
    limit: 500,
  });
  expect(app.problems).toEqual([]);
  expect(app.network.blocked).toEqual([]);
});

test('suggests times on the axis for intraday candles', async ({ page }) => {
  await openApp(page);
  await openSection(page, /^Time scale/);
  await option(page, 'timeScale.timeVisible').getByRole('switch').click();
  await openSection(page, /^Data/);
  const hint = page.getByText('Intraday candles read better with times on the time axis.');
  await expect(hint).toBeVisible();
  await page.getByRole('button', { name: 'Show times' }).click();
  expect((await appConfig(page))?.chart.timeScale?.timeVisible).toBe(true);
  await expect(hint).toHaveCount(0);
});

test('adds, edits and removes markers', async ({ page }) => {
  const app = await openApp(page);
  await openSection(page, /^Markers & price lines/);
  const markers = async () => (await appConfig(page))?.series[0]?.markers ?? [];
  const last = await lastBar(page);

  await page.getByRole('button', { name: 'Add a marker to Candlestick' }).click();
  expect(await markers()).toEqual([
    { id: 'm1', time: last.time, position: 'aboveBar', shape: 'arrowDown', color: '#2962FF' },
  ]);
  await expect(code(page)).toContainText('createSeriesMarkers(candlestickSeries, [');

  // The new marker's editor is open.
  const editor = page.getByRole('group', { name: /^Edit marker at/ });
  await editor.getByLabel('Text', { exact: true }).fill('Entry');
  await expect(code(page)).toContainText("text: 'Entry',");
  // A price position takes the close of the marker's candle.
  await editor.getByLabel('Position', { exact: true }).selectOption({ label: 'At price' });
  expect((await markers())[0]).toMatchObject({ position: 'atPriceMiddle', price: last.close });
  await editor.getByLabel('Time (UTC)', { exact: true }).fill('2026-12-01T10:00');
  expect((await markers())[0]?.time).toBe(Date.UTC(2026, 11, 1, 10) / 1000);
  await waitForChart(page);
  const snapshot = await appSnapshot(page);
  expect(snapshot?.panes[0]?.series[0]?.markers).toEqual([
    expect.objectContaining({ text: 'Entry', position: 'atPriceMiddle', price: last.close }),
  ]);

  await page.getByRole('button', { name: 'Add random markers to Candlestick' }).click();
  expect(await markers()).toHaveLength(6);
  await page
    .getByRole('button', { name: /^Remove marker at/ })
    .first()
    .click();
  expect(await markers()).toHaveLength(5);
  await page.getByRole('button', { name: 'Remove every marker of Candlestick' }).click();
  expect(await markers()).toEqual([]);
  expect(await appCode(page)).not.toContain('createSeriesMarkers');
  expect(app.problems).toEqual([]);
});

test('markers on a moving window suggest pinning it', async ({ page }) => {
  await openApp(page);
  await openSection(page, /^Markers & price lines/);
  await page.getByRole('button', { name: 'Add a marker to Candlestick' }).click();
  await page.getByRole('button', { name: 'Pin the window' }).click();
  expect((await appConfig(page))?.dataSources.btcusdt).toHaveProperty('endTime');
  await expect(page.getByRole('button', { name: 'Pin the window' })).toHaveCount(0);
});

test('adds, edits and removes a price line', async ({ page }) => {
  await openApp(page);
  await openSection(page, /^Markers & price lines/);
  const lines = async () => (await appConfig(page))?.series[0]?.priceLines ?? [];
  const last = await lastBar(page);

  await page.getByRole('button', { name: 'Add a price line to Candlestick' }).click();
  expect(await lines()).toEqual([{ id: 'line1', price: last.close }]);
  const editor = page.getByRole('group', { name: /^Edit price line at/ });
  await editor.getByLabel('Price', { exact: true }).fill('60000');
  await editor.getByLabel('Title', { exact: true }).fill('Target');
  await editor.getByLabel('Style', { exact: true }).selectOption({ label: 'Solid' });
  await expect(code(page)).toContainText('candlestickSeries.createPriceLine({');
  await expect(code(page)).toContainText('price: 60000,');
  await expect(code(page)).toContainText("title: 'Target',");
  await expect(code(page)).toContainText('lineStyle: LineStyle.Solid,');

  await waitForChart(page);
  const snapshot = await appSnapshot(page);
  expect(snapshot?.panes[0]?.series[0]?.priceLines).toEqual([
    expect.objectContaining({ price: 60000, title: 'Target', lineStyle: 0 }),
  ]);

  await page.getByRole('button', { name: 'Remove price line at 60,000' }).click();
  expect(await lines()).toEqual([]);
  expect(await appCode(page)).not.toContain('createPriceLine');
});

test('adds a text watermark to a pane and edits its lines', async ({ page }) => {
  await openApp(page);
  await openSection(page, /^Watermark/);
  const watermark = async () => (await appConfig(page))?.panes[0]?.watermark;
  const color = 'rgba(120, 123, 134, 0.3)';

  await page.getByRole('button', { name: 'Add a watermark to pane 1' }).click();
  expect(await watermark()).toEqual({ lines: [{ text: 'BTCUSDT', color }] });
  await expect(code(page)).toContainText('createTextWatermark(candlestickSeries.getPane(), {');

  const line = page.getByRole('group', { name: 'Line 1' });
  await line.getByLabel('Text', { exact: true }).fill('customchart');
  await line.getByLabel('Font size', { exact: true }).fill('64');
  await option(page, 'panes.main.watermark.horzAlign').getByRole('combobox').selectOption('left');
  await page.getByRole('button', { name: 'Add line' }).click();
  expect(await watermark()).toEqual({
    horzAlign: 'left',
    lines: [
      { text: 'customchart', color, fontSize: 64 },
      { text: 'Text', color },
    ],
  });
  await waitForChart(page);
  expect((await appSnapshot(page))?.panes[0]?.watermark).toEqual({
    horzAlign: 'left',
    lines: [
      { text: 'customchart', color, fontSize: 64 },
      { text: 'Text', color },
    ],
  });

  await page.getByRole('button', { name: 'Remove line 2' }).click();
  expect((await watermark())?.lines).toHaveLength(1);
  await page.getByRole('button', { name: 'Remove the watermark of pane 1' }).click();
  expect(await watermark()).toBeUndefined();
  expect(await appCode(page)).not.toContain('createTextWatermark');
});

test('formats prices and times with presets', async ({ page }) => {
  await openApp(page);
  await openSection(page, /^Localization/);
  const localization = async () => (await appConfig(page))?.chart.localization;
  const formatted = async () => {
    await waitForChart(page);
    const snapshot = await appSnapshot(page);
    return (snapshot?.options as { localization: Record<string, unknown> }).localization;
  };

  await page.getByLabel('Price format', { exact: true }).selectOption({ label: 'Currency' });
  expect(await localization()).toEqual({
    priceFormatter: { preset: 'currency', currency: 'USD', decimals: 2 },
  });
  await expect(code(page)).toContainText('const priceFormat = new Intl.NumberFormat(undefined, {');
  expect((await formatted()).priceFormatter).toContain('$95,123.40');

  await page.getByLabel('Currency', { exact: true }).fill('eur');
  await page.getByLabel('Decimals', { exact: true }).fill('0');
  expect((await localization())?.priceFormatter).toEqual({
    preset: 'currency',
    currency: 'EUR',
    decimals: 0,
  });
  expect((await formatted()).priceFormatter).toContain('€95,123');

  await page.getByLabel('Time zone', { exact: true }).selectOption('Asia/Tokyo');
  await page.getByLabel('12-hour clock', { exact: true }).click();
  expect((await localization())?.timeFormatter).toEqual({
    timeZone: 'Asia/Tokyo',
    dateStyle: 'medium',
    timeStyle: 'short',
    hour12: true,
  });
  await expect(code(page)).toContainText("const timeZone = 'Asia/Tokyo';");
  // 1_700_000_000 is Nov 14, 2023, 22:13 UTC: the next morning in Tokyo. (ICU may put a narrow
  // no-break space before AM.)
  expect(JSON.stringify((await formatted()).timeFormatter)).toMatch(/Nov 15, 2023, 7:13\sAM/);

  await option(page, 'localization.timeFormatter')
    .getByRole('button', { name: 'Reset Time zone' })
    .click();
  await option(page, 'localization.priceFormatter')
    .getByRole('button', { name: 'Reset Price format' })
    .click();
  expect(await localization()).toBeUndefined();
  expect(await appCode(page)).not.toContain('Intl.');
});

test('search and modified-only find the new sections', async ({ page }) => {
  await openApp(page);
  const search = page.getByRole('searchbox', { name: 'Search options' });
  await search.fill('watermark');
  await expect(panel(page).getByRole('button', { name: /^Watermark/ })).toBeVisible();
  await expect(panel(page).getByRole('button', { name: /^Data/ })).toHaveCount(0);
  await search.fill('interval');
  await expect(panel(page).getByRole('button', { name: /^Data/ })).toBeVisible();
  await search.fill('');

  await openSection(page, /^Markers & price lines/);
  await page.getByRole('button', { name: 'Add a price line to Candlestick' }).click();
  await page.getByLabel(/Modified only/).check();
  await expect(panel(page).getByRole('button', { name: /^Markers & price lines/ })).toBeVisible();
  await expect(panel(page).getByRole('button', { name: /^Watermark/ })).toHaveCount(0);
  await expect(panel(page).getByRole('button', { name: /^Data/ })).toHaveCount(0);
});

test('clicking a marker or watermark line in the code opens its control', async ({ page }) => {
  await openApp(page);
  const config = readConfigFixtures().find((item) => item.name === 'annotations')?.config;
  if (!config) throw new Error('no annotations fixture');
  await loadConfig(page, config);

  await code(page).locator('.code-line', { hasText: "text: 'Sell'," }).click();
  await expect(page.locator('[data-code-tag="series.candlestick.markers.m1"]')).toBeInViewport();
  await code(page).locator('.code-line', { hasText: "horzAlign: 'left'," }).click();
  await expect(
    page.locator('[data-option-path="panes.pane.watermark.horzAlign"]'),
  ).toBeInViewport();
});
