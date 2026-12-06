import fc from 'fast-check';
import type { UTCTimestamp } from 'lightweight-charts';
import { afterAll, describe, expect, it } from 'vitest';

import { PREVIOUS_CHART_NAME, startup } from '../../src/app/startup.ts';
import { configProblems } from '../../src/config/constraints.ts';
import { readRuntimeDefaults } from '../../src/config/defaults.ts';
import { createInitialConfig } from '../../src/config/initialConfig.ts';
import { LIB_VERSION } from '../../src/config/library.ts';
import { normalizeConfig } from '../../src/config/normalizeConfig.ts';
import {
  deepClone,
  isPlainObject,
  setPath,
  unsetPath,
  type PlainObject,
} from '../../src/config/paths.ts';
import { buildPlan } from '../../src/config/plan.ts';
import { importConfig } from '../../src/config/schema.ts';
import { readShareHash, shareHash } from '../../src/config/shareLink.ts';
import type { StudioConfig } from '../../src/config/types.ts';
import { seriesDataFor } from '../../src/data/seriesData.ts';
import type { Candle } from '../../src/data/types.ts';
import {
  LOOK_CHART_PATHS,
  LOOK_SERIES_PATHS,
  LOOKS,
  lookMatches,
  withLook,
} from '../../src/presets/index.ts';
import { ChartController } from '../../src/preview/ChartController.ts';
import { CHART_OPTIONS, SERIES_OPTIONS, type OptionMeta } from '../../src/registry/index.ts';
import { createSavedStore } from '../../src/state/savedStore.ts';
import { STORAGE_KEYS } from '../../src/state/storage.ts';
import { createStudioStore } from '../../src/state/studioStore.ts';
import { applyEdit, edit, setup } from '../support/edits.ts';
import { memoryStorage } from '../support/storage.ts';

const defaults = readRuntimeDefaults();
const RUNS = Number(import.meta.env.VITE_PROPERTY_RUNS ?? 150);

const fixtures = import.meta.glob<StudioConfig>('../fixtures/configs/*.json', {
  eager: true,
  import: 'default',
});

/** Through JSON, the way a share link, a config file or the saved session hands a config over. */
function viaJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** A config made by random edits through the store actions, like a user's. */
const storeConfig: fc.Arbitrary<StudioConfig> = fc
  .tuple(setup, fc.array(edit, { maxLength: 15 }))
  .map(([start, more]) => {
    const store = createStudioStore(defaults, createInitialConfig());
    for (const step of [...start, ...more]) applyEdit(store, step);
    return store.getState().config;
  });

const initial = normalizeConfig(defaults, createInitialConfig());

/** The first-visit config, as JSON, changed by `change`, then imported. */
function importWith(change: (input: PlainObject) => void) {
  const input = viaJson(initial) as unknown as PlainObject;
  change(input);
  const result = importConfig(input, defaults);
  if (!result.ok) throw new Error(result.error);
  return result;
}

function seriesInput(id: string, extra: PlainObject = {}): PlainObject {
  return {
    id,
    type: 'Line',
    paneId: 'main',
    dataSourceId: 'btcusdt',
    options: {},
    markers: [],
    priceLines: [],
    ...extra,
  };
}

const candles: Candle[] = Array.from({ length: 60 }, (_, i) => ({
  time: (1_700_000_000 + i * 3600) as UTCTimestamp,
  open: 100 + i,
  high: 110 + i,
  low: 90 + i,
  close: i % 3 === 0 ? 95 + i : 104 + i,
  volume: 1000 + ((i * 37) % 500),
}));

const element = document.createElement('div');
element.style.cssText = 'width:600px;height:400px';
document.body.append(element);
afterAll(() => {
  element.remove();
});

const frame = () =>
  new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      resolve();
    });
  });

/**
 * Mounts the config, lets the chart paint, then paints it again into a screenshot, so anything the
 * library throws while drawing comes out here. (Before the first paint, a screenshot of a chart
 * with `timeScale.rightOffsetPixels` never returns.)
 */
