import { test } from '@playwright/test';

/**
 * Not an assertion test: saves screenshots of the main app states to artifacts/screenshots
 * so they can be reviewed by eye after each milestone.
 */
test('capture app screenshots', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.screenshot({ path: 'artifacts/screenshots/app-desktop.png' });
});
