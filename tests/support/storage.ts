import type { KeyValueStorage } from '../../src/state/storage.ts';

export type MemoryStorage = KeyValueStorage & { full: boolean; items: Map<string, string> };

/** localStorage in memory; `full` makes every write fail like a full quota. */
export function memoryStorage(initial: Record<string, string> = {}): MemoryStorage {
  const items = new Map(Object.entries(initial));
  const storage: MemoryStorage = {
    full: false,
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem(key, value) {
      if (storage.full) throw new DOMException('Quota exceeded', 'QuotaExceededError');
      items.set(key, value);
    },
    removeItem: (key) => {
      items.delete(key);
    },
  };
  return storage;
}
