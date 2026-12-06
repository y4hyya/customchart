import type { IChartApi } from 'lightweight-charts';

export interface SeriesSnapshot {
  type: string;
  options: unknown;
  data: unknown;
  priceLines: unknown[];
  markers: unknown;
  markersOptions: unknown;
}

export interface PaneSnapshot {
  stretchFactor: number;
  priceScales: Record<string, unknown>;
  watermark: unknown;
  series: SeriesSnapshot[];
}

export interface ChartSnapshot {
  options: unknown;
  panes: PaneSnapshot[];
}

export interface SnapshotExtras {
  /**
   * Markers plugins by series API object, with the options each was created with. The plugins are
   * the only way to read markers back, and they have no options getter.
   */
  markers?: ReadonlyMap<unknown, { plugin: { markers(): readonly unknown[] }; options: unknown }>;
  /** Text watermark options by pane API object, as created (watermark plugins have no getter). */
  watermarks?: ReadonlyMap<unknown, unknown>;
}

/**
 * A plain, comparable picture of everything a chart displays: options, panes, price scales,
 * series options and data, price lines, markers and watermarks. Size options are left out
 * because sizing is a preview concern. Formatter functions are replaced by what they print for
 * a few sample values, so two charts only compare equal when they format alike.
 *
 * The round-trip tests inject this function's source into exported pages, so it must stay
 * self-contained: no imports at runtime and no helpers defined outside its body.
 */
export function takeChartSnapshot(chart: IChartApi, extras: SnapshotExtras = {}): ChartSnapshot {
  const plain = (value: unknown): unknown => {
    if (typeof value === 'function') return '[function]';
    if (Array.isArray(value)) return value.map(plain);
    if (typeof value === 'object' && value !== null) {
      const result: Record<string, unknown> = {};
      for (const [key, item] of Object.entries(value).sort(([a], [b]) => a.localeCompare(b))) {
        if (item !== undefined) result[key] = plain(item);
      }
      return result;
    }
    return value;
  };

  // What a formatter prints for sample arguments, in place of the function itself.
  const sampled = (formatter: unknown, calls: unknown[][]): unknown =>
    typeof formatter === 'function'
      ? calls.map((args) => (formatter as (...values: unknown[]) => unknown)(...args))
      : formatter;
  const prices = [[0], [0.5], [-12.345], [1234.5678], [95123.4], [12_345_678]];
  const times = [[1_700_000_000], [1_765_000_000], [1_719_792_000]];
  const tickMarks = times.flatMap(([time]) => [0, 1, 2, 3, 4].map((type) => [time, type, 'en-US']));

  const { width: _width, height: _height, autoSize: _autoSize, ...options } = chart.options();
  const formatted = {
    ...options,
    localization: {
      ...options.localization,
      priceFormatter: sampled(options.localization.priceFormatter, prices),
      timeFormatter: sampled(options.localization.timeFormatter, times),
    },
    timeScale: {
      ...options.timeScale,
      // A time chart's time scale has it (TimeScaleOptions); options() types the generic one.
      tickMarkFormatter: sampled(
        (options.timeScale as { tickMarkFormatter?: unknown }).tickMarkFormatter,
        tickMarks,
      ),
    },
  };

  const panes = chart.panes().map((pane, paneIndex): PaneSnapshot => {
    const seriesList = pane.getSeries();
    const scaleIds = new Set(['left', 'right']);
    for (const series of seriesList) {
      const id = series.options().priceScaleId;
      if (id !== undefined) scaleIds.add(id);
    }
    const priceScales: Record<string, unknown> = {};
    for (const id of [...scaleIds].sort()) {
      priceScales[id] = plain(chart.priceScale(id, paneIndex).options());
    }
    return {
      stretchFactor: pane.getStretchFactor(),
      priceScales,
      watermark: plain(extras.watermarks?.get(pane) ?? null),
      series: seriesList.map((series) => {
        const markers = extras.markers?.get(series);
        return {
          type: series.seriesType(),
          options: plain(series.options()),
          data: plain(series.data()),
          priceLines: series.priceLines().map((line) => plain(line.options())),
          markers: plain(markers?.plugin.markers() ?? []),
          markersOptions: plain(markers?.options ?? null),
        };
      }),
    };
  });

  return { options: plain(formatted), panes };
}
