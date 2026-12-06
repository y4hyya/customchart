import { beforeAll, describe, expect, it } from 'vitest';

import { readRuntimeDefaults, type RuntimeDefaults } from '../../src/config/defaults.ts';
import { createInitialConfig } from '../../src/config/initialConfig.ts';
import { normalizeConfig } from '../../src/config/normalizeConfig.ts';
import type { StudioConfig } from '../../src/config/types.ts';
import { createStudioStore } from '../../src/state/studioStore.ts';

const fixtures = import.meta.glob<StudioConfig>('../fixtures/configs/*.json', {
  eager: true,
  import: 'default',
});

let defaults: RuntimeDefaults;

beforeAll(() => {
  defaults = readRuntimeDefaults();
});

describe('studio store', () => {
  it('stores only values that differ from the defaults', () => {
    const store = createStudioStore(defaults, createInitialConfig());
    const { setChartOption } = store.getState();

    setChartOption('layout.textColor', '#ff0000');
    expect(store.getState().config.chart).toEqual({
      layout: { textColor: '#ff0000' },
      timeScale: { timeVisible: true },
    });

    setChartOption('layout.textColor', defaults.chart.layout.textColor);
    expect(store.getState().config.chart).toEqual({ timeScale: { timeVisible: true } });
  });

  it('resets an option and drops the objects it leaves empty', () => {
    const store = createStudioStore(defaults, createInitialConfig());
    store.getState().setChartOption('grid.vertLines.color', 'red');
    store.getState().resetChartOption('grid.vertLines.color');
    expect(store.getState().config.chart).not.toHaveProperty('grid');
  });

  it('normalizes configs it loads', () => {
    const store = createStudioStore(defaults, createInitialConfig());
    const config = createInitialConfig();
    config.chart = { crosshair: { mode: defaults.chart.crosshair.mode }, layout: { fontSize: 14 } };
    store.getState().loadConfig(config);
    expect(store.getState().config.chart).toEqual({ layout: { fontSize: 14 } });
  });

  it('refuses margins the library would throw on', () => {
    const store = createStudioStore(defaults, createInitialConfig());
    store.getState().setChartOption('rightPriceScale.scaleMargins.top', 0.5);
    store.getState().setChartOption('rightPriceScale.scaleMargins.bottom', 0.6);
    expect(store.getState().config.chart.rightPriceScale?.scaleMargins).toEqual({ top: 0.5 });
  });

  it('keeps unchanged parts of the config by reference', () => {
    const store = createStudioStore(defaults, createInitialConfig());
    const before = store.getState().config;
    store.getState().setChartOption('layout.textColor', 'red');
    const after = store.getState().config;
    expect(after).not.toBe(before);
    expect(after.series).toBe(before.series);
    expect(after.dataSources).toBe(before.dataSources);
  });
});

describe('round-trip fixtures', () => {
  it.each(Object.entries(fixtures))('%s holds only non-default values', (_file, config) => {
    expect(normalizeConfig(defaults, config)).toEqual(config);
  });
});
