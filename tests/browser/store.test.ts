import { beforeAll, describe, expect, it } from 'vitest';

import { readRuntimeDefaults, type RuntimeDefaults } from '../../src/config/defaults.ts';
import { createInitialConfig } from '../../src/config/initialConfig.ts';
import { normalizeConfig } from '../../src/config/normalizeConfig.ts';
import { LOOKS } from '../../src/presets/index.ts';
import type { SeriesConfig, StudioConfig } from '../../src/config/types.ts';
import {
  createStudioStore,
  NEW_PANE,
  VOLUME_OVERLAY_MARGINS,
  type StudioStore,
} from '../../src/state/studioStore.ts';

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

function newStore(): StudioStore {
  return createStudioStore(defaults, createInitialConfig());
}

function seriesOf(store: StudioStore, id: string): SeriesConfig | undefined {
  return store.getState().config.series.find((series) => series.id === id);
}

const ids = (store: StudioStore) => store.getState().config.series.map((series) => series.id);
const paneIds = (store: StudioStore) => store.getState().config.panes.map((pane) => pane.id);

describe('series and panes', () => {
  it('adds series to the main pane, reading the Binance candles', () => {
    const store = newStore();
    const first = store.getState().addSeries('Line');
    const second = store.getState().addSeries('Line', { color: '#123456' });
    expect([first, second]).toEqual(['line', 'line-2']);
    expect(seriesOf(store, second)).toEqual({
      id: 'line-2',
      type: 'Line',
      paneId: 'main',
      dataSourceId: 'btcusdt',
      options: { color: '#123456' },
      markers: [],
      priceLines: [],
    });
  });

  it('adds volume as an overlay in the bottom of the main pane', () => {
    const store = newStore();
    const id = store.getState().addVolume('overlay');
    const { config } = store.getState();
    expect(seriesOf(store, id)).toMatchObject({
      type: 'Histogram',
      paneId: 'main',
      dataSourceId: 'volume',
      options: { priceFormat: { type: 'volume' }, priceScaleId: 'volume' },
    });
    expect(config.dataSources.volume).toEqual({
      kind: 'derived',
      from: 'btcusdt',
      transform: 'volumeHistogram',
    });
    expect(config.panes).toEqual([
      { id: 'main', priceScales: { volume: { scaleMargins: VOLUME_OVERLAY_MARGINS } } },
    ]);

    // A second overlay gets its own source and scale.
    const other = store.getState().addVolume('overlay');
    expect(seriesOf(store, other)).toMatchObject({
      dataSourceId: 'volume-2',
      options: { priceScaleId: 'volume-2' },
    });
  });

  it('adds volume in a pane of its own', () => {
    const store = newStore();
    const id = store.getState().addVolume('pane');
    expect(paneIds(store)).toEqual(['main', 'pane']);
    expect(seriesOf(store, id)).toMatchObject({
      paneId: 'pane',
      options: { priceFormat: { type: 'volume' } },
    });
    expect(seriesOf(store, id)?.options).not.toHaveProperty('priceScaleId');
  });

  it('duplicates a series right after the original', () => {
    const store = newStore();
    store.getState().addSeries('Line');
    store.getState().setOption({ kind: 'series', seriesId: 'candles' }, 'upColor', '#00ff00');
    const copy = store.getState().duplicateSeries('candles');
    expect(copy).toBe('candlestick');
    expect(ids(store)).toEqual(['candles', 'candlestick', 'line']);
    expect(seriesOf(store, 'candlestick')?.options).toEqual({ upColor: '#00ff00' });
    expect(store.getState().duplicateSeries('missing')).toBeUndefined();

    const volume = store.getState().addVolume('pane');
    expect(store.getState().duplicateSeries(volume)).toBe('volume-2');
  });

  it('removes a series with the pane and derived source it leaves unused', () => {
    const store = newStore();
    const volume = store.getState().addVolume('pane');
    store.getState().removeSeries(volume);
    const { config } = store.getState();
    expect(paneIds(store)).toEqual(['main']);
    expect(Object.keys(config.dataSources)).toEqual(['btcusdt']);
  });

  it('moves a series past the next series of the same pane only', () => {
    const store = newStore();
    store.getState().addSeries('Line');
    const area = store.getState().addSeries('Area');
    store.getState().setSeriesPane('line', NEW_PANE);
    expect(ids(store)).toEqual(['candles', 'line', 'area']);

    store.getState().moveSeries(area, -1);
    expect(ids(store)).toEqual(['area', 'line', 'candles']);
    // Already first in its pane.
    store.getState().moveSeries(area, -1);
    expect(ids(store)).toEqual(['area', 'line', 'candles']);
  });

  it('changes the type, keeping the options both types have', () => {
    const store = newStore();
    const line = store.getState().addSeries('Line', {
      color: '#123456',
      lineWidth: 2,
      title: 'Close',
      priceScaleId: 'left',
    });
    store.getState().setSeriesType(line, 'Area');
    expect(seriesOf(store, line)).toMatchObject({
      type: 'Area',
      options: { lineWidth: 2, title: 'Close', priceScaleId: 'left' },
    });
    expect(seriesOf(store, line)?.options).not.toHaveProperty('color');
  });

  it('moves volume bars back to the candles when they become an OHLC type', () => {
    const store = newStore();
    const volume = store.getState().addVolume('overlay');
    store.getState().setSeriesType(volume, 'Bar');
    expect(seriesOf(store, volume)).toMatchObject({ type: 'Bar', dataSourceId: 'btcusdt' });
    expect(store.getState().config.dataSources).not.toHaveProperty('volume');
  });

  it('moves a series to a new pane and drops the pane it leaves empty', () => {
    const store = newStore();
    const line = store.getState().addSeries('Line');
    store.getState().setSeriesPane(line, NEW_PANE);
    expect(paneIds(store)).toEqual(['main', 'pane']);
    store.getState().setSeriesPane(line, 'main');
    expect(paneIds(store)).toEqual(['main']);
    expect(seriesOf(store, line)?.paneId).toBe('main');
  });

  it("carries an overlay scale's settings to the new pane when no other series uses it", () => {
    const store = newStore();
    const volume = store.getState().addVolume('overlay');
    store.getState().setSeriesPane(volume, NEW_PANE);
    const { panes } = store.getState().config;
    expect(panes).toEqual([
      { id: 'main' },
      { id: 'pane', priceScales: { volume: { scaleMargins: VOLUME_OVERLAY_MARGINS } } },
    ]);

    // A scale that another series still uses keeps its settings where it is.
    const shared = store.getState().duplicateSeries(volume);
    if (!shared) throw new Error('duplicate');
    store.getState().setSeriesPane(shared, 'main');
    expect(store.getState().config.panes[0]).toEqual({ id: 'main' });
  });

  it('removes a pane with its series, but never the last pane', () => {
    const store = newStore();
    const volume = store.getState().addVolume('pane');
    store.getState().removePane('pane');
    expect(paneIds(store)).toEqual(['main']);
    expect(seriesOf(store, volume)).toBeUndefined();
    store.getState().removePane('main');
    expect(paneIds(store)).toEqual(['main']);
    expect(ids(store)).toEqual(['candles']);
  });

  it('stores pane heights only when they differ from the library default', () => {
    const store = newStore();
    store.getState().addVolume('pane');
    store.getState().setPaneStretch('pane', 0.5);
    store.getState().setPaneStretch('main', defaults.panes.mainStretchFactor);
    expect(store.getState().config.panes).toEqual([
      { id: 'main' },
      { id: 'pane', stretchFactor: 0.5 },
    ]);
    store.getState().setPaneStretch('pane', undefined);
    expect(store.getState().config.panes[1]).toEqual({ id: 'pane' });
  });

  it('stores volume colors only when they differ from the defaults', () => {
    const store = newStore();
    store.getState().addVolume('pane');
    store.getState().setVolumeColor('volume', 'upColor', '#00ff00');
    store.getState().setVolumeColor('volume', 'downColor', 'rgba(239, 83, 80, 0.5)');
    expect(store.getState().config.dataSources.volume).toEqual({
      kind: 'derived',
      from: 'btcusdt',
      transform: 'volumeHistogram',
      upColor: '#00ff00',
    });
    store.getState().setVolumeColor('volume', 'upColor', undefined);
    expect(store.getState().config.dataSources.volume).not.toHaveProperty('upColor');
  });

  it('refuses overlay margins the library would throw on', () => {
    const store = newStore();
    store.getState().addVolume('overlay');
    const scale = { kind: 'priceScale', paneId: 'main', scaleId: 'volume' } as const;
    store.getState().setOption(scale, 'scaleMargins.bottom', 0.3);
    expect(store.getState().config.panes[0]?.priceScales?.volume?.scaleMargins).toEqual(
      VOLUME_OVERLAY_MARGINS,
    );
    store.getState().setOption(scale, 'scaleMargins.top', 0.5);
    expect(store.getState().config.panes[0]?.priceScales?.volume?.scaleMargins).toEqual({
      top: 0.5,
      bottom: 0,
    });
  });

  it('resets options, sizes and colors but keeps series, panes and price scale choices', () => {
    const store = newStore();
    const volume = store.getState().addVolume('overlay');
    store.getState().addVolume('pane');
    store.getState().setPaneStretch('pane', 3);
    store.getState().setVolumeColor('volume', 'upColor', '#00ff00');
    store.getState().setChartOption('layout.textColor', 'red');
    const structure = { series: ids(store), panes: paneIds(store) };

    store.getState().resetSeriesAndPanes();
    expect(store.getState().config.chart.layout?.textColor).toBe('red');
    expect({ series: ids(store), panes: paneIds(store) }).toEqual(structure);
    expect(seriesOf(store, volume)?.options).toEqual({ priceScaleId: 'volume' });
    expect(store.getState().config.panes).toEqual([{ id: 'main' }, { id: 'pane' }]);
    expect(store.getState().config.dataSources.volume).not.toHaveProperty('upColor');

    store.getState().resetAll();
    expect(store.getState().config.chart).toEqual({});
    expect({ series: ids(store), panes: paneIds(store) }).toEqual(structure);
  });
});

