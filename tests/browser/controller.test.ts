import type { UTCTimestamp } from 'lightweight-charts';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { readRuntimeDefaults } from '../../src/config/defaults.ts';
import { createInitialConfig } from '../../src/config/initialConfig.ts';
import { buildPlan } from '../../src/config/plan.ts';
import type { ChartOptionsPatch, StudioConfig } from '../../src/config/types.ts';
import { ChartController, type SeriesDataMap } from '../../src/preview/ChartController.ts';

const defaults = readRuntimeDefaults();

const candles = Array.from({ length: 50 }, (_, i) => ({
  time: (1700000000 + i * 3600) as UTCTimestamp,
  open: 100 + i,
  high: 110 + i,
  low: 90 + i,
  close: 105 + i,
}));
const data: SeriesDataMap = new Map([['candles', candles]]);

function withChart(config: StudioConfig, chart: ChartOptionsPatch): StudioConfig {
  return { ...config, chart };
}

let container: HTMLDivElement;
let controller: ChartController;

beforeEach(() => {
  container = document.createElement('div');
  container.style.cssText = 'width:600px;height:400px';
  document.body.append(container);
  controller = new ChartController(defaults);
  controller.mount(container);
});

afterEach(() => {
  controller.destroy();
  container.remove();
});

/** The state a freshly mounted controller shows for `config`. */
function freshSnapshot(config: StudioConfig) {
  const other = document.createElement('div');
  other.style.cssText = 'width:600px;height:400px';
  document.body.append(other);
  const fresh = new ChartController(defaults);
  fresh.mount(other);
  fresh.apply(buildPlan(config), data);
  const snapshot = fresh.snapshot();
  fresh.destroy();
  other.remove();
  return snapshot;
}

const P3: ChartOptionsPatch = { layout: { colorSpace: 'display-p3' } };

async function frames(count = 3): Promise<void> {
  for (let i = 0; i < count; i += 1) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
}

/** `length` hourly bars for the initial config's series, in a new array each time. */
function barsData(length: number): SeriesDataMap {
  const bars = Array.from({ length }, (_, i) => ({
    time: (1_700_000_000 + i * 3600) as UTCTimestamp,
    open: 100,
    high: 110,
    low: 90,
    close: 105,
  }));
  return new Map([['candles', bars]]);
}

function visibleRange() {
  return controller.getChart()?.timeScale().getVisibleLogicalRange();
}

function scrollTo(position: number): void {
  controller.getChart()?.timeScale().scrollToPosition(position, false);
}

/** The visible range a freshly mounted controller opens on. */
async function freshRange(plan: ReturnType<typeof buildPlan>, series: SeriesDataMap) {
  const other = document.createElement('div');
  other.style.cssText = 'width:600px;height:400px';
  document.body.append(other);
  const fresh = new ChartController(defaults);
  fresh.mount(other);
  fresh.apply(plan, series);
  await frames();
  const range = fresh.getChart()?.timeScale().getVisibleLogicalRange();
  fresh.destroy();
  other.remove();
  return range;
}

