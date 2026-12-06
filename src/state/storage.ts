/** The part of the Web Storage API the app uses, so tests can hand in their own. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * What the app keeps in the browser: the last session, the code panel's choices, which side
 * panels show, and the saved charts.
 */
export const STORAGE_KEYS = {
  session: 'customchart.session',
  code: 'customchart.code',
  panels: 'customchart.panels',
  saved: 'customchart.saved',
} as const;

/** The browser's localStorage, or undefined where it's blocked (some private modes, settings). */
export function browserStorage(): KeyValueStorage | undefined {
  try {
    const storage = window.localStorage;
    const probe = 'customchart.probe';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch {
    return undefined;
  }
}

/** The parsed value at `key`, or undefined when there is none or it isn't JSON. */
export function readStored(storage: KeyValueStorage | undefined, key: string): unknown {
  if (!storage) return undefined;
  try {
    const text = storage.getItem(key);
    return text === null ? undefined : (JSON.parse(text) as unknown);
  } catch {
    return undefined;
  }
}

/** Stores `value` as JSON. False when the browser refuses (storage full or blocked). */
export function writeStored(
  storage: KeyValueStorage | undefined,
  key: string,
  value: unknown,
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
