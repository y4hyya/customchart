import { TickMarkType, type UTCTimestamp } from 'lightweight-charts';
import { describe, expect, it, vi } from 'vitest';

import {
  annotationCount,
  customSectionMatches,
  dataModifiedCount,
  watermarkCount,
} from '../../src/app/panels/optionFilter.ts';
import { randomMarkers } from '../../src/app/panels/randomMarkers.ts';
import { fromUtcInputValue, toUtcInputValue, utcDateLabel } from '../../src/app/panels/time.ts';
import { revealTarget } from '../../src/app/code/revealTarget.ts';
import {
  libraryMarker,
  normalizeMarker,
  normalizeMarkers,
  normalizeMarkersOptions,
  normalizeWatermark,
  WATERMARK_DEFAULTS,
  WATERMARK_LINE_DEFAULTS,
} from '../../src/config/annotations.ts';
import {
  buildPriceFormatter,
  buildTickMarkFormatter,
  buildTimeFormatter,
  formatterOptions,
  normalizePriceFormatter,
  normalizeTimeFormatter,
  splitFormatters,
} from '../../src/config/formatters.ts';
import { createInitialConfig } from '../../src/config/initialConfig.ts';
import type { MarkerConfig, StudioConfig } from '../../src/config/types.ts';
import { loadCandles, pinnedEndTime } from '../../src/data/binance.ts';
import { rootSource, rootSourceId } from '../../src/data/seriesData.ts';
import type { Candle } from '../../src/data/types.ts';
import { GENERATED } from '../../src/registry/index.ts';

const at = (time: number) => time as UTCTimestamp;

describe('price formatter presets', () => {
  it('keeps valid presets in canonical form and drops the rest', () => {
    expect(normalizePriceFormatter({ decimals: 2, currency: 'eur', preset: 'currency' })).toEqual({
      preset: 'currency',
      currency: 'EUR',
      decimals: 2,
    });
    // Only the currency preset has a currency.
    expect(normalizePriceFormatter({ preset: 'compact', currency: 'USD', decimals: 1 })).toEqual({
      preset: 'compact',
      decimals: 1,
    });
    expect(normalizePriceFormatter({ preset: 'currency', currency: 'dollars', decimals: 2 })).toBe(
      undefined,
    );
    expect(normalizePriceFormatter({ preset: 'decimal', decimals: 2.5 })).toBe(undefined);
    expect(normalizePriceFormatter({ preset: 'decimal', decimals: 9 })).toBe(undefined);
    expect(normalizePriceFormatter({ preset: 'scientific', decimals: 2 })).toBe(undefined);
    expect(normalizePriceFormatter('currency')).toBe(undefined);
  });

  it('formats with Intl.NumberFormat', () => {
    const format = (spec: Parameters<typeof buildPriceFormatter>[0]) =>
      buildPriceFormatter(
        spec,
        'en-US',
      )(95123.4 as Parameters<ReturnType<typeof buildPriceFormatter>>[0]);
    expect(format({ preset: 'currency', currency: 'USD', decimals: 2 })).toBe('$95,123.40');
    expect(format({ preset: 'compact', decimals: 1 })).toBe('95.1K');
    expect(format({ preset: 'decimal', decimals: 0 })).toBe('95,123');
    // Percent shows the value as is (12.5 is 12.5%), unlike style: 'percent'.
    expect(format({ preset: 'percent', decimals: 1 })).toBe('95,123.4%');
  });
});