describe('round-trip fixtures', () => {
  it.each(Object.entries(fixtures))('%s holds only non-default values', (_file, config) => {
    expect(normalizeConfig(defaults, config)).toEqual(config);
  });
});

describe('annotations, formatters and the data window', () => {
  const store = (): StudioStore => createStudioStore(defaults, createInitialConfig());
  const candles = (state: StudioStore) => state.getState().config.series[0];

  it('keeps markers in time order and drops the ones the library would throw on', () => {
    const studio = store();
    const ids = studio.getState().addMarkers('candles', [
      { time: 300, position: 'aboveBar', shape: 'arrowDown', color: 'red', text: 'Sell' },
      { time: 100, position: 'belowBar', shape: 'arrowUp', color: 'green', size: 1 },
      // A price position without a price.
      { time: 200, position: 'atPriceTop', shape: 'circle', color: 'blue' },
    ]);
    expect(ids).toEqual(['m1', 'm2', 'm3']);
    expect(candles(studio)?.markers).toEqual([
      { id: 'm2', time: 100, position: 'belowBar', shape: 'arrowUp', color: 'green' },
      { id: 'm1', time: 300, position: 'aboveBar', shape: 'arrowDown', color: 'red', text: 'Sell' },
    ]);
    studio.getState().updateMarker('candles', 'm1', { position: 'atPriceMiddle', price: 42 });
    expect(candles(studio)?.markers[1]).toMatchObject({ position: 'atPriceMiddle', price: 42 });
    studio.getState().setMarkersOption('candles', 'zOrder', 'top');
    studio.getState().setMarkersOption('candles', 'autoScale', true);
    expect(candles(studio)?.markersOptions).toEqual({ zOrder: 'top' });
    studio.getState().removeMarker('candles', 'm2');
    expect(candles(studio)?.markers.map((marker) => marker.id)).toEqual(['m1']);
  });

  it('stores price line options that differ from the runtime defaults', () => {
    const studio = store();
    const id = studio.getState().addPriceLine('candles', {
      price: 100,
      color: defaults.priceLine.color,
      title: 'Target',
    });
    expect(id).toBe('line1');
    expect(candles(studio)?.priceLines).toEqual([{ id: 'line1', price: 100, title: 'Target' }]);
    const scope = { kind: 'priceLine', seriesId: 'candles', lineId: 'line1' } as const;
    studio.getState().setOption(scope, 'lineWidth', 3);
    studio.getState().setOption(scope, 'lineStyle', defaults.priceLine.lineStyle);
    studio.getState().resetOption(scope, 'title');
    expect(candles(studio)?.priceLines).toEqual([{ id: 'line1', price: 100, lineWidth: 3 }]);
    // The price can't be reset: every price line has one.
    studio.getState().setPriceLineOption('candles', 'line1', 'price', undefined);
    expect(candles(studio)?.priceLines[0]?.price).toBe(100);
    expect(studio.getState().addPriceLine('candles', { price: 1 })).toBe('line2');
  });

  it('keeps watermarks with lines on panes that have series', () => {
    const studio = store();
    studio
      .getState()
      .setWatermark('main', { visible: true, lines: [{ text: 'BTC', fontSize: 48 }] });
    expect(studio.getState().config.panes[0]?.watermark).toEqual({ lines: [{ text: 'BTC' }] });
    const line = { kind: 'watermarkLine', paneId: 'main', index: 0 } as const;
    studio.getState().setOption(line, 'fontSize', 64);
    studio.getState().setOption({ kind: 'watermark', paneId: 'main' }, 'vertAlign', 'top');
    expect(studio.getState().config.panes[0]?.watermark).toEqual({
      vertAlign: 'top',
      lines: [{ text: 'BTC', fontSize: 64 }],
    });
    studio.getState().setWatermark('main', { lines: [] });
    expect(studio.getState().config.panes[0]?.watermark).toBeUndefined();
    // Without series, the pane (and its watermark) can't be drawn.
    studio.getState().setWatermark('main', { lines: [{ text: 'BTC' }] });
    studio.getState().removeSeries('candles');
    expect(studio.getState().config.panes[0]?.watermark).toBeUndefined();
  });

  it('clears every annotation, or every watermark, in one change (one undo step)', () => {
    const studio = store();
    studio
      .getState()
      .addMarkers('candles', [{ time: 1, position: 'inBar', shape: 'square', color: 'red' }]);
    studio.getState().addPriceLine('candles', { price: 1 });
    studio.getState().setWatermark('main', { lines: [{ text: 'BTC' }] });
    let changes = 0;
    const unsubscribe = studio.subscribe(() => {
      changes += 1;
    });
    studio.getState().clearAnnotations();
    expect(changes).toBe(1);
    studio.getState().clearWatermarks();
    expect(changes).toBe(2);
    unsubscribe();
    expect(candles(studio)).toMatchObject({ markers: [], priceLines: [] });
    expect(studio.getState().config.panes[0]?.watermark).toBeUndefined();
  });

  it('makes opening a config and applying a look undo steps of their own', () => {
    const studio = store();
    const undo = () => {
      studio.temporal.getState().undo();
    };
    const dark = LOOKS.find((look) => look.id === 'classic-dark');
    if (!dark) throw new Error('No Classic Dark look');
    // All within a few milliseconds, which would make one undo step of plain edits.
    studio.getState().setChartOption('layout.fontSize', 14);
    const edited = studio.getState().config;
    studio.getState().loadConfig({ ...edited, chart: { layout: { fontSize: 18 } } });
    const opened = studio.getState().config;
    studio.getState().applyLook(dark);
    const looked = studio.getState().config;
    studio.getState().setChartOption('layout.fontSize', 15);

    undo();
    expect(studio.getState().config).toEqual(looked);
    undo();
    expect(studio.getState().config).toEqual(opened);
    undo();
    expect(studio.getState().config).toEqual(edited);
  });

  it('keeps the candle window within what Binance serves', () => {
    const studio = store();
    studio.getState().setDataWindow('btcusdt', { limit: 5000.4, interval: '4h', endTime: 123 });
    expect(studio.getState().config.dataSources.btcusdt).toEqual({
      kind: 'binance',
      symbol: 'BTCUSDT',
      interval: '4h',
      limit: 1000,
      endTime: 123,
    });
    studio.getState().setDataWindow('btcusdt', { limit: 0, endTime: undefined });
    expect(studio.getState().config.dataSources.btcusdt).toEqual({
      kind: 'binance',
      symbol: 'BTCUSDT',
      interval: '4h',
      limit: 1,
    });
  });

  it('keeps valid formatter presets, and a locale the user set', () => {
    const studio = store();
    const { setChartOption } = studio.getState();
    setChartOption('localization.priceFormatter', { preset: 'compact', decimals: 1 });
    setChartOption('localization.timeFormatter', { preset: 'nope' });
    // The browser's own language stays when set explicitly, so the export formats the same anywhere.
    setChartOption('localization.locale', defaults.chart.localization.locale);
    expect(studio.getState().config.chart.localization).toEqual({
      locale: defaults.chart.localization.locale,
      priceFormatter: { preset: 'compact', decimals: 1 },
    });
  });

  it('resets formatters with every option, but keeps annotations and the data window', () => {
    const studio = store();
    studio.getState().setChartOption('localization.priceFormatter', {
      preset: 'decimal',
      decimals: 0,
    });
    studio.getState().addPriceLine('candles', { price: 1 });
    studio.getState().setDataWindow('btcusdt', { interval: '1d' });
    studio.getState().resetAll();
    const { config } = studio.getState();
    expect(config.chart).toEqual({});
    expect(config.series[0]?.priceLines).toHaveLength(1);
    expect(config.dataSources.btcusdt).toMatchObject({ interval: '1d' });
  });
});