async function render(config: StudioConfig): Promise<void> {
  const controller = new ChartController(defaults);
  controller.mount(element);
  try {
    const plan = buildPlan(config);
    controller.apply(
      plan,
      seriesDataFor(plan, () => candles),
    );
    await frame();
    await frame();
    controller.getChart()?.takeScreenshot(true);
  } finally {
    controller.destroy();
  }
}

describe('importing a config', () => {
  it.each(Object.entries(fixtures))('keeps %s as it is', (_file, config) => {
    expect(importConfig(viaJson(config), defaults)).toEqual({
      ok: true,
      config: normalizeConfig(defaults, { ...config, libVersion: LIB_VERSION }),
      warnings: [],
    });
  });

  it('keeps any config the controls can make as it is, through a share link too', () => {
    fc.assert(
      fc.property(storeConfig, (config) => {
        const expected = { ok: true, config, warnings: [] };
        expect(importConfig(viaJson(config), defaults)).toEqual(expected);
        const link = readShareHash(shareHash(config));
        expect(link.kind === 'config' && importConfig(link.value, defaults)).toEqual(expected);
      }),
      { numRuns: RUNS },
    );
  });

  it('fills in everything a bare version leaves out', () => {
    expect(importConfig({ version: 1 }, defaults)).toEqual({
      ok: true,
      config: { ...initial, chart: {}, series: [] },
      warnings: [],
    });
  });

  it.each([
    ['nothing', null, "It isn't a customchart config."],
    ['a list', [initial], "It isn't a customchart config."],
    ['text', 'customchart', "It isn't a customchart config."],
    ['a config without a version', { chart: {} }, /no version number/],
    ['a config with a broken version', { version: '1' }, /no version number/],
    ['a config of a later version', { ...initial, version: 2 }, /newer version.*Reload the page/],
    ['another kind of chart', { ...initial, chartKind: 'price' }, /kind of chart/],
  ])('refuses %s', (_name, input, error) => {
    const result = importConfig(input, defaults);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(error);
  });
});

