import { DEFAULT_DATA_WINDOW } from '../../config/initialConfig.ts';
import { getPath } from '../../config/paths.ts';
import { isOverlayScaleId } from '../../config/scales.ts';
import type {
  BinanceSourceConfig,
  ChartOptionsPatch,
  SeriesConfig,
  StudioConfig,
} from '../../config/types.ts';
import { isOhlcType, isVolumeSource } from '../../data/seriesData.ts';
import {
  CHART_OPTIONS,
  MARKERS_OPTIONS,
  matchesSearch,
  OVERLAY_SCALE_OPTIONS,
  PRICE_LINE_OPTIONS,
  SECTIONS,
  seriesOptionsFor,
  WATERMARK_LINE_OPTIONS,
  WATERMARK_OPTIONS,
  type OptionMeta,
  type SectionId,
  type SeriesOptionMeta,
} from '../../registry/index.ts';

/** The search box and the "modified only" toggle. */
export interface OptionFilter {
  query: string;
  modifiedOnly: boolean;
}

export function isFiltering(filter: OptionFilter): boolean {
  return filter.query.trim() !== '' || filter.modifiedOnly;
}

function passes(
  meta: OptionMeta,
  stored: unknown,
  filter: OptionFilter,
  context?: string,
): boolean {
  return (
    matchesSearch(meta, filter.query, context) &&
    (!filter.modifiedOnly || getPath(stored, meta.path) !== undefined)
  );
}

export function visibleChartOptions(chart: ChartOptionsPatch, filter: OptionFilter): OptionMeta[] {
  return CHART_OPTIONS.filter((meta) => passes(meta, chart, filter));
}

export function chartModifiedCount(chart: ChartOptionsPatch): number {
  return CHART_OPTIONS.filter((meta) => getPath(chart, meta.path) !== undefined).length;
}

/** The rows a series card shows: its options, and the options of its overlay scale if it has one. */
export interface SeriesRows {
  options: SeriesOptionMeta[];
  scale?: { paneId: string; scaleId: string; options: OptionMeta[] };
}

export function seriesRows(
  config: StudioConfig,
  series: SeriesConfig,
  filter: OptionFilter,
  name: string,
): SeriesRows {
  const context = `${series.type} ${name}`;
  const options = seriesOptionsFor(series.type).filter((meta) =>
    passes(meta, series.options, filter, context),
  );
  const scaleId = series.options.priceScaleId;
  if (!isOverlayScaleId(scaleId)) return { options };
  const override = config.panes.find((pane) => pane.id === series.paneId)?.priceScales?.[scaleId];
  return {
    options,
    scale: {
      paneId: series.paneId,
      scaleId,
      options: OVERLAY_SCALE_OPTIONS.filter((meta) => passes(meta, override, filter, context)),
    },
  };
}

/** Changed values in the Series & panes section: options, overlay scales, pane sizes, volume colors. */
export function seriesModifiedCount(config: StudioConfig): number {
  let count = 0;
  for (const series of config.series) {
    count += seriesOptionsFor(series.type).filter(
      (meta) => getPath(series.options, meta.path) !== undefined,
    ).length;
  }
  for (const pane of config.panes) {
    if (pane.stretchFactor !== undefined) count += 1;
    for (const override of Object.values(pane.priceScales ?? {})) {
      count += OVERLAY_SCALE_OPTIONS.filter(
        (meta) => getPath(override, meta.path) !== undefined,
      ).length;
    }
  }
  for (const source of Object.values(config.dataSources)) {
    if (source.kind !== 'derived') continue;
    if (source.upColor !== undefined) count += 1;
    if (source.downColor !== undefined) count += 1;
  }
  return count;
}

/** True when the series reads volume (its bars come from the "Add volume" helper). */
export function isVolumeSeries(config: StudioConfig, series: SeriesConfig): boolean {
  return !isOhlcType(series.type) && isVolumeSource(config.dataSources[series.dataSourceId]);
}

