import {
  createChart,
  type IChartApi,
  type ISeriesApi,
  type SeriesDataItemTypeMap,
  type SeriesDefinition,
  type SeriesType as LibrarySeriesType,
} from 'lightweight-charts';

import { defaultStretchFactor, type RuntimeDefaults } from '../config/defaults.ts';
import { CREATION_ONLY_CHART_PATHS, SERIES_DEFINITIONS } from '../config/library.ts';
import { diffLeaves } from '../config/normalize.ts';
import { deepClone, deepEqual, getPath, setPath, type PlainObject } from '../config/paths.ts';
import type { ChartPlan, SeriesPlan } from '../config/plan.ts';
import { takeChartSnapshot, type ChartSnapshot } from './chartSnapshot.ts';

/** Data items per series id. A new array reference means the data changed. */
export type SeriesDataMap = ReadonlyMap<string, readonly unknown[]>;

type SeriesData = SeriesDataItemTypeMap[LibrarySeriesType][];

interface MountedSeries {
  plan: SeriesPlan;
  api: ISeriesApi<LibrarySeriesType>;
  data: readonly unknown[] | undefined;
}

export type OptionsPatchResult = { kind: 'patch'; patch: PlainObject } | { kind: 'rebuild' };

/**
 * The `applyOptions()` argument that turns `previous` into `next`. Removed values are reset by
 * passing their default explicitly. Some changes can't be made in place, so a rebuild is asked for:
 * - the default is `undefined`, because the library's merge() skips undefined and the old value
 *   would stick (e.g. `timeScale.rightOffsetPixels`, `timeScale.tickMarkFormatter`);
 * - the option only works at creation (e.g. `layout.colorSpace`).
 */
export function optionsPatch(
  previous: unknown,
  next: unknown,
  defaults: unknown,
  creationOnly: readonly string[] = [],
): OptionsPatchResult {
  const patch: PlainObject = {};
  for (const change of diffLeaves(previous, next)) {
    const isCreationOnly = creationOnly.some(
      (path) => change.path === path || change.path.startsWith(`${path}.`),
    );
    if (isCreationOnly) return { kind: 'rebuild' };
    if (change.next !== undefined) {
      setPath(patch, change.path, change.next);
      continue;
    }
    const fallback = getPath(defaults, change.path);
    if (fallback === undefined) return { kind: 'rebuild' };
    setPath(patch, change.path, deepClone(fallback));
  }
  return { kind: 'patch', patch };
}

/**
 * Owns the preview chart. `apply()` makes the smallest set of library calls that turns the chart
 * into the given plan, so the chart survives edits without flicker. It rebuilds from scratch only
 * when the library can't make a change in place, and keeps the visible range when it does.
 */
export class ChartController {
  private readonly defaults: RuntimeDefaults;
  private readonly series = new Map<string, MountedSeries>();
  private container: HTMLElement | null = null;
  private chart: IChartApi | null = null;
  private plan: ChartPlan | null = null;
  private data: SeriesDataMap = new Map();

  constructor(defaults: RuntimeDefaults) {
    this.defaults = defaults;
  }

  mount(container: HTMLElement): void {
    this.container = container;
  }

  apply(plan: ChartPlan, data: SeriesDataMap): void {
    if (!this.chart || !this.plan) {
      this.build(plan, data);
      return;
    }
    if (plan === this.plan && data === this.data) return;
    if (!this.applyInPlace(this.chart, this.plan, plan, data)) this.rebuild(plan, data);
  }

  destroy(): void {
    this.chart?.remove();
    this.chart = null;
    this.plan = null;
    this.series.clear();
    this.container = null;
  }

  getChart(): IChartApi | null {
    return this.chart;
  }

  /** True when the chart shows `plan` and every series has its data. */
  isShowing(plan: ChartPlan): boolean {
    return (
      this.chart !== null &&
      this.plan === plan &&
      [...this.series.values()].every((mounted) => mounted.data !== undefined)
    );
  }

  snapshot(): ChartSnapshot | null {
    return this.chart ? takeChartSnapshot(this.chart) : null;
  }

