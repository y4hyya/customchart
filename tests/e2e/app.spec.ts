import { expect, test, type Page } from '@playwright/test';

import { appCode, appConfig, appSnapshot, openApp, waitForChart } from '../support/app.ts';

const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

function option(page: Page, path: string) {
  return page.locator(`[data-option-path="${path}"]`);
}

/** Search narrows the list to the option and opens its section. */
async function reveal(page: Page, path: string) {
  await page.getByRole('searchbox', { name: 'Search options' }).fill(path);
  await expect(option(page, path)).toBeVisible();
  return option(page, path);
}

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
  const background = option(page, 'layout.background');
  const field = background.getByRole('textbox');

  await field.fill('#131722');
  await expect(page.locator('.code-lines')).toContainText("color: '#131722',");
  await waitForChart(page);
  const snapshot = (await appSnapshot(page)) as { options: { layout: { background: unknown } } };
  expect(snapshot.options.layout.background).toEqual({ color: '#131722', type: 'solid' });
  expect((await appConfig(page))?.chart.layout).toEqual({ background: { color: '#131722' } });

  await background.getByRole('button', { name: 'Reset Background' }).click();
  await expect(field).toHaveValue('#FFFFFF');
  expect(await appCode(page)).not.toContain('#131722');
  expect((await appConfig(page))?.chart.layout).toBeUndefined();
});

test('a gradient background is exported with the enum name', async ({ page }) => {
  await openApp(page);
  const background = option(page, 'layout.background');
  await background.getByRole('radio', { name: 'gradient' }).click();
  const [top, bottom] = await background.getByRole('textbox').all();
  await top?.fill('#0f172a');
  await bottom?.fill('#1e293b');
  await expect(page.locator('.code-lines')).toContainText('type: ColorType.VerticalGradient,');
  await expect(page.locator('.code-lines')).toContainText("bottomColor: '#1e293b',");
  expect((await appConfig(page))?.chart.layout?.background).toEqual({
    type: 'gradient',
    topColor: '#0f172a',
    bottomColor: '#1e293b',
  });
});

test('invalid colors are flagged and never reach the chart', async ({ page }) => {
  await openApp(page);
  const field = option(page, 'layout.textColor').getByRole('textbox');
  await field.fill('not-a-color');
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  expect((await appConfig(page))?.chart.layout).toBeUndefined();
  await field.blur();
  await expect(field).toHaveValue('#191919');
});

test('an enum option is exported by name', async ({ page }) => {
  await openApp(page);
  const row = await reveal(page, 'crosshair.mode');
  await row.getByRole('combobox').selectOption('Hidden');
  await expect(page.locator('.code-lines')).toContainText('mode: CrosshairMode.Hidden,');
  expect(await appCode(page)).toContain(
    'const { createChart, CandlestickSeries, CrosshairMode } =',
  );
});

test('search finds options by name, path and description', async ({ page }) => {
  await openApp(page);
  await page.getByRole('searchbox', { name: 'Search options' }).fill('border');
  await expect(option(page, 'timeScale.borderColor')).toBeVisible();
  await expect(option(page, 'rightPriceScale.borderVisible')).toBeVisible();
  await expect(option(page, 'layout.textColor')).toHaveCount(0);

  await page.getByRole('searchbox', { name: 'Search options' }).fill('nothing matches this');
  await expect(page.getByText('No options match your search.')).toBeVisible();
});

test('modified-only, section reset and reset all', async ({ page }) => {
  await openApp(page);
  await option(page, 'layout.textColor').getByRole('textbox').fill('#333333');
  const toggle = await reveal(page, 'timeScale.visible');
  await toggle.getByRole('switch').click();
  await page.getByRole('searchbox', { name: 'Search options' }).fill('');

  // The starting config already shows times on the axis, so that's modified too.
  await page.getByLabel(/Modified only/).check();
  await expect(page.locator('[data-option-path]')).toHaveCount(3);
  await expect(option(page, 'timeScale.timeVisible')).toBeVisible();
  await page.getByLabel(/Modified only/).uncheck();

  await page.getByRole('button', { name: 'Reset Layout' }).click();
  expect((await appConfig(page))?.chart).toEqual({
    timeScale: { timeVisible: true, visible: false },
  });

  await page.getByRole('button', { name: 'Reset all' }).click();
  expect((await appConfig(page))?.chart).toEqual({});
  await expect(page.getByRole('button', { name: 'Reset all' })).toBeDisabled();
});

test('undo and redo with the keyboard and the toolbar', async ({ page }) => {
  await openApp(page);
  const textColor = () => appConfig(page).then((config) => config?.chart.layout?.textColor);
  await option(page, 'layout.textColor').getByRole('textbox').fill('#333333');
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  expect(await textColor()).toBe('#333333');

  await page.keyboard.press(`${MOD}+z`);
  await expect.poll(textColor).toBeUndefined();
  await page.keyboard.press(`${MOD}+Shift+z`);
  await expect.poll(textColor).toBe('#333333');

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(textColor).toBeUndefined();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect.poll(textColor).toBe('#333333');
});

test('turning off the attribution logo shows the license notice', async ({ page }) => {
  await openApp(page);
  const row = option(page, 'layout.attributionLogo');
  await row.getByRole('switch').click();
  await expect(row.getByRole('note')).toContainText('credit TradingView');
  await expect(page.locator('.code-lines')).toContainText('attributionLogo: false,');
});

test('falls back to the bundled snapshot when Binance is unreachable', async ({ page }) => {
  const app = await openApp(page, { binanceDown: true });
  await expect(page.getByTestId('data-status')).toContainText('bundled snapshot');
  expect(app.network.binance).toHaveLength(2);
  expect(app.problems.filter((problem) => !problem.includes('ERR_INTERNET_DISCONNECTED'))).toEqual(
    [],
  );
});

test('the side panels hide to leave only the chart, and stay hidden after a reload', async ({
  page,
}) => {
  const app = await openApp(page);
  const options = page.getByRole('complementary', { name: 'Chart options' });
  const code = page.getByRole('region', { name: 'Code' });
  // The library's own element, which it sizes to the preview stage.
  const chartWidth = async () =>
    (await page.locator('section[aria-label="Preview"] .tv-lightweight-charts').boundingBox())
      ?.width ?? 0;
  const before = await chartWidth();

  await page.getByRole('button', { name: 'Hide options', exact: true }).click();
  await page.getByRole('button', { name: 'Hide code', exact: true }).click();
  await expect(options).toBeHidden();
  await expect(code).toBeHidden();
  const show = page.getByRole('button', { name: 'Show options', exact: true });
  await expect(show).toHaveAttribute('aria-expanded', 'false');
  const viewport = page.viewportSize()?.width ?? 0;
  await expect.poll(chartWidth).toBeGreaterThan(viewport - 100);
  expect(before).toBeLessThan(viewport / 2);

  await page.reload();
  await waitForChart(page);
  await expect(options).toBeHidden();
  await expect(code).toBeHidden();

  await show.click();
  await page.getByRole('button', { name: 'Show code', exact: true }).click();
  await expect(options).toBeVisible();
  await expect(code).toBeVisible();
  await expect.poll(chartWidth).toBeCloseTo(before, 0);

  // A code line clicked while the options are hidden brings them back, at its control.
  await page.getByRole('button', { name: 'Hide options', exact: true }).click();
  await page.locator('pre.code-lines .code-line', { hasText: 'timeVisible: true,' }).click();
  await expect(options).toBeVisible();
  await expect(page.locator('[data-code-tag="chart.timeScale.timeVisible"]')).toBeInViewport();
  expect(app.problems).toEqual([]);
});