/** Names for the series list: the title, else the type ("Volume" for volume bars), numbered. */
export function seriesNames(config: StudioConfig): Map<string, string> {
  const names = new Map<string, string>();
  const counts = new Map<string, number>();
  for (const series of config.series) {
    if (series.options.title) {
      names.set(series.id, series.options.title);
      continue;
    }
    const base = isVolumeSeries(config, series) ? 'Volume' : series.type;
    const count = (counts.get(base) ?? 0) + 1;
    counts.set(base, count);
    names.set(series.id, count === 1 ? base : `${base} ${String(count)}`);
  }
  return names;
}

/** Whether the Series & panes section has anything to show under the filter. */
export function seriesSectionMatches(config: StudioConfig, filter: OptionFilter): boolean {
  if (!isFiltering(filter)) return true;
  const names = seriesNames(config);
  return config.series.some((series) => {
    const rows = seriesRows(config, series, filter, names.get(series.id) ?? series.type);
    return rows.options.length > 0 || (rows.scale?.options.length ?? 0) > 0;
  });
}

/** The Binance sources of a config with their ids (v1 has one). */
export function binanceSources(config: StudioConfig): [string, BinanceSourceConfig][] {
  return Object.entries(config.dataSources).filter(
    (entry): entry is [string, BinanceSourceConfig] => entry[1].kind === 'binance',
  );
}

/** Changed values in the Data section: interval, number of candles, pinned end. */
export function dataModifiedCount(config: StudioConfig): number {
  let count = 0;
  for (const [, source] of binanceSources(config)) {
    if (source.interval !== DEFAULT_DATA_WINDOW.interval) count += 1;
    if (source.limit !== DEFAULT_DATA_WINDOW.limit) count += 1;
    if (source.endTime !== undefined) count += 1;
  }
  return count;
}

/** Markers, price lines and markers options of every series. */
export function annotationCount(config: StudioConfig): number {
  let count = 0;
  for (const series of config.series) {
    count += series.markers.length + series.priceLines.length;
    if (series.markers.length > 0) count += Object.keys(series.markersOptions ?? {}).length;
  }
  return count;
}

/** Panes with a text watermark. */
export function watermarkCount(config: StudioConfig): number {
  return config.panes.filter((pane) => pane.watermark !== undefined).length;
}

/** The sections with their own editors instead of a list of chart options. */
export type CustomSectionId = Extract<SectionId, 'presets' | 'data' | 'annotations' | 'watermark'>;

/** What the search box finds these sections by, besides their options' labels and paths. */
const SECTION_WORDS: Record<CustomSectionId, string> = {
  presets:
    'looks theme themes dark light minimal terminal pastel high contrast colors saved charts save open import export file json config',
  data: 'binance btcusdt symbol interval candles limit klines window pin end time refresh snapshot',
  annotations:
    'markers price lines createSeriesMarkers createPriceLine buy sell arrow time position shape',
  watermark: 'text watermark createTextWatermark pane lines font',
};

const SECTION_OPTIONS: Record<CustomSectionId, readonly OptionMeta[]> = {
  presets: [],
  data: [],
  annotations: [...MARKERS_OPTIONS, ...PRICE_LINE_OPTIONS],
  watermark: [...WATERMARK_OPTIONS, ...WATERMARK_LINE_OPTIONS],
};

/**
 * Whether a section with its own editors shows under the filter: its title, its words or one of
 * its options match the search, and it has changes when "modified only" is on.
 */
export function customSectionMatches(
  id: CustomSectionId,
  filter: OptionFilter,
  modified: number,
): boolean {
  if (filter.modifiedOnly && modified === 0) return false;
  const words = filter.query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const title = SECTIONS.find((section) => section.id === id)?.title ?? '';
  const haystack = [
    title,
    SECTION_WORDS[id],
    ...SECTION_OPTIONS[id].flatMap((meta) => [meta.label, meta.path]),
  ]
    .join(' ')
    .toLowerCase();
  return words.every((word) => haystack.includes(word));
}
