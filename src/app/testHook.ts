import type { CodegenTarget } from '../codegen/index.ts';
import type { CodegenSettings } from '../codegen/settings.ts';
import type { RuntimeDefaults } from '../config/defaults.ts';
import type { StudioConfig } from '../config/types.ts';
import type { ChartSnapshot } from '../preview/chartSnapshot.ts';

/**
 * What the e2e tests can call on `window.__customchart`. The app only installs it when the page
 * sets `window.__CUSTOMCHART_E2E__ = true` before loading. Generated code never contains hooks.
 */
export interface TestHook {
  loadConfig(config: StudioConfig): void;
  getConfig(): StudioConfig;
  /** The text the code panel shows for that target, with its current settings and candles. */
  getCode(target: CodegenTarget): string;
  setCodegenSettings(patch: Partial<CodegenSettings>): void;
  /** The library defaults the app read at startup (to normalize configs made in the tests). */
  getDefaults(): RuntimeDefaults;
  /** True when the preview shows the current config and every series has its data. */
  isReady(): boolean;
  snapshot(): ChartSnapshot | null;
}

declare global {
  interface Window {
    __CUSTOMCHART_E2E__?: boolean;
    __customchart?: TestHook;
  }
}
