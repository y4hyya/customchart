import type { IChartApi } from 'lightweight-charts';

export interface SeriesSnapshot {
  type: string;
  options: unknown;
  data: unknown;
  priceLines: unknown[];
  markers: unknown;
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
  /** Markers plugins by series API object (the plugins are the only way to read markers back). */
  markers?: ReadonlyMap<unknown, { markers(): readonly unknown[] }>;
  /** Text watermark options by pane index (watermark plugins have no options getter). */
  watermarks?: Readonly<Record<number, unknown>>;
}

/**
 * A plain, comparable picture of everything a chart displays: options, panes, price scales,
 * series options and data, price lines, markers and watermarks. Size options are left out
 * because sizing is a preview concern.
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

  const { width: _width, height: _height, autoSize: _autoSize, ...options } = chart.options();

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
      watermark: plain(extras.watermarks?.[paneIndex] ?? null),
      series: seriesList.map((series) => ({
        type: series.seriesType(),
        options: plain(series.options()),
        data: plain(series.data()),
        priceLines: series.priceLines().map((line) => plain(line.options())),
        markers: plain(extras.markers?.get(series)?.markers() ?? []),
      })),
    };
  });

  return { options: plain(options), panes };
}
