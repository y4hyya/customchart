import { readFileSync } from 'node:fs';

import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';

import { CODEGEN_TARGETS, TARGET_INFO } from '../../src/codegen/index.ts';
import { appCode, loadConfig, openApp } from '../support/app.ts';
import { readConfigFixtures } from '../support/fixtures.ts';

const fixture = (name: string) => {
  const found = readConfigFixtures().find((item) => item.name === name);
  if (!found) throw new Error(`no fixture named ${name}`);
  return found.config;
};

function codeView(page: Page) {
  return page.locator('pre.code-lines');
}

function codeLine(page: Page, text: string) {
  return codeView(page).locator('.code-line', { hasText: text });
}

/**
 * Answers the services the panel opens in new tabs (CodePen, StackBlitz) with an empty page and
 * records what was posted to them. Nothing reaches the real sites.
 */
async function captureForms(context: BrowserContext) {
  const posts: { url: string; body: string }[] = [];
  await context.route(/^https:\/\/(codepen\.io|stackblitz\.com)\//, async (route) => {
    const request = route.request();
    if (request.method() === 'POST')
      posts.push({ url: request.url(), body: request.postData() ?? '' });
    await route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>stub</title>' });
  });
  return posts;
}

test('each tab shows its target, as the test hook generates it', async ({ page }) => {
  const app = await openApp(page);
  for (const target of CODEGEN_TARGETS) {
    await page.getByRole('tab', { name: TARGET_INFO[target].label, exact: true }).click();
    await expect(page.getByRole('tab', { selected: true })).toHaveText(TARGET_INFO[target].label);
    const code = await appCode(page, target);
    await expect(page.getByRole('tabpanel', { name: TARGET_INFO[target].label })).toBeVisible();
    // Line numbers are CSS counters, so the text is exactly the code without line breaks.
    await expect(codeView(page)).toHaveText(code.replaceAll('\n', ''));
  }
  // The highlighter loaded and tokenized the code.
  await expect(codeView(page).locator('.token.property').first()).toBeVisible();
  expect(app.problems).toEqual([]);
  expect(app.network.blocked).toEqual([]);
});

test('the settings menu changes every target', async ({ page }) => {
  await openApp(page);
  await page.getByRole('tab', { name: 'JS', exact: true }).click();
  await page.getByRole('button', { name: 'Code settings' }).click();
  const menu = page.getByRole('dialog', { name: 'Code settings' });

  await menu.getByRole('checkbox', { name: 'Semicolons' }).uncheck();
  await menu.getByRole('radio', { name: '"a"' }).check();
  let code = await appCode(page, 'esm');
  expect(code).toContain('} from "lightweight-charts"\n');
  expect(code).not.toMatch(/;$/m);

  await menu.getByRole('radio', { name: 'Fixed size' }).check();
  await menu.getByRole('spinbutton', { name: 'Width' }).fill('640');
  await expect(codeView(page)).toContainText('width: 640,');
  await expect(codeView(page)).toContainText('height: 400,');

  await menu.getByRole('radio', { name: 'Embed the loaded candles' }).check();
  await expect(menu).toContainText('Embeds 500 candles');
  code = await appCode(page, 'esm');
  expect(code).toContain('// Embedded BTCUSDT 1h candles.');
  expect(code).not.toContain('fetch(');

  // The settings apply to the other tabs too.
  code = await appCode(page, 'ts');
  expect(code).toContain('const klines: [number, number, number, number, number, number][] = [');
  expect(code).not.toMatch(/;$/m);
});

