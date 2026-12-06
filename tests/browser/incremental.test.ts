import fc from 'fast-check';
import type { UTCTimestamp } from 'lightweight-charts';
import { afterAll, describe, expect, it } from 'vitest';

import { readRuntimeDefaults } from '../../src/config/defaults.ts';
import { createInitialConfig } from '../../src/config/initialConfig.ts';
import { buildPlan } from '../../src/config/plan.ts';
import type { StudioConfig } from '../../src/config/types.ts';
import type { Candle } from '../../src/data/types.ts';
import { seriesDataFor } from '../../src/data/seriesData.ts';
import { ChartController } from '../../src/preview/ChartController.ts';
import { createStudioStore } from '../../src/state/studioStore.ts';
import { applyEdit, edit, setup } from '../support/edits.ts';

const defaults = readRuntimeDefaults();

const candles: Candle[] = Array.from({ length: 60 }, (_, i) => ({
  time: (1_700_000_000 + i * 3600) as UTCTimestamp,
  open: 100 + i,
  high: 110 + i,
  low: 90 + i,
  close: i % 3 === 0 ? 95 + i : 104 + i,
  volume: 1000 + ((i * 37) % 500),
}));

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
