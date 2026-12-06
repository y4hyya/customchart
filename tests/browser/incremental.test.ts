import fc from 'fast-check';
import type { UTCTimestamp } from 'lightweight-charts';
import { afterAll, describe, expect, it } from 'vitest';

import { readRuntimeDefaults } from '../../src/config/defaults.ts';
import { createInitialConfig } from '../../src/config/initialConfig.ts';
import { buildPlan } from '../../src/config/plan.ts';
import { SERIES_TYPES, type SeriesType, type StudioConfig } from '../../src/config/types.ts';
import type { Candle } from '../../src/data/types.ts';
import { seriesDataFor } from '../../src/data/seriesData.ts';
import { ChartController } from '../../src/preview/ChartController.ts';
import { enumMembers } from '../../src/registry/enums.ts';
import {
  CHART_OPTIONS,
  OVERLAY_SCALE_OPTIONS,
  SERIES_OPTIONS,
  type OptionMeta,
} from '../../src/registry/index.ts';
import { NEW_PANE, createStudioStore, type StudioStore } from '../../src/state/studioStore.ts';

const defaults = readRuntimeDefaults();

const candles: Candle[] = Array.from({ length: 60 }, (_, i) => ({
  time: (1_700_000_000 + i * 3600) as UTCTimestamp,
  open: 100 + i,
  high: 110 + i,
  low: 90 + i,
  close: i % 3 === 0 ? 95 + i : 104 + i,
  volume: 1000 + ((i * 37) % 500),
}));

const COLORS = [
  '#123456',
  '#abc',
  'rgba(10, 20, 30, 0.5)',
  'red',
  'hsl(200, 50%, 40%)',
  '#ff000080',
];

/** Values a user could set through the option's control, by path (one option can have several). */
function valuesFor(meta: OptionMeta): fc.Arbitrary<{ path: string; value: unknown }> {
  const at = (arbitrary: fc.Arbitrary<unknown>, path = meta.path) =>
    arbitrary.map((value) => ({ path, value }));
  const spec = meta.control;
  switch (spec.kind) {
    case 'color':
      return at(fc.constantFrom(...COLORS));
    case 'toggle':
      return at(fc.boolean());
    case 'enum':
      return at(fc.constantFrom(...enumMembers(spec.enum).map((member) => member.value)));
    case 'select':
      return at(fc.constantFrom(...spec.options));
    case 'number': {
      const steps = Math.min(Math.round((spec.max - spec.min) / spec.step), 100_000);
      return at(
        fc
          .integer({ min: 0, max: steps })
          .map((index) => Number((spec.min + index * spec.step).toFixed(4))),
      );
    }
    case 'text':
      return at(fc.constantFrom(...(spec.suggestions ?? ['text', 'BTC'])));
    case 'background':
      return at(
        fc.oneof(
          fc.constantFrom(...COLORS).map((color) => ({ type: 'solid', color })),
          fc
            .tuple(fc.constantFrom(...COLORS), fc.constantFrom(...COLORS))
            .map(([topColor, bottomColor]) => ({ type: 'gradient', topColor, bottomColor })),
        ),
      );
    case 'priceFormat':
      return fc.oneof(
        at(fc.constantFrom('price', 'volume', 'percent'), 'priceFormat.type'),
        at(fc.integer({ min: 0, max: 6 }), 'priceFormat.precision'),
        at(fc.constantFrom(1, 0.5, 0.1, 0.01, 0.001), 'priceFormat.minMove'),
      );
  }
}

/** `undefined` resets the option. */
function optionEdit(metas: readonly OptionMeta[]) {
  return fc.oneof(
    { weight: 4, arbitrary: fc.oneof(...metas.map(valuesFor)) },
    {
      weight: 1,
      arbitrary: fc.constantFrom(...metas.map((meta) => ({ path: meta.path, value: undefined }))),
    },
  );
}

const pick = fc.nat({ max: 20 });
const seriesType = fc.constantFrom<SeriesType>(...SERIES_TYPES);

