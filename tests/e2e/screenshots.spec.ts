import { test } from '@playwright/test';

import { loadConfig, openApp } from '../support/app.ts';
import { readConfigFixtures } from '../support/fixtures.ts';

/**
 * Not an assertion test: saves screenshots of the main app states to artifacts/screenshots
 * so they can be reviewed by eye after each milestone.
 */
const dark = readConfigFixtures().find((fixture) => fixture.name === 'dark');

for (const colorScheme of ['light', 'dark'] as const) {
  test(`capture app screenshots (${colorScheme} app theme)`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 1440, height: 900 });
    await openApp(page);
    await page.screenshot({ path: `artifacts/screenshots/app-${colorScheme}.png` });
    if (dark) {
      await loadConfig(page, dark.config);
      await page.screenshot({ path: `artifacts/screenshots/app-${colorScheme}-dark-chart.png` });
    }
  });
}
