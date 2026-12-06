import { describe, expect, it } from 'vitest';

import { getPath, leafPaths } from '../../src/config/paths.ts';
import { migrate, type Migration } from '../../src/config/migrations/index.ts';
import { isValidValue } from '../../src/config/schema.ts';
import {
  configForLink,
  MAX_LINK_LENGTH,
  readShareHash,
  shareHash,
} from '../../src/config/shareLink.ts';
import { CONFIG_VERSION, type StudioConfig } from '../../src/config/types.ts';
import { isValidColor } from '../../src/config/validation.ts';
import {
  LOOK_CHART_PATHS,
  LOOK_SERIES_PATHS,
  LOOKS,
  optionPathOf,
} from '../../src/presets/index.ts';
import { CHART_OPTIONS, seriesOptionsFor } from '../../src/registry/index.ts';
import { readCodePrefs, readPanels } from '../../src/state/persistence.ts';
import { createSavedStore, readSavedCharts } from '../../src/state/savedStore.ts';
import { readStored, STORAGE_KEYS, writeStored } from '../../src/state/storage.ts';
import { createUiStore } from '../../src/state/uiStore.ts';
import { readConfigFixtures } from '../support/fixtures.ts';
import { memoryStorage } from '../support/storage.ts';

const fixtures = readConfigFixtures();
const fixture = (name: string): StudioConfig => {
  const found = fixtures.find((item) => item.name === name);
  if (!found) throw new Error(`No fixture ${name}`);
  return found.config;
};

describe('migrations', () => {
  const v1 = { version: 1, chart: {} };

  it('leave a config of the current version as it is', () => {
    expect(migrate(v1)).toEqual({ ok: true, config: v1 });
  });

  it('run every step from the config version up, in order', () => {
    const steps: Record<number, Migration> = {
      1: (config) => ({ ...config, renamed: config.chart }),
      2: (config) => ({ ...config, steps: ['2'] }),
    };
    expect(migrate(v1, steps, 3)).toEqual({
      ok: true,
      config: { version: 3, chart: {}, renamed: {}, steps: ['2'] },
    });
  });

  it('refuse configs without a version, from a newer app, or without a step', () => {
    expect(migrate({ chart: {} }).ok).toBe(false);
    expect(migrate({ version: '1' }).ok).toBe(false);
    expect(migrate({ version: 0 }).ok).toBe(false);
    expect(migrate({ version: 1.5 }).ok).toBe(false);
    const newer = migrate({ version: CONFIG_VERSION + 1 });
    expect(newer).toEqual({ ok: false, error: expect.stringContaining('newer') as unknown });
    expect(migrate(v1, {}, 2).ok).toBe(false);
  });
});

