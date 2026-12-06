import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import fc from 'fast-check';

import { projectFiles } from '../../src/codegen/project.ts';
import { DEFAULT_CODEGEN_SETTINGS } from '../../src/codegen/settings.ts';
import { createInitialConfig } from '../../src/config/initialConfig.ts';
import { LIB_VERSION } from '../../src/config/library.ts';
import type { StudioConfig } from '../../src/config/types.ts';
import { createStudioStore } from '../../src/state/studioStore.ts';
import {
  appCode,
  appDefaults,
  appSnapshot,
  loadConfig,
  openApp,
  type OpenedApp,
} from '../support/app.ts';
import { applyEdit, edit, setup } from '../support/edits.ts';
import { exportSnapshot, openExport, openModuleExport } from '../support/exportPage.ts';
import { readConfigFixtures } from '../support/fixtures.ts';

/**
 * The promise of the whole tool: the exported code builds exactly the chart the preview shows.
 * Each case loads a config in the opened app, takes the preview's snapshot, runs the export in a
 * fresh page and compares its chart (options, price scales, panes, series options and data).
 */
async function expectRoundTrip(
  page: Page,
  context: BrowserContext,
  app: OpenedApp,
  config: StudioConfig,
  format: 'html' | 'esm',
  { embedded = false } = {},
): Promise<void> {
  if (embedded) {
    await page.evaluate(() => {
      window.__customchart?.setCodegenSettings({ dataMode: 'inline' });
    });
  }
  await loadConfig(page, config);
  const expected = await appSnapshot(page);
  expect(expected).toBeTruthy();

  const exported = await context.newPage();
  const run =
    format === 'html'
      ? await openExport(exported, await appCode(page, 'html'))
      : await openModuleExport(
          exported,
          projectFiles('esm', await appCode(page, 'esm'), DEFAULT_CODEGEN_SETTINGS, LIB_VERSION),
        );
  expect(await exportSnapshot(exported)).toEqual(expected);

  expect(run.problems).toEqual([]);
  expect(run.network.blocked).toEqual([]);
  if (embedded) expect(run.network.binance).toEqual([]);
  expect(app.problems).toEqual([]);
  expect(app.network.blocked).toEqual([]);
}

for (const { name, config } of readConfigFixtures()) {
  test(`exported HTML reproduces the preview: ${name}`, async ({ page, context }) => {
    await expectRoundTrip(page, context, await openApp(page), config, 'html');
  });

  test(`exported ES module project reproduces the preview: ${name}`, async ({ page, context }) => {
    await expectRoundTrip(page, context, await openApp(page), config, 'esm');
  });
}

test('exported HTML with embedded candles reproduces the preview', async ({ page, context }) => {
  const volume = readConfigFixtures().find((item) => item.name === 'volume');
  if (!volume) throw new Error('no volume fixture');
  const app = await openApp(page);
  await expectRoundTrip(page, context, app, volume.config, 'html', { embedded: true });
});

/**
 * Random edits through the same store actions the UI uses (see tests/support/edits.ts), with the
 * defaults the app read from the library. Fixed seeds keep failures reproducible.
 */
for (const seed of [11, 23, 37, 41, 59, 73]) {
  test(`exported HTML reproduces the preview: random edits, seed ${String(seed)}`, async ({
    page,
    context,
  }) => {
    const app = await openApp(page);
    const defaults = await appDefaults(page);
    if (!defaults) throw new Error('no runtime defaults');
    const steps = fc.sample(
      fc
        .tuple(setup, fc.array(edit, { minLength: 4, maxLength: 16 }))
        .map(([first, more]) => [...first, ...more]),
      { seed, numRuns: 1 },
    )[0];
    const store = createStudioStore(defaults, createInitialConfig());
    for (const step of steps ?? []) applyEdit(store, step);
    await expectRoundTrip(page, context, app, store.getState().config, 'html');
  });
}
