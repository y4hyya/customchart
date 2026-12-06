import { CREATION_ONLY_CHART_PATHS } from '../config/library.ts';
import type { SeriesType } from '../config/types.ts';
import {
  CURATED_MARKERS_OPTIONS,
  CURATED_PRICE_LINE_OPTIONS,
  CURATED_WATERMARK_LINE_OPTIONS,
  CURATED_WATERMARK_OPTIONS,
} from './annotations.ts';
import { CURATED_CHART_OPTIONS } from './curated.ts';
import type { ExtractedOption, OptionsFile } from './extracted.ts';
import generatedJson from './generated/options.json' with { type: 'json' };
import { CURATED_OVERLAY_SCALE_OPTIONS, CURATED_SERIES_OPTIONS } from './series.ts';
import { SECTIONS, type CuratedOption, type OptionMeta, type SectionId } from './types.ts';

export const GENERATED = generatedJson as OptionsFile;

const DOCS_URL = 'https://tradingview.github.io/lightweight-charts/docs/api/interfaces';

function byPath(options: readonly ExtractedOption[]): Map<string, ExtractedOption> {
  return new Map(options.map((option) => [option.path, option]));
}

function toMeta(
  curated: CuratedOption,
  extractedOptions: ReadonlyMap<string, ExtractedOption>,
  creationOnly: readonly string[] = [],
): OptionMeta {
  const extracted = extractedOptions.get(curated.path);
  if (!extracted) {
    throw new Error(`Curated option ${curated.path} is not in the typings. Run extract-options.`);
  }
  return {
    ...curated,
    description: curated.description ?? extracted.description,
    docsUrl: `${DOCS_URL}/${extracted.interface}#${extracted.property.toLowerCase()}`,
    defaultText: extracted.defaultValue,
    recreate: extracted.optional || creationOnly.includes(curated.path),
  };
}

const extractedChartOptions = byPath(GENERATED.chart);

/** Every chart option the UI shows, in display order. */
export const CHART_OPTIONS: readonly OptionMeta[] = CURATED_CHART_OPTIONS.map((curated) =>
  toMeta(curated, extractedChartOptions, CREATION_ONLY_CHART_PATHS),
);

/** A series option with the series types that have it. */
export interface SeriesOptionMeta extends OptionMeta {
  types: readonly SeriesType[];
}

/** Every series option the UI shows, in display order. */
export const SERIES_OPTIONS: readonly SeriesOptionMeta[] = CURATED_SERIES_OPTIONS.map(
  ({ types, ...curated }) => {
    // Shared options are declared by the same interface for every type; read them from the first.
    const extracted = byPath(GENERATED.series[types[0] ?? 'Line']);
    return { ...toMeta({ ...curated, section: 'series' }, extracted), types };
  },
);

/** The series options a series type shows, in display order. */
export function seriesOptionsFor(type: SeriesType): SeriesOptionMeta[] {
  return SERIES_OPTIONS.filter((option) => option.types.includes(type));
}

/** Options of an overlay price scale (per pane), in display order. */
export const OVERLAY_SCALE_OPTIONS: readonly OptionMeta[] = CURATED_OVERLAY_SCALE_OPTIONS.map(
  (curated) =>
    toMeta({ ...curated, section: 'series', group: 'Overlay scale' }, byPath(GENERATED.priceScale)),
);

/** Options of one price line (`createPriceLine`), without its price. */
export const PRICE_LINE_OPTIONS: readonly OptionMeta[] = CURATED_PRICE_LINE_OPTIONS.map((curated) =>
  toMeta(curated, byPath(GENERATED.priceLine)),
);

/** Options of a series' markers plugin (`createSeriesMarkers`). */
export const MARKERS_OPTIONS: readonly OptionMeta[] = CURATED_MARKERS_OPTIONS.map((curated) =>
  toMeta(curated, byPath(GENERATED.seriesMarkers)),
);

/** Options of a pane's text watermark (`createTextWatermark`), without its lines. */
export const WATERMARK_OPTIONS: readonly OptionMeta[] = CURATED_WATERMARK_OPTIONS.map((curated) =>
  toMeta(curated, byPath(GENERATED.textWatermark)),
);

/** Options of one line of a text watermark. */
export const WATERMARK_LINE_OPTIONS: readonly OptionMeta[] = CURATED_WATERMARK_LINE_OPTIONS.map(
  (curated) => toMeta(curated, byPath(GENERATED.textWatermarkLine)),
);

function optionKeys(type: SeriesType): ReadonlySet<string> {
  return new Set(GENERATED.series[type].map((option) => option.path.split('.')[0] ?? option.path));
}

/** Top-level option keys of each series type, from the typings. */
export const SERIES_OPTION_KEYS: Readonly<Record<SeriesType, ReadonlySet<string>>> = {
  Candlestick: optionKeys('Candlestick'),
  Bar: optionKeys('Bar'),
  Line: optionKeys('Line'),
  Area: optionKeys('Area'),
  Baseline: optionKeys('Baseline'),
  Histogram: optionKeys('Histogram'),
};

export interface SectionOptions {
  id: SectionId;
  title: string;
  options: OptionMeta[];
}

export function optionsBySection(options: readonly OptionMeta[]): SectionOptions[] {
  return SECTIONS.map((section) => ({
    ...section,
    options: options.filter((option) => option.section === section.id),
  })).filter((section) => section.options.length > 0);
}

/**
 * Case-insensitive match of every word against label, group, section, path and description.
 * `context` adds words that describe where the option is shown (e.g. the series type).
 */
export function matchesSearch(option: OptionMeta, query: string, context = ''): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const section = SECTIONS.find((item) => item.id === option.section)?.title ?? '';
  const haystack = [
    option.label,
    option.group ?? '',
    section,
    option.path,
    option.description,
    context,
  ]
    .join(' ')
    .toLowerCase();
  return words.every((word) => haystack.includes(word));
}

export { SECTIONS };
export type { OptionMeta, SectionId };
