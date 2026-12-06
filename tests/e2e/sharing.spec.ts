import { readFile } from 'node:fs/promises';

import { expect, test, type Page } from '@playwright/test';

import { createInitialConfig } from '../../src/config/initialConfig.ts';
import { getPath } from '../../src/config/paths.ts';
import { readShareHash, shareHash } from '../../src/config/shareLink.ts';
import type { StudioConfig } from '../../src/config/types.ts';
import { appConfig, appSnapshot, loadConfig, openApp, waitForChart } from '../support/app.ts';
import { readConfigFixtures } from '../support/fixtures.ts';

const fixture = (name: string): StudioConfig => {
  const found = readConfigFixtures().find((item) => item.name === name);
  if (!found) throw new Error(`No fixture ${name}`);
  return found.config;
};

const panel = (page: Page) => page.getByRole('complementary', { name: 'Chart options' });
const notice = (page: Page, title: string | RegExp) =>
  page.getByTestId('notice').filter({ hasText: title });
const savedList = (page: Page) => page.getByRole('list', { name: 'Saved charts' });

async function openSection(page: Page, title: RegExp): Promise<void> {
  const trigger = panel(page).getByRole('button', { name: title });
  if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click();
}

/** The link the Share popover offers. */
async function shareLink(page: Page, { pinned = true } = {}): Promise<URL> {
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const popover = page.getByRole('dialog', { name: 'Share this chart' });
  const pin = popover.getByRole('switch', { name: 'Same candles' });
  if ((await pin.getAttribute('aria-checked')) !== String(pinned)) await pin.click();
  const url = new URL(await popover.getByLabel('Link to this chart', { exact: true }).inputValue());
  await page.keyboard.press('Escape');
  return url;
}

function linkConfig(url: URL): StudioConfig {
  const link = readShareHash(url.hash);
  if (link.kind !== 'config') throw new Error(`Not a share link: ${url.hash}`);
  return link.value as StudioConfig;
}

/** The candles the first series shows. */
async function firstSeriesData(page: Page): Promise<unknown> {
  await waitForChart(page);
  return (await appSnapshot(page))?.panes[0]?.series[0]?.data;
}

test('a share link opens the same chart on the same candles in another browser', async ({
  page,
  browser,
}) => {
  const app = await openApp(page);
  await loadConfig(page, fixture('volume'));
  const config = await appConfig(page);
  if (!config) throw new Error('No config');

  const latest = linkConfig(await shareLink(page, { pinned: false }));
  expect(latest).toEqual(config);

  const url = await shareLink(page);
  expect(url.href.length).toBeLessThan(8000);
  const shared = linkConfig(url);
  const endTime =
    shared.dataSources.btcusdt?.kind === 'binance' && shared.dataSources.btcusdt.endTime;
  expect(endTime).toEqual(expect.any(Number));
  expect({ ...shared, dataSources: config.dataSources }).toEqual(config);

  const context = await browser.newContext();
  const other = await context.newPage();
  const otherApp = await openApp(other, { path: `/${url.hash}` });
  await expect(notice(other, 'Opened the shared chart')).toBeVisible();
  expect(await appConfig(other)).toEqual(shared);
  expect(new URL(other.url()).hash).toBe('');
  expect(await firstSeriesData(other)).toEqual(await firstSeriesData(page));
  expect(otherApp.network.blocked).toEqual([]);
  expect(otherApp.problems).toEqual([]);
  await context.close();
  expect(app.problems).toEqual([]);
});

test('a link pasted into an open tab opens its chart, with an undo', async ({ page }) => {
  await openApp(page);
  const shared = fixture('annotations');
  await page.evaluate((hash) => {
    window.location.hash = hash;
  }, shareHash(shared));
  const opened = notice(page, 'Opened the shared chart');
  await expect(opened).toBeVisible();
  await waitForChart(page);
  expect((await appConfig(page))?.series).toEqual(shared.series);
  expect(new URL(page.url()).hash).toBe('');

  await opened.getByRole('button', { name: 'Undo' }).click();
  expect((await appConfig(page))?.series.map((series) => series.id)).toEqual(['candles']);
});

test('damaged links and unusable parts are reported, not opened blindly', async ({ page }) => {
  await openApp(page, { path: '/#c=damaged' });
  await expect(notice(page, "The shared link couldn't be opened")).toContainText(
    'The link is incomplete or damaged.',
  );
  expect(new URL(page.url()).hash).toBe('');

  const partial = createInitialConfig();
  partial.chart = { ...partial.chart, layout: { textColor: 'blurple', fontSize: 15 } };
  await page.goto('about:blank');
  await openApp(page, { path: `/${shareHash(partial)}` });
  await expect(notice(page, 'Opened the shared chart, without a few parts')).toContainText(
    'Chart option layout.textColor was left out: "blurple" isn\'t valid.',
  );
  expect((await appConfig(page))?.chart.layout).toEqual({ fontSize: 15 });
});

