import type { ImportResult } from '../config/schema.ts';
import type { StudioStore } from '../state/studioStore.ts';
import type { UiStore } from '../state/uiStore.ts';

/**
 * Opens a config that came from outside (a link, a file, a saved chart) in place of the current
 * chart, and says so, with what was left out and an undo.
 */
export function openImported(
  stores: { studio: StudioStore; ui: UiStore },
  result: Extract<ImportResult, { ok: true }>,
  what: string,
): void {
  const { studio, ui } = stores;
  studio.getState().loadConfig(result.config);
  const opened = studio.getState().config;
  const partial = result.warnings.length > 0;
  ui.getState().notify({
    tone: partial ? 'warning' : 'success',
    title: partial ? `Opened ${what}, without a few parts` : `Opened ${what}`,
    details: result.warnings,
    action: {
      label: 'Undo',
      run: () => {
        // Only while nothing else changed since, so the undo can't take back a later edit.
        if (studio.getState().config === opened) studio.temporal.getState().undo();
      },
    },
    ...(partial ? {} : { timeout: 8000 }),
  });
}

/** Says that a config couldn't be opened, and why. */
export function reportUnreadable(ui: UiStore, title: string, error: string): void {
  ui.getState().notify({ tone: 'error', title, details: [error] });
}
