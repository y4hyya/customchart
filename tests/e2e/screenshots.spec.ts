import { test } from '@playwright/test';

import { loadConfig, openApp } from '../support/app.ts';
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
    }
  });
}