test('the chart and the code tab survive a reload', async ({ page }) => {
  await openApp(page);
  await loadConfig(page, fixture('kitchen-sink'));
  await page.getByRole('tab', { name: 'TS' }).click();
  const config = await appConfig(page);
  await page.reload();
  await waitForChart(page);
  expect(await appConfig(page)).toEqual(config);
  await expect(page.getByRole('tab', { name: 'TS' })).toHaveAttribute('aria-selected', 'true');
});

test('opening a link keeps the chart from before among the saved charts', async ({ page }) => {
  await openApp(page);
  await loadConfig(page, fixture('kitchen-sink'));
  const before = await appConfig(page);
  await page.goto('about:blank');
  await openApp(page, { path: `/${shareHash(fixture('annotations'))}` });
  await expect(notice(page, 'Opened the shared chart')).toContainText(
    'Your previous chart is in Presets, under Saved charts.',
  );

  await openSection(page, /^Presets/);
  await savedList(page).getByRole('button', { name: 'Open “Before opening a link”' }).click();
  await waitForChart(page);
  expect(await appConfig(page)).toEqual(before);
});

test('a look restyles the chart and leaves the series alone, and undo takes it back', async ({
  page,
}) => {
  await openApp(page);
  await loadConfig(page, fixture('annotations'));
  const before = await appConfig(page);
  await openSection(page, /^Presets/);
  const dark = panel(page).getByRole('button', { name: 'Classic Dark', exact: true });
  await expect(dark).toHaveAttribute('aria-pressed', 'false');

  await dark.click();
  await expect(dark).toHaveAttribute('aria-pressed', 'true');
  await waitForChart(page);
  const styled = await appConfig(page);
  expect(styled?.chart.layout?.background).toEqual({ color: '#131722' });
  expect(
    styled?.series.map(({ id, markers, priceLines }) => ({ id, markers, priceLines })),
  ).toEqual(before?.series.map(({ id, markers, priceLines }) => ({ id, markers, priceLines })));
  expect(getPath((await appSnapshot(page))?.options, 'layout.background')).toEqual({
    type: 'solid',
    color: '#131722',
  });

  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(dark).toHaveAttribute('aria-pressed', 'false');
  expect(await appConfig(page)).toEqual(before);
});

test('saved charts are kept, opened and deleted with an undo', async ({ page }) => {
  await openApp(page);
  await loadConfig(page, fixture('annotations'));
  const saved = await appConfig(page);
  await openSection(page, /^Presets/);
  await expect(panel(page)).toContainText('Saved charts stay in this browser');

  await panel(page).getByRole('button', { name: 'Save chart' }).click();
  await page.getByLabel('Name of the saved chart', { exact: true }).fill('Trades');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(notice(page, 'Saved “Trades”')).toBeVisible();
  await expect(savedList(page).getByRole('listitem')).toHaveCount(1);

  await loadConfig(page, fixture('volume'));
  await savedList(page).getByRole('button', { name: 'Open “Trades”' }).click();
  await waitForChart(page);
  expect(await appConfig(page)).toEqual(saved);

  await page.reload();
  await waitForChart(page);
  await openSection(page, /^Presets/);
  await expect(savedList(page).getByRole('listitem')).toHaveCount(1);

  await savedList(page).getByRole('button', { name: 'Delete “Trades”' }).click();
  await expect(savedList(page).getByRole('listitem')).toHaveCount(0);
  await notice(page, 'Deleted “Trades”').getByRole('button', { name: 'Undo' }).click();
  await expect(savedList(page).getByRole('listitem')).toHaveText([/Trades/]);
});

test('a config file saves the chart and opens it again', async ({ page }) => {
  await openApp(page);
  await loadConfig(page, fixture('kitchen-sink'));
  await openSection(page, /^Presets/);

  const download = page.waitForEvent('download');
  await panel(page).getByRole('button', { name: 'Save file' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('customchart.json');
  const config = JSON.parse(await readFile(await file.path(), 'utf8')) as StudioConfig;
  expect(config).toEqual(await appConfig(page));

  const input = page.locator('input[type="file"][aria-label="Config file to open"]');
  await loadConfig(page, createInitialConfig());
  await input.setInputFiles({
    name: 'mine.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...config, theme: 'dark' })),
  });
  await expect(notice(page, 'Opened “mine.json”, without a few parts')).toContainText(
    '"theme" isn\'t part of a customchart config, so it was left out.',
  );
  await waitForChart(page);
  expect(await appConfig(page)).toEqual(config);

  await input.setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('BTC to the moon'),
  });
  await expect(notice(page, "“notes.txt” couldn't be opened")).toContainText(
    "It isn't a JSON file.",
  );
  expect(await appConfig(page)).toEqual(config);
});

test('the preview downloads as a PNG', async ({ page }) => {
  await openApp(page);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PNG' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('btcusdt-chart.png');
  const bytes = await readFile(await file.path());
  expect([...bytes.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  expect(bytes.length).toBeGreaterThan(5000);
});
