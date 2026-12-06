import { CODEGEN_TARGETS, type CodegenTarget } from '../codegen/index.ts';
import type { CodegenSettings } from '../codegen/settings.ts';
import { isPlainObject } from '../config/paths.ts';
import type { CodegenStore } from './codegenStore.ts';
import type { SavedStore } from './savedStore.ts';
import { readStored, STORAGE_KEYS, writeStored, type KeyValueStorage } from './storage.ts';
import type { StudioStore } from './studioStore.ts';
import type { PanelVisibility, UiStore } from './uiStore.ts';

/** The code panel's tab and settings, as the code store takes them. */
export interface CodePrefs {
  target?: CodegenTarget;
  settings?: Partial<CodegenSettings>;
}

const isSize = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 50 && value <= 4000;

/** The code panel's last tab and settings; anything that doesn't fit is skipped. */
export function readCodePrefs(storage: KeyValueStorage | undefined): CodePrefs {
  const stored = readStored(storage, STORAGE_KEYS.code);
  if (!isPlainObject(stored)) return {};
  const prefs: CodePrefs = {};
  const target = CODEGEN_TARGETS.find((item) => item === stored.target);
  if (target) prefs.target = target;
  const raw = isPlainObject(stored.settings) ? stored.settings : {};
  const settings: Partial<CodegenSettings> = {};
  if (raw.dataMode === 'fetch' || raw.dataMode === 'inline') settings.dataMode = raw.dataMode;
  if (typeof raw.semicolons === 'boolean') settings.semicolons = raw.semicolons;
  if (raw.quotes === 'single' || raw.quotes === 'double') settings.quotes = raw.quotes;
  const sizing = raw.sizing;
  if (isPlainObject(sizing)) {
    if (sizing.mode === 'autoSize') settings.sizing = { mode: 'autoSize' };
    if (sizing.mode === 'fixed' && isSize(sizing.width) && isSize(sizing.height)) {
      settings.sizing = { mode: 'fixed', width: sizing.width, height: sizing.height };
    }
  }
  if (Object.keys(settings).length > 0) prefs.settings = settings;
  return prefs;
}

/** Which side panels were on screen: each shows unless it was hidden. */
export function readPanels(storage: KeyValueStorage | undefined): PanelVisibility {
  const stored = readStored(storage, STORAGE_KEYS.panels);
  const hidden = (panel: keyof PanelVisibility) => isPlainObject(stored) && stored[panel] === false;
  return { controls: !hidden('controls'), code: !hidden('code') };
}

/** Edits come in bursts (a drag, typing); the session is written once they pause. */
const SAVE_DELAY_MS = 300;

/**
 * Keeps the session in the browser: the config (written now and after every edit), the code
 * panel's choices, which side panels show, and the saved charts list in step with other tabs.
 * Returns a cleanup.
 */
export function persistState(
  stores: { studio: StudioStore; codegen: CodegenStore; ui: UiStore; saved: SavedStore },
  storage: KeyValueStorage | undefined,
  onFailure: () => void,
): () => void {
  if (!storage) return () => undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failed = false;
  const save = () => {
    timer = undefined;
    const ok = writeStored(storage, STORAGE_KEYS.session, stores.studio.getState().config);
    if (!ok && !failed) onFailure();
    failed = !ok;
  };
  const flush = () => {
    if (timer === undefined) return;
    clearTimeout(timer);
    save();
  };
  save();

  const stopStudio = stores.studio.subscribe((state, previous) => {
    if (state.config === previous.config) return;
    clearTimeout(timer);
    timer = setTimeout(save, SAVE_DELAY_MS);
  });
  const stopCode = stores.codegen.subscribe((state, previous) => {
    if (state.target === previous.target && state.settings === previous.settings) return;
    writeStored(storage, STORAGE_KEYS.code, { target: state.target, settings: state.settings });
  });
  const stopUi = stores.ui.subscribe((state, previous) => {
    if (state.panels !== previous.panels) writeStored(storage, STORAGE_KEYS.panels, state.panels);
  });
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEYS.saved) stores.saved.getState().reload();
  };
  window.addEventListener('pagehide', flush);
  window.addEventListener('storage', onStorage);
  return () => {
    flush();
    stopStudio();
    stopCode();
    stopUi();
    window.removeEventListener('pagehide', flush);
    window.removeEventListener('storage', onStorage);
  };
}
