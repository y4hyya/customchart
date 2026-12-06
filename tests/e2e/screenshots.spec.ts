import { test, type Page } from '@playwright/test';

import { loadConfig, openApp, waitForChart } from '../support/app.ts';
import { readConfigFixtures } from '../support/fixtures.ts';

/**
 * Not an assertion test: saves screenshots of the main app states to artifacts/screenshots
 * so they can be reviewed by eye after each milestone.
 */
const fixture = (name: string) => readConfigFixtures().find((item) => item.name === name)?.config;

for (const colorScheme of ['light', 'dark'] as const) {
  test(`capture app screenshots (${colorScheme} app theme)`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 1440, height: 900 });
    await openApp(page);
    await page.screenshot({ path: `artifacts/screenshots/app-${colorScheme}.png` });

    // Code panel: a TypeScript tab while a control is hovered, then the settings menu.
    await page.getByRole('tab', { name: 'TS' }).click();
    await page.getByRole('button', { name: /^Time scale/ }).click();
    await page.locator('[data-code-tag="chart.timeScale.timeVisible"]').hover();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `artifacts/screenshots/app-${colorScheme}-code-ts.png` });
    await page.getByRole('button', { name: 'Code settings' }).click();
    await page.getByRole('radio', { name: 'Embed the loaded candles' }).check();
    await page.waitForTimeout(150);
    await page.screenshot({ path: `artifacts/screenshots/app-${colorScheme}-code-settings.png` });
    await page.getByRole('radio', { name: 'Fetch from Binance' }).check();
    await page.keyboard.press('Escape');
    await page.getByRole('tab', { name: 'React' }).click();
    await page.getByRole('button', { name: 'Download', exact: true }).click();
    await page.waitForTimeout(150);
    await page.screenshot({ path: `artifacts/screenshots/app-${colorScheme}-code-react.png` });
    await page.keyboard.press('Escape');
    await page.getByRole('tab', { name: 'HTML' }).click();
    await page.getByRole('button', { name: /^Time scale/ }).click();

    const kitchenSink = fixture('kitchen-sink');
    if (kitchenSink) {
      await loadConfig(page, kitchenSink);
      await page.getByRole('button', { name: /^Price scales/ }).click();
      await page.screenshot({ path: `artifacts/screenshots/app-${colorScheme}-kitchen-sink.png` });
      await page.getByRole('searchbox', { name: 'Search options' }).fill('border');
      await page.screenshot({ path: `artifacts/screenshots/app-${colorScheme}-search.png` });
      await page.getByRole('searchbox', { name: 'Search options' }).fill('');
      await page
        .locator('[data-option-path="layout.textColor"]')
        .getByRole('button')
        .first()
        .click();
      await page.waitForTimeout(150);
      await page.screenshot({ path: `artifacts/screenshots/app-${colorScheme}-picker.png` });
      await page.keyboard.press('Escape');
    }

    const volume = fixture('volume');
    if (volume) {
      await loadConfig(page, volume);
      await page.getByRole('button', { name: /^Layout/ }).click();
      await page
        .getByRole('group', { name: 'Volume', exact: true })
        .getByRole('button')
        .first()
        .click();
      await page.screenshot({ path: `artifacts/screenshots/app-${colorScheme}-volume.png` });
    }

    const seriesTypes = fixture('series-types');
    if (seriesTypes) {
      await loadConfig(page, seriesTypes);
      await page
        .getByRole('group', { name: 'BTC', exact: true })
        .getByRole('button')
        .first()
        .click();
      await page.screenshot({ path: `artifacts/screenshots/app-${colorScheme}-series-types.png` });
      await page.getByRole('button', { name: 'Add series' }).click();
      await page.waitForTimeout(150);
      await page.screenshot({ path: `artifacts/screenshots/app-${colorScheme}-add-series.png` });
      await page.keyboard.press('Escape');
    }

    // M5: the data window, markers and price lines, watermarks and the formatter presets.
    const annotations = fixture('annotations');
    if (annotations) {
      await loadConfig(page, annotations);
      await openOnly(page, /^Data/);
      await page.getByRole('tab', { name: 'TS' }).click();
      await page.screenshot({ path: `artifacts/screenshots/app-${colorScheme}-data.png` });
      await openOnly(page, /^Markers & price lines/);
      await page
        .getByRole('button', { name: /^Edit marker at/ })
        .nth(2)
        .click();
      await page.screenshot({ path: `artifacts/screenshots/app-${colorScheme}-markers.png` });
      await page.getByRole('button', { name: /^Edit price line at 60,000/ }).click();
      await page
        .getByRole('group', { name: /^Edit price line at 60,000/ })
        .scrollIntoViewIfNeeded();
      await page.screenshot({ path: `artifacts/screenshots/app-${colorScheme}-price-lines.png` });
      await openOnly(page, /^Watermark/);
      await page.screenshot({ path: `artifacts/screenshots/app-${colorScheme}-watermark.png` });
      await openOnly(page, /^Localization/);
      await page.locator('[data-code-tag="chart.localization.timeFormatter"]').first().hover();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `artifacts/screenshots/app-${colorScheme}-formatters.png` });
    }

    // M6: looks, saved charts, the share popover and a notice.
    if (annotations) {
      await loadConfig(page, annotations);
      await openOnly(page, /^Presets/);
      await page.screenshot({ path: `artifacts/screenshots/app-${colorScheme}-presets.png` });
      const looks = colorScheme === 'light' ? LOOK_NAMES : ['Terminal'];
      for (const name of looks) {
        await page.getByRole('button', { name, exact: true }).click();
        await waitForChart(page);
        const file = name.toLowerCase().replaceAll(' ', '-');
        await page.screenshot({
          path: `artifacts/screenshots/app-${colorScheme}-look-${file}.png`,
        });
      }
      await page.getByRole('button', { name: 'Save chart' }).click();
      await page.screenshot({ path: `artifacts/screenshots/app-${colorScheme}-save-chart.png` });
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await page.getByRole('button', { name: 'Share', exact: true }).click();
      await page.waitForTimeout(150);
      await page.screenshot({ path: `artifacts/screenshots/app-${colorScheme}-share.png` });
      await page.keyboard.press('Escape');
    }

    // Both side panels hidden: only the chart.
    await page.getByRole('button', { name: 'Hide options', exact: true }).click();
    await page.getByRole('button', { name: 'Hide code', exact: true }).click();
    await waitForChart(page);
    await page.screenshot({ path: `artifacts/screenshots/app-${colorScheme}-chart-only.png` });
    await page.getByRole('button', { name: 'Show code', exact: true }).click();
    await page.screenshot({ path: `artifacts/screenshots/app-${colorScheme}-options-hidden.png` });
  });
}

const LOOK_NAMES = [
  'Classic Dark',
  'Minimal',
  'Terminal',
  'Pastel',
  'High contrast',
  'Classic Light',
];

/** Collapses every open section of the controls panel, then opens one. */
async function openOnly(page: Page, title: RegExp): Promise<void> {
  const panel = page.getByRole('complementary', { name: 'Chart options' });
  const open = panel.locator('button[aria-expanded="true"][data-state="open"]');
  while ((await open.count()) > 0) await open.first().click();
  await panel.getByRole('button', { name: title }).click();
}
