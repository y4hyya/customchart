import { expect, test } from '@playwright/test';

import { appCode, appConfig, appSnapshot, openApp, waitForChart } from '../support/app.ts';

test('loads the chart with Binance data and no console problems', async ({ page }) => {
  const app = await openApp(page);
  await expect(page.getByRole('heading', { name: 'customchart' })).toBeVisible();
  await expect(page.getByTestId('data-status')).toContainText('Live from Binance');
  expect(app.network.binance[0]).toContain('https://data-api.binance.vision/api/v3/klines?');
  expect(app.network.blocked).toEqual([]);
  expect(app.problems).toEqual([]);
});

test('a color edit updates the preview and the code, and reset undoes it', async ({ page }) => {
  await openApp(page);
  const field = page.getByLabel('Background', { exact: true });

  await field.fill('#131722');
  await expect(page.locator('.code-lines')).toContainText("color: '#131722',");
  await waitForChart(page);
  const snapshot = (await appSnapshot(page)) as { options: { layout: { background: unknown } } };
  expect(snapshot.options.layout.background).toEqual({ color: '#131722', type: 'solid' });
  expect((await appConfig(page))?.chart.layout).toEqual({ background: { color: '#131722' } });

  await page.getByRole('button', { name: 'Reset Background' }).click();
  await expect(field).toHaveValue('#FFFFFF');
  expect(await appCode(page)).not.toContain('#131722');
  expect((await appConfig(page))?.chart.layout).toBeUndefined();
});

test('invalid colors are flagged and never reach the chart', async ({ page }) => {
  await openApp(page);
  const field = page.getByLabel('Text color', { exact: true });
  await field.fill('not-a-color');
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  expect((await appConfig(page))?.chart.layout).toBeUndefined();
  await field.blur();
  await expect(field).toHaveValue('#191919');
});

test('an enum option is exported by name', async ({ page }) => {
  await openApp(page);
  await page.getByLabel('Mode', { exact: true }).selectOption('Hidden');
  await expect(page.locator('.code-lines')).toContainText('mode: CrosshairMode.Hidden,');
  const code = await appCode(page);
  expect(code).toContain('const { createChart, CandlestickSeries, CrosshairMode } =');
});

test('falls back to the bundled snapshot when Binance is unreachable', async ({ page }) => {
  const app = await openApp(page, { binanceDown: true });
  await expect(page.getByTestId('data-status')).toContainText('bundled snapshot');
  expect(app.network.binance).toHaveLength(2);
  expect(app.problems.filter((problem) => !problem.includes('ERR_INTERNET_DISCONNECTED'))).toEqual(
    [],
  );
});
