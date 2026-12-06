import {
  createChart,
  createSeriesMarkers,
  createTextWatermark,
  type IChartApi,
  type IPaneApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type ITextWatermarkPluginApi,
  type SeriesDataItemTypeMap,
  type SeriesDefinition,
  type SeriesMarkersOptions,
  type SeriesType as LibrarySeriesType,
  type Time,
} from 'lightweight-charts';

import type { WatermarkConfig } from '../config/annotations.ts';
import { defaultStretchFactor, type RuntimeDefaults } from '../config/defaults.ts';
import { formatterOptions } from '../config/formatters.ts';
import {
  REBUILD_CHART_PATHS,
  REBUILD_SERIES_PATHS,
  SERIES_DEFINITIONS,
  WHOLE_CHART_GROUPS,
} from '../config/library.ts';
import { diffLeaves } from '../config/normalize.ts';
import { overlayBaseline, overlayScaleIds } from '../config/scales.ts';
import {
  deepClone,
  deepEqual,
  getPath,
  isPlainObject,
  mergeOptions,
  setPath,
  type PlainObject,
} from '../config/paths.ts';
import type { ChartPlan, SeriesPlan } from '../config/plan.ts';
import { takeChartSnapshot, type ChartSnapshot, type SnapshotExtras } from './chartSnapshot.ts';

/** Data items per series id. A new array reference means the data changed. */
export type SeriesDataMap = ReadonlyMap<string, readonly unknown[]>;

type SeriesData = SeriesDataItemTypeMap[LibrarySeriesType][];

interface MountedMarkers {
  plugin: ISeriesMarkersPluginApi<Time>;
  /** As created: the plugin has no options getter. */
  options: Partial<SeriesMarkersOptions> | undefined;
}

interface MountedSeries {
  plan: SeriesPlan;
  api: ISeriesApi<LibrarySeriesType>;
  /** The data the series shows. While new data loads, that's still the old data. */
  data: readonly unknown[] | undefined;
  /** The markers plugin, while the series has markers. */
  markers: MountedMarkers | null;
  /** In the plan's order. */
  priceLines: IPriceLine[];
}

interface MountedWatermark {
  pane: IPaneApi<Time>;
  plugin: ITextWatermarkPluginApi<Time>;
  /** As created: watermark plugins have no options getter. */
  options: WatermarkConfig;
}

const barsKeys = new WeakMap<readonly unknown[], string>();

/** Identifies the bars of some series data: its length and its first and last times. */
function barsKey(data: readonly unknown[]): string {
  let key = barsKeys.get(data);
  if (key === undefined) {
    const time = (item: unknown) =>
      isPlainObject(item) ? JSON.stringify(item.time) : String(undefined);
    key = `${String(data.length)}:${time(data[0])}:${time(data.at(-1))}`;
    barsKeys.set(data, key);
  }
  return key;
}

export type OptionsPatchResult = { kind: 'patch'; patch: PlainObject } | { kind: 'rebuild' };

/**
 * The `applyOptions()` argument that turns `previous` into `next`. Removed values are reset by
 * passing their default explicitly. Some changes can't be made in place, so a rebuild is asked for:
 * - the default is `undefined`, because the library's merge() skips undefined and the old value
 *   would stick (e.g. `timeScale.rightOffsetPixels`, `timeScale.tickMarkFormatter`);
 * - the option only works at creation (e.g. `layout.colorSpace`), or decides where new series go.
 * Groups the library only accepts whole (`scaleMargins`) are sent complete.
 */