test('copy puts the code on the clipboard', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openApp(page);
  await page.getByRole('tab', { name: 'TS', exact: true }).click();
  await page.getByRole('button', { name: 'Copy' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toBe(await appCode(page, 'ts'));
});

test('downloads the file, or the Vite project as a zip', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Download index.html' }).click();

  await page.getByRole('tab', { name: 'React', exact: true }).click();
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  let download = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /^Chart\.tsx/ }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('Chart.tsx');
  expect(readFileSync(await file.path(), 'utf8')).toBe(await appCode(page, 'react'));

  await page.getByRole('button', { name: 'Download', exact: true }).click();
  download = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /^btcusdt-chart\.zip/ }).click();
  const zip = await download;
  expect(zip.suggestedFilename()).toBe('btcusdt-chart.zip');
  const entries = unzipSync(new Uint8Array(readFileSync(await zip.path())));
  expect(Object.keys(entries).sort()).toEqual([
    'btcusdt-chart/.gitignore',
    'btcusdt-chart/README.md',
    'btcusdt-chart/index.html',
    'btcusdt-chart/package.json',
    'btcusdt-chart/src/Chart.tsx',
    'btcusdt-chart/src/main.tsx',
    'btcusdt-chart/tsconfig.json',
    'btcusdt-chart/vite.config.ts',
  ]);
  const chart = entries['btcusdt-chart/src/Chart.tsx'];
  expect(chart && strFromU8(chart)).toBe(await appCode(page, 'react'));
});

test('opens the page in CodePen and the project in StackBlitz', async ({ page, context }) => {
  const posts = await captureForms(context);
  await openApp(page);

  await page.getByRole('button', { name: 'Open in' }).click();
  let popup = page.waitForEvent('popup');
  await page.getByRole('menuitem', { name: /^CodePen/ }).click();
  await (await popup).close();
  const pen = posts.find((post) => post.url === 'https://codepen.io/pen/define');
  const data = new URLSearchParams(pen?.body).get('data');
  const payload = JSON.parse(data ?? '{}') as { html: string; js: string; js_external: string };
  expect(payload.html).toBe('<div id="chart"></div>\n');
  expect(payload.js).toContain('} = LightweightCharts;');
  expect(payload.js_external).toContain('lightweight-charts@5.3.0');

  await page.getByRole('tab', { name: 'TS', exact: true }).click();
  await page.getByRole('button', { name: 'Open in' }).click();
  await expect(page.getByRole('menuitem', { name: /^CodePen/ })).toHaveCount(0);
  popup = page.waitForEvent('popup');
  await page.getByRole('menuitem', { name: /^StackBlitz/ }).click();
  await (await popup).close();
  const blitz = posts.find((post) => post.url.startsWith('https://stackblitz.com/run'));
  const form = new URLSearchParams(blitz?.body);
  expect(form.get('project[template]')).toBe('node');
  // Form posts send line breaks as CRLF.
  const chart = form.get('project[files][src/chart.ts]')?.replaceAll('\r\n', '\n');
  expect(chart).toBe(await appCode(page, 'ts'));
  expect(form.get('project[files][package.json]')).toContain('"lightweight-charts": "5.3.0"');
});

test('hovering a control highlights its code, and the other way round', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: /^Time scale/ }).click();
  const row = page.locator('[data-code-tag="chart.timeScale.timeVisible"]');
  await row.hover();
  await expect(codeLine(page, 'timeVisible: true,')).toHaveClass(/code-hover/);
  await expect(codeView(page).locator('.code-hover')).toHaveCount(1);

  await codeLine(page, 'timeVisible: true,').hover();
  await expect(row).toHaveAttribute('data-code-hover');
  await page.mouse.move(0, 0);
  await expect(row).not.toHaveAttribute('data-code-hover');
});

test('clicking a line opens its control', async ({ page }) => {
  await openApp(page);
  await loadConfig(page, fixture('kitchen-sink'));
  await codeLine(page, 'rightOffsetPixels: 40,').click();
  const row = page.locator('[data-code-tag="chart.timeScale.rightOffsetPixels"]');
  await expect(row).toBeInViewport();

  // A series option opens its series card.
  await loadConfig(page, fixture('volume'));
  await codeLine(page, 'lastValueVisible: false,').click();
  await expect(
    page.locator('[data-code-tag="series.volume-2.options.lastValueVisible"]'),
  ).toBeInViewport();
});

test('an edit flashes the lines it changed', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: /^Time scale/ }).click();
  await page.getByRole('spinbutton', { name: 'Bar spacing', exact: true }).fill('9');
  const line = codeLine(page, 'barSpacing: 9,');
  await expect(line).toBeVisible();
  expect(await line.evaluate((element) => element.getAnimations().length)).toBe(1);
  expect(
    await codeLine(page, 'timeVisible: true,').evaluate(
      (element) => element.getAnimations().length,
    ),
  ).toBe(0);
});