describe('time formatter presets', () => {
  const spec = { timeZone: 'Asia/Tokyo', dateStyle: 'medium', timeStyle: 'short', hour12: false };

  it('keeps valid presets and drops the rest', () => {
    expect(normalizeTimeFormatter(spec)).toEqual(spec);
    expect(normalizeTimeFormatter({ ...spec, timeZone: 'local' })).toEqual({
      ...spec,
      timeZone: 'local',
    });
    expect(normalizeTimeFormatter({ ...spec, timeZone: 'Mars/Olympus' })).toBe(undefined);
    expect(normalizeTimeFormatter({ ...spec, dateStyle: 'tiny' })).toBe(undefined);
    expect(normalizeTimeFormatter({ ...spec, hour12: 'yes' })).toBe(undefined);
  });

  it('formats the crosshair label in the time zone', () => {
    // 1_700_000_000 is Nov 14, 2023, 22:13:20 UTC.
    const format = buildTimeFormatter(normalizeTimeFormatter(spec) ?? fail(), 'en-US');
    expect(format(at(1_700_000_000))).toBe('Nov 15, 2023, 07:13');
    const dateOnly = buildTimeFormatter(
      { timeZone: 'UTC', dateStyle: 'long', timeStyle: 'none', hour12: false },
      'en-US',
    );
    expect(dateOnly(at(1_700_000_000))).toBe('November 14, 2023');
  });

  it('labels tick marks like the library, in the time zone', () => {
    const utc = buildTickMarkFormatter({ ...spec, timeZone: 'UTC' } as never);
    const labels = [
      TickMarkType.Year,
      TickMarkType.Month,
      TickMarkType.DayOfMonth,
      TickMarkType.Time,
      TickMarkType.TimeWithSeconds,
    ].map((type) => utc(at(1_700_000_000), type, 'en-US'));
    expect(labels).toEqual(['2023', 'Nov', '14', '22:13', '22:13:20']);
    const tokyo = buildTickMarkFormatter({ ...spec, hour12: true } as never);
    expect(tokyo(at(1_700_000_000), TickMarkType.Time, 'en-US')).toMatch(/^07:13\sAM$/);
  });

  it('splits presets out of the chart options, with the chart locale', () => {
    const { chart, formatters } = splitFormatters({
      localization: { locale: 'de-DE', timeFormatter: spec },
      timeScale: { timeVisible: true },
    });
    expect(chart).toEqual({ localization: { locale: 'de-DE' }, timeScale: { timeVisible: true } });
    expect(formatters).toEqual({ time: { spec, locale: 'de-DE' } });
    const options = formatterOptions(formatters);
    expect(typeof options.localization?.timeFormatter).toBe('function');
    expect(typeof (options.timeScale as { tickMarkFormatter?: unknown }).tickMarkFormatter).toBe(
      'function',
    );
    expect(options.localization?.priceFormatter).toBe(undefined);
  });
});

function fail(): never {
  throw new Error('unexpected undefined');
}