export function optionsPatch(
  previous: unknown,
  next: unknown,
  defaults: unknown,
  rebuildPaths: readonly string[] = [],
  wholeGroups: readonly string[] = [],
): OptionsPatchResult {
  const patch: PlainObject = {};
  for (const change of diffLeaves(previous, next)) {
    const needsRebuild = rebuildPaths.some(
      (path) => change.path === path || change.path.startsWith(`${path}.`),
    );
    if (needsRebuild) return { kind: 'rebuild' };
    if (change.next !== undefined) {
      setPath(patch, change.path, change.next);
      continue;
    }
    const fallback = getPath(defaults, change.path);
    if (fallback === undefined) return { kind: 'rebuild' };
    setPath(patch, change.path, deepClone(fallback));
  }
  for (const group of wholeGroups) {
    const partial = getPath(patch, group);
    if (isPlainObject(partial)) {
      const full = {
        ...(getPath(defaults, group) as PlainObject),
        ...(getPath(next, group) as PlainObject | undefined),
      };
      setPath(patch, group, deepClone(full));
    }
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
  /** Overlay scale overrides as last applied, by pane id and scale id. */
  private appliedScales = new Map<string, PlainObject>();
  /** Text watermarks by pane index. */
  private readonly watermarks = new Map<number, MountedWatermark>();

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
    this.watermarks.clear();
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
      plan.series.every((series) => this.data.has(series.id))
    );
  }

  snapshot(): ChartSnapshot | null {
    return this.chart ? takeChartSnapshot(this.chart, this.snapshotExtras()) : null;
  }

  /** What the library can't report back: the markers plugins and the watermark options. */
  private snapshotExtras(): SnapshotExtras {
    const markers = new Map<unknown, { plugin: ISeriesMarkersPluginApi<Time>; options: unknown }>();
    for (const mounted of this.series.values()) {
      if (mounted.markers) markers.set(mounted.api, mounted.markers);
    }
    const watermarks = new Map<unknown, unknown>();
    for (const watermark of this.watermarks.values()) {
      watermarks.set(watermark.pane, watermark.options);
    }
    return { markers, watermarks };
  }

  private build(plan: ChartPlan, data: SeriesDataMap): IChartApi | null {
    if (!this.container) return null;
    // Options are cloned at the library boundary: the config is frozen, and the library may keep
    // references to the objects it's given and merge into them later.
    const options = mergeOptions(deepClone(plan.chart), formatterOptions(plan.formatters));
    const chart = createChart(this.container, { ...options, autoSize: true });
    for (let index = 1; index < plan.panes.length; index += 1) chart.addPane(true);
    chart.panes()[0]?.setPreserveEmptyPane(true);
    this.chart = chart;
    this.series.clear();
    this.appliedScales.clear();
    this.watermarks.clear();
    for (const series of plan.series) this.addSeries(chart, series, data.get(series.id));
    this.syncSeriesOrder(plan);
    this.syncPanes(chart, plan);
    this.syncPriceScales(chart, plan, true);
    this.syncWatermarks(chart, plan);
    this.plan = plan;
    this.data = data;
    return chart;
  }

  private rebuild(plan: ChartPlan, data: SeriesDataMap): void {
    // Keep the user's zoom and scroll while the bars stay the same. New bars open on the latest
    // bars, as a fresh chart (and the export) would; an old range could point past them.
    const bars = this.barsOnChart();
    const range = this.chart?.timeScale().getVisibleLogicalRange() ?? null;
    this.chart?.remove();
    this.chart = null;
    const chart = this.build(plan, data);
    if (range && this.barsOnChart() === bars) chart?.timeScale().setVisibleLogicalRange(range);
  }

  /**
   * The time points on the chart, as a comparable key. New arrays with the same bars (another
   * volume color, another series type) keep the key; another interval or window changes it.
   */
  private barsOnChart(): string {
    const keys = new Set<string>();
    for (const mounted of this.series.values()) {
      if (mounted.data && mounted.data.length > 0) keys.add(barsKey(mounted.data));
    }
    return [...keys].sort().join(' ');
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
        REBUILD_CHART_PATHS,
        WHOLE_CHART_GROUPS,
      );
      if (result.kind === 'rebuild') return false;
      if (Object.keys(result.patch).length > 0) chart.applyOptions(deepClone(result.patch));
    }
    if (!deepEqual(previous.formatters, plan.formatters)) {
      // A formatter can't be taken off in place: `tickMarkFormatter` has no null, and the
      // localization formatters would keep `null` where a fresh chart has nothing.
      const removed =
        (previous.formatters.price !== undefined && plan.formatters.price === undefined) ||
        (previous.formatters.time !== undefined && plan.formatters.time === undefined);
      if (removed) return false;
      chart.applyOptions(formatterOptions(plan.formatters));
    }

    const bars = this.barsOnChart();
    const movedSeries = this.syncSeries(chart, plan, data);
    // The library turns auto-scale back on when a price scale loses its last series, while a
    // fresh chart keeps the configured value. With auto-scale off, moving series rebuilds instead.
    const autoScaleOff =
      plan.chart.leftPriceScale?.autoScale === false ||
      plan.chart.rightPriceScale?.autoScale === false;
    if (movedSeries && autoScaleOff) return false;
    // New bars (another interval or window) open on the latest bars, as a fresh chart would.
    if (this.barsOnChart() !== bars) chart.timeScale().resetTimeScale();
    this.syncPanes(chart, plan);
    // Chart-level overlay options reach every overlay scale, and a scale the library (re)creates
    // starts from them, so the pane overrides go on again in both cases.
    const overlayChanged = !deepEqual(
      previous.chart.overlayPriceScales,
      plan.chart.overlayPriceScales,
    );
    if (!this.syncPriceScales(chart, plan, overlayChanged || movedSeries)) return false;
    this.syncWatermarks(chart, plan);
    this.plan = plan;
    this.data = data;
    return true;
  }

  /**
   * Returns true when a series was added, removed, re-added, or changed pane or price scale.
   * A series whose new data is still loading keeps showing its old data.
   */
  private syncSeries(chart: IChartApi, plan: ChartPlan, data: SeriesDataMap): boolean {
    let movedSeries = false;
    const wanted = new Set(plan.series.map((series) => series.id));
    for (const [id, mounted] of this.series) {
      if (!wanted.has(id)) {
        this.removeSeries(chart, mounted);
        this.series.delete(id);
        movedSeries = true;
      }
    }

    for (const next of plan.series) {
      const mounted = this.series.get(next.id);
      const nextData = data.get(next.id);
      if (mounted?.plan.type !== next.type) {
        if (mounted) this.removeSeries(chart, mounted);
        this.addSeries(chart, next, nextData);
        movedSeries = true;
        continue;
      }
      const result = optionsPatch(
        mounted.plan.options,
        next.options,
        this.defaults.series[next.type],
        REBUILD_SERIES_PATHS,
      );
      if (result.kind === 'rebuild') {
        this.removeSeries(chart, mounted);
        this.addSeries(chart, next, nextData);
        movedSeries = true;
        continue;
      }
      if (Object.keys(result.patch).length > 0) {
        mounted.api.applyOptions(deepClone(result.patch));
        if ('priceScaleId' in result.patch) movedSeries = true;
      }
      if (mounted.plan.paneIndex !== next.paneIndex) {
        mounted.api.moveToPane(next.paneIndex);
        movedSeries = true;
      }
      if (nextData && nextData !== mounted.data) mounted.api.setData(nextData as SeriesData);
      const updated: MountedSeries = { ...mounted, plan: next, data: nextData ?? mounted.data };
      this.syncPriceLines(updated, mounted.plan);
      this.syncMarkers(updated, mounted.plan);
      this.series.set(next.id, updated);
    }
    this.syncSeriesOrder(plan);
    return movedSeries;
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
    const mounted: MountedSeries = { plan, api, data, markers: null, priceLines: [] };
    this.syncPriceLines(mounted, undefined);
    this.syncMarkers(mounted, undefined);
    this.series.set(plan.id, mounted);
  }

  private removeSeries(chart: IChartApi, mounted: MountedSeries): void {
    mounted.markers?.plugin.detach();
    chart.removeSeries(mounted.api);
  }

  /**
   * Price lines follow the plan in order. Edits to existing lines go in place; adding or removing
   * one creates them all again, so the series lists them in the plan's order.
   */
  private syncPriceLines(mounted: MountedSeries, previous: SeriesPlan | undefined): void {
    const lines = mounted.plan.priceLines;
    if (previous && deepEqual(previous.priceLines, lines)) return;
    if (previous?.priceLines.length === lines.length) {
      lines.forEach((line, index) => {
        if (deepEqual(previous.priceLines[index], line)) return;
        // Every option, defaults included, so removed values go back to their defaults.
        mounted.priceLines[index]?.applyOptions({
          ...deepClone(this.defaults.priceLine),
          ...deepClone(line),
        });
      });
      return;
    }
    for (const line of mounted.priceLines) mounted.api.removePriceLine(line);
    mounted.priceLines = lines.map((line) => mounted.api.createPriceLine(deepClone(line)));
  }

  /** The markers plugin exists while the series has markers; new options create it again. */
  private syncMarkers(mounted: MountedSeries, previous: SeriesPlan | undefined): void {
    const { markers, markersOptions } = mounted.plan;
    const sameOptions = deepEqual(previous?.markersOptions, markersOptions);
    if (previous && sameOptions && deepEqual(previous.markers, markers)) return;
    if (mounted.markers && (markers.length === 0 || !sameOptions)) {
      mounted.markers.plugin.detach();
      mounted.markers = null;
    }
    if (markers.length === 0) return;
    if (mounted.markers) {
      mounted.markers.plugin.setMarkers(deepClone(markers));
      return;
    }
    const options = markersOptions && deepClone(markersOptions);
    mounted.markers = {
      plugin: createSeriesMarkers(mounted.api, deepClone(markers), options),
      options,
    };
  }

  /** One text watermark per pane that has one; a changed watermark is created again. */
  private syncWatermarks(chart: IChartApi, plan: ChartPlan): void {
    const panes = chart.panes();
    for (const [index, mounted] of this.watermarks) {
      const next = plan.panes[index]?.watermark;
      if (mounted.pane !== panes[index] || !deepEqual(mounted.options, next)) {
        mounted.plugin.detach();
        this.watermarks.delete(index);
      }
    }
    plan.panes.forEach((pane, index) => {
      const api = panes[index];
      if (!pane.watermark || !api || this.watermarks.has(index)) return;
      const options = deepClone(pane.watermark);
      this.watermarks.set(index, {
        pane: api,
        plugin: createTextWatermark(api, deepClone(options)),
        options,
      });
    });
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

  /**
   * Applies each pane's overlay scale overrides. Values removed from an override go back to the
   * chart-level overlay options. With `refresh`, every override is applied whole again.
   * Returns false when the change needs a rebuild.
   */
  private syncPriceScales(chart: IChartApi, plan: ChartPlan, refresh: boolean): boolean {
    const baseline = overlayBaseline(this.defaults, plan.chart);
    const applied = new Map<string, PlainObject>();
    for (const [paneIndex, pane] of plan.panes.entries()) {
      for (const scaleId of overlayScaleIds(plan.series, pane.id)) {
        const key = `${pane.id}/${scaleId}`;
        const next = (pane.priceScales?.[scaleId] ?? {}) as PlainObject;
        const previous = this.appliedScales.get(key);
        applied.set(key, next);
        const patch: PlainObject = {};
        if (previous && previous !== next) {
          const result = optionsPatch(previous, next, baseline, [], ['scaleMargins']);
          if (result.kind === 'rebuild') return false;
          Object.assign(patch, result.patch);
        }
        if (refresh || !previous) Object.assign(patch, next);
        if (Object.keys(patch).length > 0) {
          chart.priceScale(scaleId, paneIndex).applyOptions(deepClone(patch));
        }
      }
    }
    this.appliedScales = applied;
    return true;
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
