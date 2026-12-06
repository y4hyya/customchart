import type { Page } from '@playwright/test';

import type {} from '../../src/app/testHook.ts';
import type { CodegenTarget } from '../../src/codegen/index.ts';
import type { RuntimeDefaults } from '../../src/config/defaults.ts';
import type { StudioConfig } from '../../src/config/types.ts';
import type { ChartSnapshot } from '../../src/preview/chartSnapshot.ts';
import { collectProblems, isolateNetwork, type NetworkLog } from './network.ts';
import { APP_ORIGIN } from './origins.ts';

export interface OpenedApp {
  problems: string[];
  network: NetworkLog;
}

/**
 * Opens the app with the test hook enabled and waits until the chart shows its data. `path` can
 * carry a share link (`/#c=…`).
 */
export async function openApp(
  page: Page,
  { binanceDown = false, path = '/' } = {},
): Promise<OpenedApp> {
  const problems = collectProblems(page);
  const network = await isolateNetwork(page, { allow: [APP_ORIGIN], binanceDown });
  await page.addInitScript(() => {
    window.__CUSTOMCHART_E2E__ = true;
  });
  await page.goto(path);
  await waitForChart(page);
  return { problems, network };
}

/** Waits until the preview shows the current config with all of its data. */
export async function waitForChart(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__customchart?.isReady() === true, undefined, {
    timeout: 15_000,
  });
}

export async function loadConfig(page: Page, config: StudioConfig): Promise<void> {
  await page.evaluate((value) => {
    window.__customchart?.loadConfig(value);
  }, config);
  await waitForChart(page);
}

export function appSnapshot(page: Page): Promise<ChartSnapshot | null | undefined> {
  return page.evaluate(() => window.__customchart?.snapshot());
}

export function appConfig(page: Page): Promise<StudioConfig | undefined> {
  return page.evaluate(() => window.__customchart?.getConfig());
}

export function appCode(page: Page, target: CodegenTarget = 'html'): Promise<string> {
  return page.evaluate((name) => window.__customchart?.getCode(name) ?? '', target);
}

export function appDefaults(page: Page): Promise<RuntimeDefaults | undefined> {
  return page.evaluate(() => window.__customchart?.getDefaults());
}