describe('share links', () => {
  it('carry a config in the hash and read it back', () => {
    for (const { config } of fixtures) {
      const hash = shareHash(config);
      expect(hash).toMatch(/^#c=[\w+\-$]+$/);
      expect(readShareHash(hash)).toEqual({ kind: 'config', value: config });
    }
  });

  it('stay well under the length some apps cut links at', () => {
    for (const { name, config } of fixtures) {
      expect(shareHash(config).length, name).toBeLessThan(MAX_LINK_LENGTH / 2);
    }
  });

  it('still read when an app percent-encodes them', () => {
    const config = fixture('annotations');
    const hash = shareHash(config);
    const encoded = `#c=${encodeURIComponent(hash.slice(3))}`;
    expect(readShareHash(encoded)).toEqual({ kind: 'config', value: config });
  });

  it('tell other hashes from broken links', () => {
    expect(readShareHash('')).toEqual({ kind: 'none' });
    expect(readShareHash('#section')).toEqual({ kind: 'none' });
    for (const hash of ['#c=', '#c=%E0%A4%A', '#c=hello', '#c=N4Ig', `#c=${'A'.repeat(50)}`]) {
      expect(readShareHash(hash).kind, hash).toBe('invalid');
    }
  });

  it('pin the candles on screen, or follow the latest ones', () => {
    const config: StudioConfig = {
      ...fixture('volume'),
      dataSources: {
        btcusdt: { kind: 'binance', symbol: 'BTCUSDT', interval: '1h', limit: 500 },
        pinned: { kind: 'binance', symbol: 'BTCUSDT', interval: '4h', limit: 200, endTime: 7 },
        volume: { kind: 'derived', from: 'btcusdt', transform: 'volumeHistogram' },
      },
    };
    const end = (source: { interval: string }) => (source.interval === '1h' ? 42 : 99);
    expect(configForLink(config, true, end).dataSources).toEqual({
      btcusdt: { kind: 'binance', symbol: 'BTCUSDT', interval: '1h', limit: 500, endTime: 42 },
      pinned: { kind: 'binance', symbol: 'BTCUSDT', interval: '4h', limit: 200, endTime: 7 },
      volume: config.dataSources.volume,
    });
    expect(configForLink(config, false, end).dataSources).toEqual({
      btcusdt: { kind: 'binance', symbol: 'BTCUSDT', interval: '1h', limit: 500 },
      pinned: { kind: 'binance', symbol: 'BTCUSDT', interval: '4h', limit: 200 },
      volume: config.dataSources.volume,
    });
    // Before the candles load there is nothing to pin to.
    expect(configForLink(config, true, () => undefined).dataSources.btcusdt).toEqual(
      config.dataSources.btcusdt,
    );
  });
});

describe('browser storage', () => {
  it('reads JSON and refuses what it can’t parse', () => {
    const storage = memoryStorage({ good: '{"a":1}', bad: '{a' });
    expect(readStored(storage, 'good')).toEqual({ a: 1 });
    expect(readStored(storage, 'bad')).toBeUndefined();
    expect(readStored(storage, 'missing')).toBeUndefined();
    expect(readStored(undefined, 'good')).toBeUndefined();
  });

  it('says when a write fails', () => {
    const storage = memoryStorage();
    expect(writeStored(storage, 'key', { a: 1 })).toBe(true);
    storage.full = true;
    expect(writeStored(storage, 'key', { a: 2 })).toBe(false);
    expect(readStored(storage, 'key')).toEqual({ a: 1 });
    expect(writeStored(undefined, 'key', 1)).toBe(false);
  });
});

describe('saved charts', () => {
  const config = fixture('dark');

  it('are kept newest first, in storage', () => {
    const storage = memoryStorage();
    const saved = createSavedStore(storage);
    saved.getState().save('First', config);
    saved.getState().save('  ', config);
    expect(saved.getState().charts.map((chart) => chart.name)).toEqual(['Untitled chart', 'First']);
    expect(readSavedCharts(storage)).toEqual(saved.getState().charts);
    expect(createSavedStore(storage).getState().charts).toEqual(saved.getState().charts);
  });

  it('can be removed and put back', () => {
    const saved = createSavedStore(memoryStorage());
    const first = saved.getState().save('First', config);
    saved.getState().save('Second', config);
    if (!first) throw new Error('not saved');
    saved.getState().remove(first.id);
    expect(saved.getState().charts.map((chart) => chart.name)).toEqual(['Second']);
    saved.getState().restore(first, 1);
    expect(saved.getState().charts.map((chart) => chart.name)).toEqual(['Second', 'First']);
  });

  it("aren't listed when the browser couldn't keep them", () => {
    const storage = memoryStorage();
    const saved = createSavedStore(storage);
    storage.full = true;
    expect(saved.getState().save('Lost', config)).toBeUndefined();
    expect(saved.getState().charts).toEqual([]);
    expect(createSavedStore(undefined).getState().available).toBe(false);
  });

  it('skip entries that don’t look like a saved chart', () => {
    const storage = memoryStorage({
      [STORAGE_KEYS.saved]: JSON.stringify({
        version: 1,
        charts: [
          { id: 'chart1', name: 'Good', savedAt: 1, config },
          { id: 'chart2', name: 'No config', savedAt: 1 },
          'text',
          null,
        ],
      }),
    });
    expect(readSavedCharts(storage).map((chart) => chart.name)).toEqual(['Good']);
    expect(readSavedCharts(memoryStorage({ [STORAGE_KEYS.saved]: '[]' }))).toEqual([]);
  });
});

describe('code panel choices', () => {
  it('are restored when they fit, and skipped when they don’t', () => {
    const stored = (value: unknown) =>
      readCodePrefs(memoryStorage({ [STORAGE_KEYS.code]: JSON.stringify(value) }));
    expect(
      stored({
        target: 'react',
        settings: {
          dataMode: 'inline',
          sizing: { mode: 'fixed', width: 640, height: 320 },
          semicolons: false,
          quotes: 'double',
        },
      }),
    ).toEqual({
      target: 'react',
      settings: {
        dataMode: 'inline',
        sizing: { mode: 'fixed', width: 640, height: 320 },
        semicolons: false,
        quotes: 'double',
      },
    });
    expect(
      stored({
        target: 'vue',
        settings: { dataMode: 'csv', sizing: { mode: 'fixed', width: 10, height: 320 } },
      }),
    ).toEqual({});
    expect(stored('text')).toEqual({});
    expect(readCodePrefs(undefined)).toEqual({});
  });
});

describe('notices', () => {
  it('show the latest few and close one at a time', () => {
    const ui = createUiStore([{ tone: 'info', title: 'At startup' }]);
    expect(ui.getState().notices.map((notice) => notice.title)).toEqual(['At startup']);
    const ids = ['a', 'b', 'c', 'd'].map((title) => ui.getState().notify({ tone: 'info', title }));
    expect(ui.getState().notices.map((notice) => notice.title)).toEqual(['a', 'b', 'c', 'd']);
    ui.getState().dismiss(ids[1] ?? -1);
    expect(ui.getState().notices.map((notice) => notice.title)).toEqual(['a', 'c', 'd']);
  });
});

describe('side panels', () => {
  it('show unless they were hidden, and come back as they were left', () => {
    const stored = (value: unknown) =>
      readPanels(memoryStorage({ [STORAGE_KEYS.panels]: JSON.stringify(value) }));
    expect(readPanels(undefined)).toEqual({ controls: true, code: true });
    expect(stored({ controls: false, code: false })).toEqual({ controls: false, code: false });
    expect(stored({ controls: 'no', code: false })).toEqual({ controls: true, code: false });
    expect(stored([false, false])).toEqual({ controls: true, code: true });
  });

  it('bring the options back when a code line asks for its control', () => {
    const ui = createUiStore([], { controls: false, code: false });
    ui.getState().setPanel('code', true);
    const panels = ui.getState().panels;
    ui.getState().setPanel('code', true);
    expect(ui.getState().panels).toBe(panels);
    ui.getState().revealControl('chart.layout.background');
    expect(ui.getState().panels).toEqual({ controls: true, code: true });
    expect(ui.getState().reveal?.tag).toBe('chart.layout.background');
  });
});

describe('looks', () => {
  it('have unique ids and names, starting with the library’s own look', () => {
    expect(new Set(LOOKS.map((look) => look.id)).size).toBe(LOOKS.length);
    expect(new Set(LOOKS.map((look) => look.name)).size).toBe(LOOKS.length);
    expect(LOOKS[0]).toMatchObject({ id: 'classic-light', chart: {}, series: {} });
    expect(LOOKS.map((look) => look.name)).not.toContain(expect.stringMatching(/TradingView/i));
  });

  it('only set options the controls could have set', () => {
    for (const look of LOOKS) {
      for (const leaf of leafPaths(look.chart)) {
        const option = CHART_OPTIONS.find(
          (meta) => meta.path === optionPathOf(leaf, CHART_OPTIONS),
        );
        expect(option, `${look.id}: ${leaf}`).toBeDefined();
        if (option) {
          const value = getPath(look.chart, option.path);
          expect(isValidValue(option.control, value), `${look.id}: ${option.path}`).toBe(true);
        }
      }
      for (const [type, patch] of Object.entries(look.series)) {
        const options = seriesOptionsFor(type as never);
        for (const leaf of leafPaths(patch)) {
          const option = options.find((meta) => meta.path === leaf);
          expect(option, `${look.id}: ${type}.${leaf}`).toBeDefined();
          if (option) {
            const value = getPath(patch, leaf);
            expect(isValidValue(option.control, value), `${look.id}: ${type}.${leaf}`).toBe(true);
          }
        }
      }
      if (look.volume) {
        expect(isValidColor(look.volume.upColor), look.id).toBe(true);
        expect(isValidColor(look.volume.downColor), look.id).toBe(true);
      }
    }
  });

  it('share one list of options, which applying any look resets', () => {
    expect(LOOK_CHART_PATHS).toContain('layout.background');
    expect(LOOK_CHART_PATHS).not.toContain('layout.background.color');
    expect(LOOK_CHART_PATHS).not.toContain('timeScale.timeVisible');
    expect(LOOK_SERIES_PATHS.Candlestick).toEqual(
      expect.arrayContaining(['upColor', 'downColor', 'wickUpColor', 'borderDownColor']),
    );
    expect(LOOK_SERIES_PATHS.Histogram).toEqual(['color']);
  });
});