describe('importing parts the app cannot use', () => {
  it('leaves out unknown top-level keys, and lists that are not lists', () => {
    const { config, warnings } = importWith((input) => {
      input.theme = 'dark';
      input.panes = 'one';
      input.series = {};
      input.dataSources = [];
    });
    expect(config).toEqual({ ...initial, series: [] });
    expect(new Set(warnings)).toEqual(
      new Set([
        '"theme" isn\'t part of a customchart config, so it was left out.',
        "The panes aren't a list, so the chart has one pane.",
        "The series aren't a list, so the chart has none.",
        "The data sources aren't an object, so the default one is used.",
      ]),
    );
  });

  it('leaves out chart options it does not set, and values its controls could not have made', () => {
    const { config, warnings } = importWith((input) => {
      input.chart = {
        timeScale: { timeVisible: true },
        layout: {
          textColour: 'red',
          textColor: 'blurple',
          fontSize: '12',
          // A default, so it goes without a word.
          fontFamily: defaults.chart.layout.fontFamily,
        },
        crosshair: 'none',
        grid: { vertLines: { style: 9, color: 'red' } },
        rightPriceScale: { scaleMargins: { top: 0.6, bottom: 0.5 } },
        localization: {
          locale: 'not a locale!',
          priceFormatter: { preset: 'currency', currency: 'US', decimals: 2 },
        },
      };
    });
    expect(config.chart).toEqual({
      timeScale: { timeVisible: true },
      grid: { vertLines: { color: 'red' } },
    });
    expect(new Set(warnings)).toEqual(
      new Set([
        "Chart option layout.textColour was left out: customchart doesn't set it.",
        'Chart option layout.textColor was left out: "blurple" isn\'t valid.',
        'Chart option layout.fontSize was left out: "12" isn\'t valid.',
        'Chart option crosshair was left out: "none" isn\'t valid.',
        "Chart option grid.vertLines.style was left out: 9 isn't valid.",
        'Chart option rightPriceScale.scaleMargins was left out: the margins must be 0 or more and add up to less than 1.',
        'Chart option localization.locale was left out: "not a locale!" isn\'t valid.',
        expect.stringMatching(
          /^Chart option localization\.priceFormatter was left out: \{"preset":"currency".*… isn't valid\.$/,
        ),
      ]),
    );
  });

  it('leaves out panes it cannot use, and moves their series to the first pane', () => {
    const { config, warnings } = importWith((input) => {
      input.panes = [
        { id: 'main', stretchFactor: -1, priceScales: 'none' },
        { id: 'bad id' },
        { id: 'main' },
        { id: 'lower', stretchFactor: 2, watermark: { lines: 'BTC' } },
        'pane',
      ];
      input.series = [
        seriesInput('candles', { type: 'Candlestick' }),
        seriesInput('stray', { paneId: 'bad id' }),
        seriesInput('below', { paneId: 'lower' }),
      ];
    });
    expect(config.panes).toEqual([{ id: 'main' }, { id: 'lower', stretchFactor: 2 }]);
    expect(config.series.map((series) => [series.id, series.paneId])).toEqual([
      ['candles', 'main'],
      ['stray', 'main'],
      ['below', 'lower'],
    ]);
    expect(warnings).toEqual([
      "Pane 1: its height -1 isn't valid, so it has the default.",
      "Pane 1: its price scales aren't an object, so they were left out.",
      "Pane 2 was left out: its id isn't valid.",
      'Pane 3 was left out: another pane has the id "main".',
      "The watermark of pane 4: its lines aren't a list, so they were left out.",
      "Pane 5 was left out: it isn't valid.",
    ]);
  });

  it('leaves out overlay scale overrides and watermark parts it cannot use', () => {
    const { config, warnings } = importWith((input) => {
      input.panes = [
        {
          id: 'main',
          priceScales: {
            'a.b': { invertScale: true },
            vol: { scaleMargins: { top: 0.7, bottom: 0.4 }, borderColor: 'red', invertScale: true },
          },
          watermark: {
            visible: 'yes',
            horzAlign: 'left',
            lines: [{ text: 'BTC', color: 'nope' }, { text: 5 }, 'ETH'],
          },
        },
      ];
      input.series = [
        seriesInput('candles', { type: 'Candlestick' }),
        seriesInput('volume', { type: 'Histogram', options: { priceScaleId: 'vol' } }),
      ];
    });
    expect(config.panes).toEqual([
      {
        id: 'main',
        priceScales: { vol: { invertScale: true } },
        watermark: { horzAlign: 'left', lines: [{ text: 'BTC' }, { text: '' }] },
      },
    ]);
    expect(warnings).toEqual([
      'Pane 1, scale "a.b" was left out: its id isn\'t valid.',
      'Pane 1, scale "vol" option borderColor was left out: customchart doesn\'t set it.',
      'Pane 1, scale "vol" option scaleMargins was left out: the margins must be 0 or more and add up to less than 1.',
      'The watermark of pane 1 option visible was left out: "yes" isn\'t valid.',
      'The watermark of pane 1, line 1 option color was left out: "nope" isn\'t valid.',
      "The watermark of pane 1, line 2 option text was left out: 5 isn't valid.",
      "The watermark of pane 1, line 3 was left out: it isn't an object.",
    ]);
  });

  it('leaves out series it cannot show, and options their controls could not have made', () => {
    const { config, warnings } = importWith((input) => {
      input.series = [
        seriesInput('candles', { type: 'Candlestick' }),
        seriesInput('lines', { type: 'Lines' }),
        seriesInput('candles'),
        seriesInput('orphan', { dataSourceId: 'ethusdt' }),
        seriesInput('styled', {
          options: { color: 'nope', lineWidth: 2, priceScaleId: 'a.b', upColor: 'red' },
          markers: 'none',
          priceLines: {},
        }),
        'series',
      ];
    });
    expect(config.series).toEqual([
      { ...initial.series[0], options: {} },
      { ...seriesInput('styled'), options: { lineWidth: 2 } },
    ]);
    expect(warnings).toEqual([
      "Series 2 was left out: its type isn't valid.",
      'Series "candles" was left out: another series has the same id.',
      'Series "orphan" was left out: its data source "ethusdt" is missing.',
      'Series "styled" option color was left out: "nope" isn\'t valid.',
      'Series "styled" option priceScaleId was left out: "a.b" isn\'t valid.',
      'Series "styled" option upColor was left out: customchart doesn\'t set it.',
      'Series "styled": its markers aren\'t a list, so they were left out.',
      'Series "styled": its price lines aren\'t a list, so they were left out.',
      "Series 6 was left out: it isn't valid.",
    ]);
  });

  it('leaves out markers and price lines it cannot draw, and gives clashing ids new ones', () => {
    const time = 1_796_558_400;
    const marker = { time, position: 'aboveBar', shape: 'circle', color: 'red' };
    const { config, warnings } = importWith((input) => {
      input.series = [
        seriesInput('candles', {
          type: 'Candlestick',
          markers: [
            { ...marker, id: 'a', text: 'Sell' },
            { ...marker, id: 'a', time: time + 3600 },
            { ...marker, time: 1e15 },
            { ...marker, position: 'atPriceTop' },
            { ...marker, shape: 'star' },
            { ...marker, size: 0 },
          ],
          priceLines: [
            { id: 'target', price: 70_000, color: 'nope', lineWidth: 2 },
            { id: 'stop', title: 'Stop' },
            { id: 'target', price: 60_000 },
          ],
        }),
      ];
    });
    const [series] = config.series;
    expect(series?.markers).toEqual([
      { ...marker, id: 'a', text: 'Sell' },
      { ...marker, id: 'm1', time: time + 3600 },
    ]);
    expect(series?.priceLines).toEqual([
      { id: 'target', price: 70_000, lineWidth: 2 },
      { id: 'line1', price: 60_000 },
    ]);
    expect(warnings).toEqual([
      'Series "candles", marker 3 was left out: its time isn\'t valid.',
      'Series "candles", marker 4 was left out: its position needs a price.',
      'Series "candles", marker 5 was left out: its shape isn\'t valid.',
      'Series "candles", marker 6 was left out: its size isn\'t valid.',
      'Series "candles", price line 1 option color was left out: "nope" isn\'t valid.',
      'Series "candles", price line 2 was left out: it has no price.',
    ]);
  });

  it('falls back to defaults for data window fields it cannot use', () => {
    const { config, warnings } = importWith((input) => {
      input.dataSources = {
        btcusdt: { kind: 'binance', symbol: 'ETHUSDT', interval: '7m', limit: 'many', endTime: -5 },
        'bad id': { kind: 'binance' },
        loop1: { kind: 'derived', from: 'loop2', transform: 'closeToLine' },
        loop2: { kind: 'derived', from: 'loop1', transform: 'closeToLine' },
        lost: { kind: 'derived', from: 'nowhere', transform: 'volumeHistogram' },
        csv: { kind: 'csv' },
      };
    });
    expect(config.dataSources).toEqual(initial.dataSources);
    expect(warnings).toEqual([
      'Data source "btcusdt" shows BTCUSDT instead of "ETHUSDT": no other symbol yet.',
      'Data source "btcusdt": the interval "7m" isn\'t one Binance has, so it\'s 1h.',
      'Data source "btcusdt": the number of candles "many" isn\'t valid, so it\'s 500.',
      'Data source "btcusdt": the end time -5 isn\'t valid, so it shows the latest candles.',
      'Data source "bad id" was left out: its id isn\'t valid.',
      'Data source "csv" was left out: its kind isn\'t valid.',
      'Data source "loop1" was left out: it doesn\'t read from Binance candles.',
      'Data source "loop2" was left out: it doesn\'t read from Binance candles.',
      'Data source "lost" was left out: it doesn\'t read from Binance candles.',
    ]);
  });

  it('adds the default data source when no Binance source is left', () => {
    const { config } = importWith((input) => {
      input.dataSources = { line: { kind: 'derived', from: 'gone', transform: 'closeToLine' } };
    });
    expect(config.dataSources).toEqual(initial.dataSources);
    expect(config.series).toEqual(initial.series);
  });
});

// Never crash: whatever a damaged config holds, the import either refuses it or keeps a config
// the preview can show.

type Mutation =
  | { kind: 'replace'; walk: number[]; value: unknown }
  | { kind: 'remove'; walk: number[] }
  | { kind: 'add'; walk: number[]; key: string; value: unknown }
  | { kind: 'chartOption'; option: number; field: string; value: unknown }
  | { kind: 'seriesOption'; series: number; option: number; field: string; value: unknown };

/** Values a damaged or hand-edited config could hold: JSON of any shape, and extreme numbers. */
const anyValue: fc.Arbitrary<unknown> = fc.oneof(
  { weight: 3, arbitrary: fc.jsonValue({ maxDepth: 2 }) },
  {
    weight: 3,
    arbitrary: fc.oneof(
      fc.double({ noNaN: true, noDefaultInfinity: true }),
      fc.integer({ min: -1000, max: 1000 }),
      fc.constantFrom(-1, 0, 1e-9, 0.5, 1e9, -1e9, 1e300, -1e300, Number.MAX_SAFE_INTEGER),
    ),
  },
  {
    weight: 2,
    arbitrary: fc.constantFrom(
      '',
      'red',
      '#fff',
      'transparent',
      'en-US',
      'xx-XX',
      'right',
      'left',
      'main',
      'btcusdt',
      'candles',
      'price',
      'percent',
      'volume',
      'solid',
      'gradient',
      'currency',
      'compact',
      'UTC',
      'Mars/Olympus',
      true,
      false,
      null,
    ),
  },
);

/** Fields inside the options whose value is an object (background, price format, formatters). */
const FIELDS = [
  '',
  'type',
  'color',
  'topColor',
  'bottomColor',
  'precision',
  'minMove',
  'preset',
  'currency',
  'decimals',
  'timeZone',
  'dateStyle',
  'timeStyle',
  'hour12',
];

const walk = fc.array(fc.nat({ max: 50 }), { minLength: 1, maxLength: 7 });
const mutation: fc.Arbitrary<Mutation> = fc.oneof(
  fc.record({ kind: fc.constant('replace'), walk, value: anyValue }),
  fc.record({ kind: fc.constant('remove'), walk }),
  fc.record({ kind: fc.constant('add'), walk, key: fc.string({ maxLength: 12 }), value: anyValue }),
  fc.record({
    kind: fc.constant('chartOption'),
    option: fc.nat(),
    field: fc.constantFrom(...FIELDS),
    value: anyValue,
  }),
  fc.record({
    kind: fc.constant('seriesOption'),
    series: fc.nat({ max: 20 }),
    option: fc.nat(),
    field: fc.constantFrom(...FIELDS),
    value: anyValue,
  }),
);

type Key = string | number;

function childKeys(node: unknown): Key[] {
  if (Array.isArray(node)) return node.map((_, index) => index);
  return isPlainObject(node) ? Object.keys(node) : [];
}

function childOf(node: unknown, key: Key): unknown {
  if (Array.isArray(node)) return node[Number(key)] as unknown;
  return isPlainObject(node) ? node[String(key)] : undefined;
}

/** The node `walk` leads to, as its parent and key: each number picks a child. */
function locate(root: unknown, steps: readonly number[]): { parent: unknown; key: Key } | null {
  let found: { parent: unknown; key: Key } | null = null;
  let node = root;
  for (const step of steps) {
    const keys = childKeys(node);
    const key = keys[step % Math.max(keys.length, 1)];
    if (key === undefined) break;
    found = { parent: node, key };
    node = childOf(node, key);
  }
  return found;
}

/** Sets an option, or a field inside an object-valued option, on a damaged options object. */
function setOption(options: unknown, meta: OptionMeta | undefined, field: string, value: unknown) {
  if (!meta || !isPlainObject(options)) return;
  const objectValued = ['background', 'priceFormat', 'priceFormatter', 'timeFormatter'];
  const path =
    field !== '' && objectValued.includes(meta.control.kind) ? `${meta.path}.${field}` : meta.path;
  setPath(options, path, value);
}

/** The tests above cover configs refused for their version or kind; the fuzz keeps both. */
const KEPT_KEYS = new Set<Key>(['version', 'chartKind']);

function mutate(root: PlainObject, change: Mutation): void {
  switch (change.kind) {
    case 'replace': {
      const at = locate(root, change.walk);
      if (at?.parent === root && KEPT_KEYS.has(at.key)) return;
      if (Array.isArray(at?.parent)) at.parent[Number(at.key)] = change.value;
      else if (isPlainObject(at?.parent)) at.parent[String(at.key)] = change.value;
      return;
    }
    case 'remove': {
      const at = locate(root, change.walk);
      if (at?.parent === root && KEPT_KEYS.has(at.key)) return;
      if (Array.isArray(at?.parent)) at.parent.splice(Number(at.key), 1);
      else if (isPlainObject(at?.parent)) Reflect.deleteProperty(at.parent, String(at.key));
      return;
    }
    case 'add': {
      const at = locate(root, change.walk);
      const target = at ? childOf(at.parent, at.key) : root;
      if (Array.isArray(target)) target.push(change.value);
      else if (isPlainObject(target)) target[change.key] = change.value;
      return;
    }
    case 'chartOption':
      setOption(
        root.chart,
        CHART_OPTIONS[change.option % CHART_OPTIONS.length],
        change.field,
        change.value,
      );
      return;
    case 'seriesOption': {
      const list = Array.isArray(root.series) ? (root.series as unknown[]) : [];
      const series = list[change.series % Math.max(list.length, 1)];
      if (!isPlainObject(series)) return;
      const metas = SERIES_OPTIONS.filter((meta) =>
        meta.types.some((type) => type === series.type),
      );
      setOption(
        series.options,
        metas[change.option % Math.max(metas.length, 1)],
        change.field,
        change.value,
      );
      return;
    }
  }
}

describe('importing a damaged config', () => {
  it(
    'refuses it or keeps a config the preview can show, which imports again unchanged',
    async () => {
      await fc.assert(
        fc.asyncProperty(
          storeConfig,
          fc.array(mutation, { minLength: 1, maxLength: 8 }),
          async (config, changes) => {
            const input = viaJson(config) as unknown as PlainObject;
            for (const change of changes) mutate(input, change);
            const result = importConfig(viaJson(input), defaults);
            if (!result.ok) {
              // A refusal the checks chose, not an exception they caught.
              expect(result.error).not.toMatch(/couldn't be read/);
              return;
            }
            expect(configProblems(result.config, defaults)).toEqual([]);
            expect(importConfig(viaJson(result.config), defaults)).toEqual({
              ok: true,
              config: result.config,
              warnings: [],
            });
            await render(result.config);
          },
        ),
        { numRuns: RUNS },
      );
      // Each run paints a chart.
    },
    Math.max(15_000, RUNS * 50),
  );
});

describe('looks', () => {
  const classicLight = LOOKS.find((look) => look.id === 'classic-light');

  it('show Classic Light as the look of the first-visit chart', () => {
    expect(LOOKS.filter((look) => lookMatches(initial, look, defaults))).toEqual([classicLight]);
  });

  /** A config without the options looks set: what a look must leave alone. */
  function withoutLookOptions(config: StudioConfig): PlainObject {
    const chart = deepClone(config.chart) as PlainObject;
    for (const path of LOOK_CHART_PATHS) unsetPath(chart, path);
    const series = config.series.map((item) => {
      const options = deepClone(item.options) as PlainObject;
      for (const path of LOOK_SERIES_PATHS[item.type]) unsetPath(options, path);
      return { ...item, options };
    });
    const dataSources: PlainObject = {};
    for (const [id, source] of Object.entries(config.dataSources)) {
      if (source.kind === 'binance') {
        dataSources[id] = source;
      } else {
        const { upColor: _up, downColor: _down, ...rest } = source;
        dataSources[id] = rest;
      }
    }
    // Overlay scale overrides equal to the chart's (which a look may change) drop out.
    const panes = config.panes.map(({ priceScales: _scales, ...pane }) => pane);
    return { ...config, chart, series, dataSources, panes };
  }

  it('change only colors, fonts, grid and borders, and leave nothing of the look before', () => {
    fc.assert(
      fc.property(
        storeConfig,
        fc.constantFrom(...LOOKS),
        fc.constantFrom(...LOOKS),
        (config, first, second) => {
          const looked = withLook(config, second, defaults);
          expect(lookMatches(looked, second, defaults)).toBe(true);
          expect(withLook(withLook(config, first, defaults), second, defaults)).toEqual(looked);
          expect(withoutLookOptions(looked)).toEqual(withoutLookOptions(config));
        },
      ),
      { numRuns: RUNS },
    );
  });

  it.each(LOOKS.map((look) => [look.name, look] as const))(
    '%s draws every series type',
    async (_name, look) => {
      const store = createStudioStore(defaults, createInitialConfig());
      const { addSeries, addVolume } = store.getState();
      for (const type of ['Bar', 'Line', 'Area', 'Baseline', 'Histogram'] as const) addSeries(type);
      addVolume('overlay');
      addVolume('pane');
      store.getState().applyLook(look);
      const { config } = store.getState();
      expect(lookMatches(config, look, defaults)).toBe(true);
      expect(configProblems(config, defaults)).toEqual([]);
      await render(config);
    },
  );
});

describe('startup', () => {
  const session = (config: StudioConfig) => ({ [STORAGE_KEYS.session]: JSON.stringify(config) });
  const edited: StudioConfig = {
    ...initial,
    chart: { ...initial.chart, layout: { fontSize: 14 } },
  };
  const shared: StudioConfig = {
    ...initial,
    chart: { ...initial.chart, layout: { fontSize: 18 } },
  };

  function start(hash: string, items: Record<string, string> = {}) {
    const storage = memoryStorage(items);
    const saved = createSavedStore(storage);
    return { ...startup(defaults, hash, storage, saved), saved: saved.getState().charts };
  }

  it('opens the first-visit chart on a first visit', () => {
    const result = start('');
    expect(normalizeConfig(defaults, result.config)).toEqual(initial);
    expect(result.notices).toEqual([]);
    expect(result.clearHash).toBe(false);
  });

  it('restores the last session', () => {
    expect(start('', session(edited))).toMatchObject({
      config: edited,
      notices: [],
      clearHash: false,
    });
  });

  it('says which parts of the last session it left out', () => {
    const damaged = { ...edited, theme: 'dark' };
    const result = start('', { [STORAGE_KEYS.session]: JSON.stringify(damaged) });
    expect(result.config).toEqual(edited);
    expect(result.notices).toEqual([
      {
        tone: 'warning',
        title: 'Parts of your last session were left out',
        details: ['"theme" isn\'t part of a customchart config, so it was left out.'],
      },
    ]);
  });

  it('starts over, and says so, when the last session cannot be read', () => {
    const result = start('', session({ ...edited, version: 2 } as unknown as StudioConfig));
    expect(normalizeConfig(defaults, result.config)).toEqual(initial);
    expect(result.notices).toEqual([
      expect.objectContaining({ tone: 'warning', title: "Your last session couldn't be restored" }),
    ]);
  });

  it('opens a shared link over the session, and keeps the session among the saved charts', () => {
    const result = start(shareHash(shared), session(edited));
    expect(result.config).toEqual(shared);
    expect(result.clearHash).toBe(true);
    expect(result.notices).toEqual([
      {
        tone: 'success',
        title: 'Opened the shared chart',
        details: ['Your previous chart is in Presets, under Saved charts.'],
        timeout: 8000,
      },
    ]);
    expect(result.saved).toEqual([
      expect.objectContaining({ name: PREVIOUS_CHART_NAME, config: edited }),
    ]);
  });

  it('keeps no copy of a session with nothing in it, or of the chart the link opens', () => {
    expect(start(shareHash(shared), session(initial)).saved).toEqual([]);
    expect(start(shareHash(shared), session(shared)).saved).toEqual([]);
    expect(start(shareHash(shared)).saved).toEqual([]);
  });

  it('says which parts of a shared link it left out', () => {
    const result = start(shareHash({ ...shared, theme: 'dark' } as StudioConfig));
    expect(result.config).toEqual(shared);
    expect(result.notices).toEqual([
      {
        tone: 'warning',
        title: 'Opened the shared chart, without a few parts',
        details: ['"theme" isn\'t part of a customchart config, so it was left out.'],
      },
    ]);
  });

  it('keeps the session when a link is damaged, and says so', () => {
    const result = start('#c=damaged', session(edited));
    expect(result.config).toEqual(edited);
    expect(result.clearHash).toBe(true);
    expect(result.notices).toEqual([
      expect.objectContaining({ tone: 'error', title: "The shared link couldn't be opened" }),
    ]);
  });

  it('leaves other hashes alone', () => {
    expect(start('#readme', session(edited))).toMatchObject({ config: edited, clearHash: false });
  });
});