describe('markers', () => {
  const marker: MarkerConfig = {
    id: 'm1',
    time: at(100),
    position: 'aboveBar',
    shape: 'circle',
    color: 'red',
  };

  it('keeps non-default fields in a fixed order', () => {
    expect(normalizeMarker({ ...marker, size: 1, text: '', price: 5, id: 'm1' })).toEqual(marker);
    expect(
      Object.keys(
        normalizeMarker({ size: 2, text: 'Hi', ...marker, position: 'atPriceTop', price: 5 }) ?? {},
      ),
    ).toEqual(['id', 'time', 'position', 'shape', 'color', 'text', 'size', 'price']);
  });

  it('drops a price position without a price (the library throws on it)', () => {
    // Configs come from share links and files too, so the types can't promise a price.
    expect(normalizeMarker({ ...marker, position: 'atPriceMiddle' } as MarkerConfig)).toBe(
      undefined,
    );
    expect(normalizeMarker({ ...marker, shape: 'star' as never })).toBe(undefined);
  });

  it('sorts by time, keeping the order of equal times', () => {
    const markers = normalizeMarkers([
      { ...marker, id: 'b', time: at(200) },
      { ...marker, id: 'a', time: at(100) },
      { ...marker, id: 'c', time: at(100) },
    ]);
    expect(markers.map((item) => item.id)).toEqual(['a', 'c', 'b']);
  });

  it('hands the library markers without the editor ids', () => {
    expect(libraryMarker({ ...marker, text: 'Hi' })).toEqual({
      time: 100,
      position: 'aboveBar',
      shape: 'circle',
      color: 'red',
      text: 'Hi',
    });
  });

  it('keeps only markers options that differ from the defaults', () => {
    expect(normalizeMarkersOptions({ autoScale: true, zOrder: 'top' })).toEqual({ zOrder: 'top' });
    expect(normalizeMarkersOptions({ autoScale: true, zOrder: 'normal' })).toBe(undefined);
  });

  it('places random markers on free candles, buys under rising ones', () => {
    const candles: Candle[] = [1, 2, 3, 4].map((i) => ({
      time: at(i * 3600),
      open: 10,
      high: 12,
      low: 8,
      close: i % 2 === 0 ? 11 : 9,
      volume: 1,
    }));
    const random = vi.fn(() => 0);
    const markers = randomMarkers(candles, 3, new Set([3600]), random);
    expect(markers.map((item) => item.time)).toEqual([7200, 10800, 14400]);
    expect(markers[0]).toMatchObject({ position: 'belowBar', shape: 'arrowUp', text: 'Buy' });
    expect(markers[1]).toMatchObject({ position: 'aboveBar', shape: 'arrowDown', text: 'Sell' });
    // Never more than the free candles, and it always ends.
    expect(randomMarkers(candles, 10, new Set(), () => 0.999_999)).toHaveLength(4);
  });
});

describe('text watermarks', () => {
  it('match the defaults in the typings', () => {
    const typed = (list: typeof GENERATED.textWatermark, path: string) =>
      list.find((option) => option.path === path)?.defaultValue?.replaceAll('`', '');
    for (const [key, value] of Object.entries(WATERMARK_DEFAULTS)) {
      expect(typed(GENERATED.textWatermark, key)).toBe(
        typeof value === 'string' ? `'${value}'` : String(value),
      );
    }
    expect(typed(GENERATED.textWatermarkLine, 'color')).toBe(`'${WATERMARK_LINE_DEFAULTS.color}'`);
    expect(typed(GENERATED.textWatermarkLine, 'fontSize')).toBe(
      String(WATERMARK_LINE_DEFAULTS.fontSize),
    );
    expect(typed(GENERATED.textWatermarkLine, 'fontFamily')).toBe(
      WATERMARK_LINE_DEFAULTS.fontFamily,
    );
    expect(typed(GENERATED.textWatermarkLine, 'fontStyle')).toBe("''");
  });

  it('keeps non-default values, and drops a watermark without lines', () => {
    expect(
      normalizeWatermark({
        visible: true,
        horzAlign: 'left',
        vertAlign: 'center',
        lines: [{ fontSize: 48, color: 'red', text: 'Hi', fontStyle: 'bold' }, { text: 'Two' }],
      }),
    ).toEqual({
      horzAlign: 'left',
      lines: [{ text: 'Hi', color: 'red', fontStyle: 'bold' }, { text: 'Two' }],
    });
    expect(normalizeWatermark({ visible: false, lines: [] })).toBe(undefined);
    expect(normalizeWatermark({ lines: [{ fontSize: -1 }] })).toEqual({ lines: [{ text: '' }] });
  });
});

