import type { CodegenTarget } from '../codegen/index.ts';
import type { StudioConfig } from '../config/types.ts';
import type { ChartSnapshot } from '../preview/chartSnapshot.ts';

/**
 * What the e2e tests can call on `window.__customchart`. The app only installs it when the page
 * sets `window.__CUSTOMCHART_E2E__ = true` before loading. Generated code never contains hooks.
 */
export interface TestHook {
  loadConfig(config: StudioConfig): void;
  getConfig(): StudioConfig;
  /** The text the code panel shows for that target. */
  getCode(target: CodegenTarget): string;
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