type Edit =
  | { kind: 'chart'; path: string; value: unknown }
  | { kind: 'series'; pick: number; path: string; value: unknown }
  | { kind: 'scale'; pick: number; path: string; value: unknown }
  | { kind: 'addSeries'; type: SeriesType }
  | { kind: 'addVolume'; overlay: boolean }
  | { kind: 'remove'; pick: number }
  | { kind: 'duplicate'; pick: number }
  | { kind: 'move'; pick: number; up: boolean }
  | { kind: 'type'; pick: number; type: SeriesType }
  | { kind: 'pane'; pick: number; target: number }
  | { kind: 'priceScale'; pick: number; scale: string | undefined }
  | { kind: 'stretch'; pick: number; value: number | undefined }
  | { kind: 'removePane'; pick: number }
  | { kind: 'volumeColor'; pick: number; up: boolean; value: string | undefined };

const edit: fc.Arbitrary<Edit> = fc.oneof(
  {
    weight: 6,
    arbitrary: optionEdit(CHART_OPTIONS).map((e): Edit => ({ kind: 'chart', ...e })),
  },
  {
    weight: 6,
    arbitrary: fc
      .tuple(pick, optionEdit(SERIES_OPTIONS))
      .map(([index, e]): Edit => ({ kind: 'series', pick: index, ...e })),
  },
  {
    weight: 2,
    arbitrary: fc
      .tuple(pick, optionEdit(OVERLAY_SCALE_OPTIONS))
      .map(([index, e]): Edit => ({ kind: 'scale', pick: index, ...e })),
  },
  { weight: 2, arbitrary: seriesType.map((type): Edit => ({ kind: 'addSeries', type })) },
  { weight: 1, arbitrary: fc.boolean().map((overlay): Edit => ({ kind: 'addVolume', overlay })) },
  { weight: 1, arbitrary: pick.map((index): Edit => ({ kind: 'remove', pick: index })) },
  { weight: 1, arbitrary: pick.map((index): Edit => ({ kind: 'duplicate', pick: index })) },
  {
    weight: 1,
    arbitrary: fc
      .tuple(pick, fc.boolean())
      .map(([index, up]): Edit => ({ kind: 'move', pick: index, up })),
  },
  {
    weight: 2,
    arbitrary: fc
      .tuple(pick, seriesType)
      .map(([index, type]): Edit => ({ kind: 'type', pick: index, type })),
  },
  {
    weight: 2,
    arbitrary: fc
      .tuple(pick, fc.nat({ max: 3 }))
      .map(([index, target]): Edit => ({ kind: 'pane', pick: index, target })),
  },
  {
    weight: 2,
    arbitrary: fc
      .tuple(pick, fc.constantFrom('right', 'left', 'overlay', 'other', undefined))
      .map(([index, scale]): Edit => ({ kind: 'priceScale', pick: index, scale })),
  },
  {
    weight: 1,
    arbitrary: fc
      .tuple(pick, fc.option(fc.constantFrom(0.5, 1, 2, 3.5), { nil: undefined }))
      .map(([index, value]): Edit => ({ kind: 'stretch', pick: index, value })),
  },
  { weight: 1, arbitrary: pick.map((index): Edit => ({ kind: 'removePane', pick: index })) },
  {
    weight: 1,
    arbitrary: fc
      .tuple(pick, fc.boolean(), fc.option(fc.constantFrom(...COLORS), { nil: undefined }))
      .map(([index, up, value]): Edit => ({ kind: 'volumeColor', pick: index, up, value })),
  },
);

/** Builds up some structure first, so more runs edit several series and panes. */
const setup: fc.Arbitrary<Edit[]> = fc.array(
  fc.oneof(
    seriesType.map((type): Edit => ({ kind: 'addSeries', type })),
    fc.boolean().map((overlay): Edit => ({ kind: 'addVolume', overlay })),
    fc
      .tuple(pick, fc.nat({ max: 3 }))
      .map(([index, target]): Edit => ({ kind: 'pane', pick: index, target })),
    fc
      .tuple(pick, fc.constantFrom('left', 'overlay', 'other'))
      .map(([index, scale]): Edit => ({ kind: 'priceScale', pick: index, scale })),
  ),
  { maxLength: 4 },
);

function nth<T>(items: readonly T[], index: number): T | undefined {
  return items.length === 0 ? undefined : items[index % items.length];
}