describe('pinned data windows', () => {
  it('end with the close time of the pinned candle', () => {
    expect(pinnedEndTime(1_700_000_000, '1h')).toBe(1_700_003_599_999);
    expect(pinnedEndTime(1_700_000_000, '1d')).toBe(1_700_086_399_999);
  });

  it('show the snapshot up to their end when Binance is unreachable', async () => {
    const candles: Candle[] = [1, 2, 3, 4].map((i) => ({
      time: at(1_600_000_000 + i * 3600),
      open: i,
      high: i,
      low: i,
      close: i,
      volume: i,
    }));
    const offline = { fetch: () => Promise.reject(new TypeError('offline')) };
    const load = (endTime: number | undefined) =>
      loadCandles(
        { kind: 'binance', symbol: 'BTCUSDT', interval: '1h', limit: 2, endTime },
        { ...offline, loadSnapshot: () => Promise.resolve(candles) },
      );
    const pinned = await load(pinnedEndTime(1_600_000_000 + 2 * 3600, '1h'));
    expect(pinned.candles.map((candle) => candle.close)).toEqual([1, 2]);
    // A window before the snapshot still shows candles.
    const early = await load(1_000_000);
    expect(early.candles.map((candle) => candle.close)).toEqual([3, 4]);
  });
});

describe('panel helpers', () => {
  const config = (): StudioConfig => {
    const base = createInitialConfig();
    const [series] = base.series;
    if (!series) throw new Error('no series');
    return {
      ...base,
      panes: [{ id: 'main', watermark: { lines: [{ text: 'BTC' }] } }],
      series: [
        {
          ...series,
          markers: [{ id: 'm1', time: at(1), position: 'inBar', shape: 'circle', color: 'red' }],
          markersOptions: { zOrder: 'top' },
          priceLines: [{ id: 'line1', price: 5 }],
        },
      ],
      dataSources: {
        btcusdt: { kind: 'binance', symbol: 'BTCUSDT', interval: '4h', limit: 500, endTime: 9 },
        volume: { kind: 'derived', from: 'btcusdt', transform: 'volumeHistogram' },
      },
    };
  };

  it('count what each new section changed', () => {
    expect(dataModifiedCount(config())).toBe(2);
    expect(annotationCount(config())).toBe(3);
    expect(watermarkCount(config())).toBe(1);
    expect(dataModifiedCount(createInitialConfig())).toBe(0);
  });

  it('find the new sections by search words and by their options', () => {
    const filter = (query: string, modifiedOnly = false) => ({ query, modifiedOnly });
    expect(customSectionMatches('data', filter('interval'), 0)).toBe(true);
    expect(customSectionMatches('annotations', filter('axis label'), 0)).toBe(true);
    expect(customSectionMatches('watermark', filter('font size'), 0)).toBe(true);
    expect(customSectionMatches('watermark', filter('interval'), 0)).toBe(false);
    expect(customSectionMatches('watermark', filter('', true), 0)).toBe(false);
    expect(customSectionMatches('watermark', filter('', true), 1)).toBe(true);
  });

  it('reveal the controls of annotation, watermark and data lines', () => {
    expect(revealTarget(config(), 'series.candles.markers.m1')).toEqual({
      section: 'annotations',
    });
    expect(revealTarget(config(), 'series.candles.priceLines.line1.color')).toEqual({
      section: 'annotations',
    });
    expect(revealTarget(config(), 'panes.main.watermark.lines.0.text')).toEqual({
      section: 'watermark',
    });
    expect(revealTarget(config(), 'dataSources.btcusdt.interval')).toEqual({ section: 'data' });
    expect(revealTarget(config(), 'chart.localization.priceFormatter')).toEqual({
      section: 'localization',
    });
  });

  it('walk derived sources back to the Binance source', () => {
    expect(rootSourceId(config().dataSources, 'volume')).toBe('btcusdt');
    expect(rootSource(config().dataSources, 'volume')?.interval).toBe('4h');
    expect(rootSourceId(config().dataSources, 'missing')).toBe(undefined);
  });

  it('show and read times in UTC', () => {
    expect(utcDateLabel(1_700_000_000)).toBe('Nov 14, 2023, 22:13 UTC');
    expect(toUtcInputValue(1_700_000_000)).toBe('2023-11-14T22:13');
    expect(fromUtcInputValue('2023-11-14T22:13')).toBe(1_699_999_980);
    expect(fromUtcInputValue('2023-11-14')).toBe(undefined);
  });
});
