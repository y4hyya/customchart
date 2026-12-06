import type { RuntimeDefaults } from '../config/defaults.ts';
import { createInitialConfig } from '../config/initialConfig.ts';
import { normalizeConfig } from '../config/normalizeConfig.ts';
import { deepEqual } from '../config/paths.ts';
import { importConfig, type ImportResult } from '../config/schema.ts';
import { readShareHash } from '../config/shareLink.ts';
import type { StudioConfig } from '../config/types.ts';
import type { SavedStore } from '../state/savedStore.ts';
import { readStored, STORAGE_KEYS, type KeyValueStorage } from '../state/storage.ts';
import type { NoticeInput } from '../state/uiStore.ts';

export interface Startup {
  config: StudioConfig;
  notices: NoticeInput[];
  /** The URL held a share link, now read: take it out of the address bar. */
  clearHash: boolean;
}

/** A link was opened over a session: the session's chart was kept among the saved charts. */
export const PREVIOUS_CHART_NAME = 'Before opening a link';

/**
 * The chart the app opens with: a share link in the URL, else the last session, else the
 * first-visit chart. A link replaces the session, so a session with real work in it is kept
 * among the saved charts first.
 */
export function startup(
  defaults: RuntimeDefaults,
  hash: string,
  storage: KeyValueStorage | undefined,
  saved: SavedStore,
): Startup {
  const notices: NoticeInput[] = [];
  const stored = readStored(storage, STORAGE_KEYS.session);
  const session = stored === undefined ? undefined : importConfig(stored, defaults);
  const restoreSession = (): StudioConfig => {
    if (!session) return createInitialConfig();
    if (!session.ok) {
      notices.push({
        tone: 'warning',
        title: "Your last session couldn't be restored",
        details: [session.error],
      });
      return createInitialConfig();
    }
    if (session.warnings.length > 0) {
      notices.push({
        tone: 'warning',
        title: 'Parts of your last session were left out',
        details: session.warnings,
      });
    }
    return session.config;
  };

  const link = readShareHash(hash);
  if (link.kind === 'none') return { config: restoreSession(), notices, clearHash: false };
  const result: ImportResult =
    link.kind === 'config' ? importConfig(link.value, defaults) : { ok: false, error: link.error };
  if (!result.ok) {
    notices.push({
      tone: 'error',
      title: "The shared link couldn't be opened",
      details: [result.error],
    });
    return { config: restoreSession(), notices, clearHash: true };
  }

  const details = [...result.warnings];
  if (session?.ok && worthKeeping(session.config, result.config, defaults)) {
    if (saved.getState().save(PREVIOUS_CHART_NAME, session.config)) {
      details.push('Your previous chart is in Presets, under Saved charts.');
    }
  }
  notices.push(
    result.warnings.length > 0
      ? { tone: 'warning', title: 'Opened the shared chart, without a few parts', details }
      : { tone: 'success', title: 'Opened the shared chart', details, timeout: 8000 },
  );
  return { config: result.config, notices, clearHash: true };
}

/** A session that isn't the first-visit chart, nor the chart the link opens. */
function worthKeeping(
  session: StudioConfig,
  opened: StudioConfig,
  defaults: RuntimeDefaults,
): boolean {
  return (
    !deepEqual(session, opened) &&
    !deepEqual(session, normalizeConfig(defaults, createInitialConfig()))
  );
}
