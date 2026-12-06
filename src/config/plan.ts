import type {
  ChartOptionsPatch,
  DataSourceConfig,
  PaneConfig,
  SeriesConfig,
  StudioConfig,
} from './types.ts';

/** A series with its pane resolved to an index. */
export type SeriesPlan = SeriesConfig & { paneIndex: number };

/**
 * What to build, fully resolved. The preview (`ChartController`) and the code generators
 * both read this, so they can't disagree about what the chart is.
 */
export interface ChartPlan {
  chart: ChartOptionsPatch;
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

export function buildPlan(config: StudioConfig): ChartPlan {
  const paneIndexById = new Map(config.panes.map((pane, index) => [pane.id, index]));
  return {
    chart: config.chart,
    panes: config.panes,
    series: config.series.map((series) => ({
      ...series,
      paneIndex: paneIndexById.get(series.paneId) ?? 0,
    })),
    dataSources: config.dataSources,
  };
}
