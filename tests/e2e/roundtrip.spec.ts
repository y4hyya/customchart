import { expect, test } from '@playwright/test';

import { appCode, appSnapshot, loadConfig, openApp } from '../support/app.ts';
import { exportSnapshot, openExport } from '../support/exportPage.ts';
import { readConfigFixtures } from '../support/fixtures.ts';

/**
 * The promise of the whole tool: the exported code builds exactly the chart the preview shows.
 * For each fixture: load it in the app, take the preview's snapshot, run the exported HTML in a
 * fresh page and compare its chart (options, price scales, series options and data).
 */
for (const { name, config } of readConfigFixtures()) {
  test(`exported HTML reproduces the preview: ${name}`, async ({ page, context }) => {
    const app = await openApp(page);
    await loadConfig(page, config);
    const expected = await appSnapshot(page);
    const html = await appCode(page);
    expect(expected).toBeTruthy();

    const exported = await context.newPage();
    const run = await openExport(exported, html);
    expect(await exportSnapshot(exported)).toEqual(expected);

    expect(run.problems).toEqual([]);
    expect(run.network.blocked).toEqual([]);
    expect(app.problems).toEqual([]);
    expect(app.network.blocked).toEqual([]);
  });
}