describe('ChartController', () => {
  it('builds the chart and series on first apply', () => {
    const plan = buildPlan(createInitialConfig());
    controller.apply(plan, data);
    expect(controller.isShowing(plan)).toBe(true);
    const snapshot = controller.snapshot();
    expect(snapshot?.panes[0]?.series[0]?.type).toBe('Candlestick');
    expect(snapshot?.panes[0]?.series[0]?.data).toHaveLength(50);
  });

  it('keeps the same chart instance for in-place option changes', () => {
    const base = createInitialConfig();
    controller.apply(buildPlan(base), data);
    const chart = controller.getChart();
    const changed = withChart(base, { ...base.chart, layout: { textColor: '#ff0000' } });
    controller.apply(buildPlan(changed), data);
    expect(controller.getChart()).toBe(chart);
    expect(chart?.options().layout.textColor).toBe('#ff0000');
  });

  it('resets removed options to their defaults', () => {
    const base = createInitialConfig();
    controller.apply(buildPlan(withChart(base, { grid: { vertLines: { color: 'red' } } })), data);
    controller.apply(buildPlan(base), data);
    expect(controller.snapshot()).toEqual(freshSnapshot(base));
  });

  it('rebuilds when a removed option has an undefined default', () => {
    const base = createInitialConfig();
    controller.apply(buildPlan(withChart(base, { timeScale: { rightOffsetPixels: 40 } })), data);
    const chart = controller.getChart();
    controller.apply(buildPlan(base), data);
    expect(controller.getChart()).not.toBe(chart);
    expect(controller.getChart()?.options().timeScale.rightOffsetPixels).toBeUndefined();
    expect(controller.snapshot()).toEqual(freshSnapshot(base));
  });

  it('rebuilds for creation-only options', () => {
    const base = createInitialConfig();
    controller.apply(buildPlan(base), data);
    const chart = controller.getChart();
    controller.apply(buildPlan(withChart(base, { layout: { colorSpace: 'display-p3' } })), data);
    expect(controller.getChart()).not.toBe(chart);
  });

  it('replaces a series when its type changes', () => {
    const base = createInitialConfig();
    controller.apply(buildPlan(base), data);
    const series = base.series[0];
    if (!series) throw new Error('fixture');
    const asLine: StudioConfig = {
      ...base,
      series: [{ ...series, type: 'Line', options: { color: '#123456' } }],
    };
    const lineData: SeriesDataMap = new Map([
      ['candles', candles.map((c) => ({ time: c.time, value: c.close }))],
    ]);
    controller.apply(buildPlan(asLine), lineData);
    const snapshot = controller.snapshot();
    expect(snapshot?.panes[0]?.series[0]?.type).toBe('Line');
    expect(snapshot?.panes[0]?.series[0]?.options).toMatchObject({ color: '#123456' });
  });

  it('leaves pane sizes at the library defaults unless the config sets them', () => {
    const config = createInitialConfig();
    controller.apply(buildPlan(config), data);
    const pane = () => controller.getChart()?.panes()[0];
    expect(pane()?.getStretchFactor()).toBe(defaults.panes.mainStretchFactor);

    const stretched = { ...config, panes: [{ id: 'main', stretchFactor: 5 }] };
    controller.apply(buildPlan(stretched), data);
    expect(pane()?.getStretchFactor()).toBe(5);

    controller.apply(buildPlan(config), data);
    expect(pane()?.getStretchFactor()).toBe(defaults.panes.mainStretchFactor);
  });

  it('opens on the latest bars when the data changes, like a fresh chart', async () => {
    const plan = buildPlan(createInitialConfig());
    controller.apply(plan, barsData(400));
    await frames();
    scrollTo(-300);
    await frames();

    // In place: same plan, new data.
    const short = barsData(40);
    controller.apply(plan, short);
    await frames();
    expect(visibleRange()).toEqual(await freshRange(plan, short));

    // Through a rebuild (a creation-only option changed) with new data.
    scrollTo(-20);
    await frames();
    const rebuilt = buildPlan(withChart(createInitialConfig(), P3));
    const long = barsData(400);
    controller.apply(rebuilt, long);
    await frames();
    expect(visibleRange()).toEqual(await freshRange(rebuilt, long));
  });

  it('opens on the latest bars when new data arrives after a loading pause', async () => {
    const plan = buildPlan(createInitialConfig());
    controller.apply(plan, barsData(400));
    await frames();
    scrollTo(-300);
    await frames();

    // In place: the old bars stay up while the new ones load.
    controller.apply(plan, new Map());
    await frames();
    expect(controller.snapshot()?.panes[0]?.series[0]?.data).toHaveLength(400);
    expect(controller.isShowing(plan)).toBe(false);
    const short = barsData(40);
    controller.apply(plan, short);
    await frames();
    expect(controller.isShowing(plan)).toBe(true);
    expect(visibleRange()).toEqual(await freshRange(plan, short));

    // Through a rebuild that happens while the new data loads.
    scrollTo(-20);
    await frames();
    const rebuilt = buildPlan(withChart(createInitialConfig(), P3));
    controller.apply(rebuilt, new Map());
    await frames();
    const long = barsData(400);
    controller.apply(rebuilt, long);
    await frames();
    expect(visibleRange()).toEqual(await freshRange(rebuilt, long));
  });

  it('keeps the zoom and scroll while the bars stay the same', async () => {
    const plan = buildPlan(createInitialConfig());
    controller.apply(plan, barsData(400));
    await frames();
    scrollTo(-120);
    await frames();
    const scrolled = visibleRange();

    // New arrays with the same bars, as when volume colors change.
    controller.apply(plan, barsData(400));
    await frames();
    expect(visibleRange()).toEqual(scrolled);

    // Through a rebuild.
    controller.apply(buildPlan(withChart(createInitialConfig(), P3)), barsData(400));
    await frames();
    expect(visibleRange()).toEqual(scrolled);
  });
});