/** Applies one edit through the store actions, the way the UI does. */
function applyEdit(store: StudioStore, step: Edit): void {
  const state = store.getState();
  const { config } = state;
  const series = 'pick' in step ? nth(config.series, step.pick) : undefined;
  const set = (scope: Parameters<typeof state.setOption>[0], path: string, value: unknown) => {
    if (value === undefined) state.resetOption(scope, path);
    else state.setOption(scope, path, value);
  };
  switch (step.kind) {
    case 'chart':
      set({ kind: 'chart' }, step.path, step.value);
      return;
    case 'series': {
      // Edits only apply to series types that have the option.
      const metaPath = step.path.startsWith('priceFormat.') ? 'priceFormat' : step.path;
      const applies = SERIES_OPTIONS.some(
        (meta) => meta.path === metaPath && series && meta.types.includes(series.type),
      );
      if (series && applies) set({ kind: 'series', seriesId: series.id }, step.path, step.value);
      return;
    }
    case 'scale': {
      const scaleId = series?.options.priceScaleId;
      if (series && scaleId && scaleId !== 'left' && scaleId !== 'right') {
        set({ kind: 'priceScale', paneId: series.paneId, scaleId }, step.path, step.value);
      }
      return;
    }
    case 'addSeries':
      state.addSeries(step.type);
      return;
    case 'addVolume':
      state.addVolume(step.overlay ? 'overlay' : 'pane');
      return;
    case 'remove':
      if (series) state.removeSeries(series.id);
      return;
    case 'duplicate':
      if (series) state.duplicateSeries(series.id);
      return;
    case 'move':
      if (series) state.moveSeries(series.id, step.up ? -1 : 1);
      return;
    case 'type':
      if (series) state.setSeriesType(series.id, step.type);
      return;
    case 'pane': {
      const target = config.panes[step.target]?.id ?? NEW_PANE;
      if (series) state.setSeriesPane(series.id, target);
      return;
    }
    case 'priceScale':
      if (series) set({ kind: 'series', seriesId: series.id }, 'priceScaleId', step.scale);
      return;
    case 'stretch': {
      const pane = nth(config.panes, step.pick);
      if (pane) state.setPaneStretch(pane.id, step.value);
      return;
    }
    case 'removePane': {
      const pane = nth(config.panes, step.pick);
      if (pane) state.removePane(pane.id);
      return;
    }
    case 'volumeColor': {
      const source = series ? config.dataSources[series.dataSourceId] : undefined;
      if (series && source?.kind === 'derived') {
        state.setVolumeColor(series.dataSourceId, step.up ? 'upColor' : 'downColor', step.value);
      }
      return;
    }
  }
}

function container(): HTMLDivElement {
  const element = document.createElement('div');
  element.style.cssText = 'width:600px;height:400px';
  document.body.append(element);
  return element;
}

function show(controller: ChartController, config: StudioConfig): void {
  const plan = buildPlan(config);
  controller.apply(
    plan,
    seriesDataFor(plan, () => candles),
  );
}

function freshSnapshot(config: StudioConfig) {
  const element = container();
  const fresh = new ChartController(defaults);
  fresh.mount(element);
  show(fresh, config);
  const snapshot = fresh.snapshot();
  fresh.destroy();
  element.remove();
  return snapshot;
}

const element = container();
afterAll(() => {
  element.remove();
});

describe('incremental edits', () => {
  it('leave the preview exactly as a fresh mount of the final config would be', () => {
    fc.assert(
      fc.property(setup, fc.array(edit, { minLength: 1, maxLength: 15 }), (start, more) => {
        const edits = [...start, ...more];
        const store = createStudioStore(defaults, createInitialConfig());
        const controller = new ChartController(defaults);
        controller.mount(element);
        try {
          show(controller, store.getState().config);
          for (const step of edits) {
            applyEdit(store, step);
            show(controller, store.getState().config);
          }
          expect(controller.snapshot()).toEqual(freshSnapshot(store.getState().config));
        } finally {
          controller.destroy();
        }
      }),
      // More with VITE_PROPERTY_RUNS=5000 when changing the controller.
      { numRuns: Number(import.meta.env.VITE_PROPERTY_RUNS ?? 300) },
    );
  });
});