  private build(plan: ChartPlan, data: SeriesDataMap): IChartApi | null {
    if (!this.container) return null;
    // Options are cloned at the library boundary: the config is frozen, and the library may keep
    // references to the objects it's given and merge into them later.
    const chart = createChart(this.container, { ...deepClone(plan.chart), autoSize: true });
    for (let index = 1; index < plan.panes.length; index += 1) chart.addPane(true);
    chart.panes()[0]?.setPreserveEmptyPane(true);
    this.chart = chart;
    this.series.clear();
    for (const series of plan.series) this.addSeries(chart, series, data.get(series.id));
    this.syncSeriesOrder(plan);
    this.syncPanes(chart, plan);
    this.plan = plan;
    this.data = data;
    return chart;
  }

  private rebuild(plan: ChartPlan, data: SeriesDataMap): void {
    const range = this.chart?.timeScale().getVisibleLogicalRange() ?? null;
    this.chart?.remove();
    this.chart = null;
    const chart = this.build(plan, data);
    if (range) chart?.timeScale().setVisibleLogicalRange(range);
  }

  /** Returns false when the change needs a rebuild. */
  private applyInPlace(
    chart: IChartApi,
    previous: ChartPlan,
    plan: ChartPlan,
    data: SeriesDataMap,
  ): boolean {
    const paneIds = (p: ChartPlan) => p.panes.map((pane) => pane.id);
    if (!deepEqual(paneIds(previous), paneIds(plan))) return false;

    if (previous.chart !== plan.chart) {
      const result = optionsPatch(
        previous.chart,
        plan.chart,
        this.defaults.chart,
        CREATION_ONLY_CHART_PATHS,
      );
      if (result.kind === 'rebuild') return false;
      if (Object.keys(result.patch).length > 0) chart.applyOptions(deepClone(result.patch));
    }

    this.syncSeries(chart, plan, data);
    this.syncPanes(chart, plan);
    this.plan = plan;
    this.data = data;
    return true;
  }

  private syncSeries(chart: IChartApi, plan: ChartPlan, data: SeriesDataMap): void {
    const wanted = new Set(plan.series.map((series) => series.id));
    for (const [id, mounted] of this.series) {
      if (!wanted.has(id)) {
        chart.removeSeries(mounted.api);
        this.series.delete(id);
      }
    }

    for (const next of plan.series) {
      const mounted = this.series.get(next.id);
      const nextData = data.get(next.id);
      if (mounted?.plan.type !== next.type) {
        if (mounted) chart.removeSeries(mounted.api);
        this.addSeries(chart, next, nextData);
        continue;
      }
      const result = optionsPatch(
        mounted.plan.options,
        next.options,
        this.defaults.series[next.type],
      );
      if (result.kind === 'rebuild') {
        chart.removeSeries(mounted.api);
        this.addSeries(chart, next, nextData);
        continue;
      }
      if (Object.keys(result.patch).length > 0) mounted.api.applyOptions(deepClone(result.patch));
      if (mounted.plan.paneIndex !== next.paneIndex) mounted.api.moveToPane(next.paneIndex);
      if (nextData && nextData !== mounted.data) mounted.api.setData(nextData as SeriesData);
      this.series.set(next.id, { plan: next, api: mounted.api, data: nextData });
    }
    this.syncSeriesOrder(plan);
  }

  private addSeries(
    chart: IChartApi,
    plan: SeriesPlan,
    data: readonly unknown[] | undefined,
  ): void {
    // `plan.type` and `plan.options` are correlated (SeriesPlan is a discriminated union), which
    // TypeScript can't follow through the generic addSeries signature.
    const definition = SERIES_DEFINITIONS[plan.type] as SeriesDefinition<LibrarySeriesType>;
    const api = chart.addSeries(definition, deepClone(plan.options), plan.paneIndex);
    if (data) api.setData(data as SeriesData);
    this.series.set(plan.id, { plan, api, data });
  }

  /** Series are drawn in config order within each pane. */
  private syncSeriesOrder(plan: ChartPlan): void {
    const orderInPane = new Map<number, number>();
    for (const series of plan.series) {
      const order = orderInPane.get(series.paneIndex) ?? 0;
      orderInPane.set(series.paneIndex, order + 1);
      const api = this.series.get(series.id)?.api;
      if (api && api.seriesOrder() !== order) api.setSeriesOrder(order);
    }
  }

  private syncPanes(chart: IChartApi, plan: ChartPlan): void {
    const panes = chart.panes();
    plan.panes.forEach((pane, index) => {
      const api = panes[index];
      const factor = pane.stretchFactor ?? defaultStretchFactor(this.defaults, index);
      if (api && api.getStretchFactor() !== factor) api.setStretchFactor(factor);
    });
  }
}
