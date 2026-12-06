import fc from 'fast-check';
import type { UTCTimestamp } from 'lightweight-charts';
import { afterAll, describe, expect, it } from 'vitest';

import { readRuntimeDefaults } from '../../src/config/defaults.ts';
import { createInitialConfig } from '../../src/config/initialConfig.ts';
import { buildPlan } from '../../src/config/plan.ts';
import type { StudioConfig } from '../../src/config/types.ts';
import { ChartController, type SeriesDataMap } from '../../src/preview/ChartController.ts';
import { enumMembers } from '../../src/registry/enums.ts';
import { CHART_OPTIONS, type OptionMeta } from '../../src/registry/index.ts';
import { createStudioStore } from '../../src/state/studioStore.ts';

const defaults = readRuntimeDefaults();

const candles = Array.from({ length: 60 }, (_, i) => ({
  time: (1_700_000_000 + i * 3600) as UTCTimestamp,
  open: 100 + i,
  high: 110 + i,
  low: 90 + i,
  close: 104 + i,
}));
const data: SeriesDataMap = new Map([['candles', candles]]);

const COLORS = [
  '#123456',
  '#abc',
  'rgba(10, 20, 30, 0.5)',
  'red',
  'hsl(200, 50%, 40%)',
  '#ff000080',
];

/** Values a user could set through the option's control. */
function valueFor(meta: OptionMeta): fc.Arbitrary<unknown> {
  const spec = meta.control;
  switch (spec.kind) {
    case 'color':
      return fc.constantFrom(...COLORS);
    case 'toggle':
      return fc.boolean();
    case 'enum':
      return fc.constantFrom(...enumMembers(spec.enum).map((member) => member.value));
    case 'select':
      return fc.constantFrom(...spec.options);
    case 'number': {
      const steps = Math.round((spec.max - spec.min) / spec.step);
      return fc
        .integer({ min: 0, max: steps })
        .map((index) => Number((spec.min + index * spec.step).toFixed(4)));
    }
    case 'text':
      return fc.constantFrom(...(spec.suggestions ?? ['text']));
    case 'background':
      return fc.oneof(
        fc.constantFrom(...COLORS).map((color) => ({ type: 'solid', color })),
        fc
          .tuple(fc.constantFrom(...COLORS), fc.constantFrom(...COLORS))
          .map(([topColor, bottomColor]) => ({ type: 'gradient', topColor, bottomColor })),
      );
  }
}

type Edit = { kind: 'set'; path: string; value: unknown } | { kind: 'reset'; path: string };

const edit: fc.Arbitrary<Edit> = fc.oneof(
  {
    weight: 4,
    arbitrary: fc.oneof(
      ...CHART_OPTIONS.map((meta) =>
        valueFor(meta).map((value): Edit => ({ kind: 'set', path: meta.path, value })),
      ),
    ),
  },
  {
    weight: 1,
    arbitrary: fc.constantFrom(
      ...CHART_OPTIONS.map((meta): Edit => ({ kind: 'reset', path: meta.path })),
    ),
  },
);

function container(): HTMLDivElement {
  const element = document.createElement('div');
  element.style.cssText = 'width:600px;height:400px';
  document.body.append(element);
  return element;
}

function freshSnapshot(config: StudioConfig) {
  const element = container();
  const fresh = new ChartController(defaults);
  fresh.mount(element);
  fresh.apply(buildPlan(config), data);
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
      fc.property(fc.array(edit, { minLength: 1, maxLength: 12 }), (edits) => {
        const store = createStudioStore(defaults, createInitialConfig());
        const controller = new ChartController(defaults);
        controller.mount(element);
        try {
          controller.apply(buildPlan(store.getState().config), data);
          for (const step of edits) {
            if (step.kind === 'set') store.getState().setChartOption(step.path, step.value);
            else store.getState().resetChartOption(step.path);
            controller.apply(buildPlan(store.getState().config), data);
          }
          expect(controller.snapshot()).toEqual(freshSnapshot(store.getState().config));
        } finally {
          controller.destroy();
        }
      }),
      { numRuns: 100 },
    );
  });
});
