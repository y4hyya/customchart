import type {
  CreatePriceLineOptions,
  SeriesMarker,
  SeriesMarkersOptions,
  UTCTimestamp,
} from 'lightweight-charts';

import { libraryMarker, libraryPriceLine } from './annotations.ts';
import { splitFormatters, type FormatterPlan } from './formatters.ts';
import type {
  ChartOptionsPatch,
  DataSourceConfig,
  PaneConfig,
  SeriesConfig,
  StudioConfig,
} from './types.ts';

/**
 * A series with its pane resolved to an index, and its markers and price lines in the shape the
 * library takes (without the editor's ids). Markers are in time order.
 */
type PlannedSeries<S extends SeriesConfig> = S extends SeriesConfig
  ? Omit<S, 'markers' | 'priceLines' | 'markersOptions'> & {
      paneIndex: number;
      markers: SeriesMarker<UTCTimestamp>[];
      /** The editor's id of each marker, in the same order (code lines are tagged with them). */
      markerIds: string[];
      /** Only set when the series has markers and options that differ from the defaults. */
      markersOptions?: Partial<SeriesMarkersOptions>;
      priceLines: CreatePriceLineOptions[];
      /** The editor's id of each price line, in the same order. */
      priceLineIds: string[];
    }
  : never;

export type SeriesPlan = PlannedSeries<SeriesConfig>;

/**
 * What to build, fully resolved. The preview (`ChartController`) and the code generators
 * both read this, so they can't disagree about what the chart is.
 */
export interface ChartPlan {
  /** Plain chart options: the formatter presets are in `formatters`. */
  chart: ChartOptionsPatch;
  formatters: FormatterPlan;
  panes: PaneConfig[];
  series: SeriesPlan[];
  dataSources: Record<string, DataSourceConfig>;
}

const plans = new WeakMap<StudioConfig, ChartPlan>();

/**
 * `buildPlan`, memoized per config object. The same config always gives the same plan object, so
 * the preview can compare plans by reference.
 */
export function planFor(config: StudioConfig): ChartPlan {
  let plan = plans.get(config);
  if (!plan) {
    plan = buildPlan(config);
    plans.set(config, plan);
  }
  return plan;
}

/** Series plans keep their identity while their config does, so the preview skips them cheaply. */
const seriesPlans = new WeakMap<SeriesConfig, Map<number, SeriesPlan>>();

function planSeries(series: SeriesConfig, paneIndex: number): SeriesPlan {
  let byPane = seriesPlans.get(series);
  if (!byPane) {
    byPane = new Map();
    seriesPlans.set(series, byPane);
  }
  let plan = byPane.get(paneIndex);
  if (!plan) {
    const { markers, priceLines, markersOptions, ...rest } = series;
    plan = {
      ...rest,
      paneIndex,
      markers: markers.map(libraryMarker),
      markerIds: markers.map((marker) => marker.id),
      ...(markers.length > 0 && markersOptions ? { markersOptions } : {}),
      priceLines: priceLines.map(libraryPriceLine),
      priceLineIds: priceLines.map((line) => line.id),
    };
    byPane.set(paneIndex, plan);
  }
  return plan;
}

export function buildPlan(config: StudioConfig): ChartPlan {
  const paneIndexById = new Map(config.panes.map((pane, index) => [pane.id, index]));
  const { chart, formatters } = splitFormatters(config.chart);
  return {
    chart,
    formatters,
    panes: config.panes,
    series: config.series.map((series) =>
      planSeries(series, paneIndexById.get(series.paneId) ?? 0),
    ),
    dataSources: config.dataSources,
  };
}
