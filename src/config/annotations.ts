import type {
  CreatePriceLineOptions,
  DeepPartial,
  PriceLineOptions,
  SeriesMarker,
  SeriesMarkerPosition,
  SeriesMarkerPricePosition,
  SeriesMarkerShape,
  SeriesMarkersOptions,
  TextWatermarkLineOptions,
  TextWatermarkOptions,
  UTCTimestamp,
} from 'lightweight-charts';

import { deepEqual, isPlainObject, type PlainObject } from './paths.ts';
import type { MarkerConfig, PriceLineConfig } from './types.ts';

/**
 * Markers, price lines and text watermarks: validation and canonical form (only non-default
 * values, a fixed key order), plus the shape the library takes, without the editor's ids.
 */

export const MARKER_POSITIONS = [
  'aboveBar',
  'belowBar',
  'inBar',
  'atPriceTop',
  'atPriceMiddle',
  'atPriceBottom',
] as const satisfies readonly SeriesMarkerPosition[];

export const MARKER_SHAPES = [
  'arrowUp',
  'arrowDown',
  'circle',
  'square',
] as const satisfies readonly SeriesMarkerShape[];

/** `SeriesMarkerBase.size`'s default. */
export const DEFAULT_MARKER_SIZE = 1;

/** From the typings' `@defaultValue` tags (the plugin has no options getter). */
export const MARKERS_OPTIONS_DEFAULTS: SeriesMarkersOptions = { autoScale: true, zOrder: 'normal' };

export const MARKERS_Z_ORDERS = ['normal', 'aboveSeries', 'top'] as const;

/**
 * From the typings' `@defaultValue` tags; watermark plugins have no options getter. A unit test
 * keeps these in step with the typings.
 */
export const WATERMARK_DEFAULTS = {
  visible: true,
  horzAlign: 'center',
  vertAlign: 'center',
} as const satisfies Omit<TextWatermarkOptions, 'lines'>;

export const WATERMARK_LINE_DEFAULTS = {
  color: 'rgba(0, 0, 0, 0.5)',
  text: '',
  fontSize: 48,
  fontFamily: "-apple-system, BlinkMacSystemFont, 'Trebuchet MS', Roboto, Ubuntu, sans-serif",
  fontStyle: '',
} as const satisfies TextWatermarkLineOptions;

export type WatermarkConfig = DeepPartial<TextWatermarkOptions>;
export type WatermarkLineConfig = DeepPartial<TextWatermarkLineOptions>;

export function isPricePosition(
  position: SeriesMarkerPosition,
): position is SeriesMarkerPricePosition {
  return position === 'atPriceTop' || position === 'atPriceMiddle' || position === 'atPriceBottom';
}

function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (values as readonly string[]).includes(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * A marker in canonical form, or undefined when the library couldn't draw it (a price position
 * without a price throws).
 */
export function normalizeMarker(marker: MarkerConfig): MarkerConfig | undefined {
  const { id, time, position, shape, color, text, size, price } = marker;
  if (typeof id !== 'string' || !isFiniteNumber(time) || typeof color !== 'string') {
    return undefined;
  }
  if (!isOneOf(MARKER_POSITIONS, position) || !isOneOf(MARKER_SHAPES, shape)) return undefined;
  const extras = {
    ...(typeof text === 'string' && text !== '' ? { text } : {}),
    ...(isFiniteNumber(size) && size > 0 && size !== DEFAULT_MARKER_SIZE ? { size } : {}),
  };
  if (isPricePosition(position)) {
    if (!isFiniteNumber(price)) return undefined;
    return { id, time, position, shape, color, ...extras, price };
  }
  return { id, time, position, shape, color, ...extras };
}

/** Valid markers in time order (the order the library expects), keeping the order of equal times. */
export function normalizeMarkers(markers: readonly MarkerConfig[]): MarkerConfig[] {
  return markers
    .map(normalizeMarker)
    .filter((marker): marker is MarkerConfig => marker !== undefined)
    .sort((a, b) => a.time - b.time);
}

/** A marker as `createSeriesMarkers` takes it: no id, keys in the typings' order. */
export function libraryMarker(marker: MarkerConfig): SeriesMarker<UTCTimestamp> {
  const { time, position, shape, color, text, size, price } = marker;
  const extras = {
    ...(text === undefined ? {} : { text }),
    ...(size === undefined ? {} : { size }),
  };
  if (isPricePosition(position)) {
    return { time, position, shape, color, ...extras, price: price ?? 0 };
  }
  return { time, position, shape, color, ...extras };
}

export function normalizeMarkersOptions(
  options: Partial<SeriesMarkersOptions> | undefined,
): Partial<SeriesMarkersOptions> | undefined {
  if (!options) return undefined;
  const result: Partial<SeriesMarkersOptions> = {};
  const { autoScale, zOrder } = options;
  if (typeof autoScale === 'boolean' && autoScale !== MARKERS_OPTIONS_DEFAULTS.autoScale) {
    result.autoScale = autoScale;
  }
  if (isOneOf(MARKERS_Z_ORDERS, zOrder) && zOrder !== MARKERS_OPTIONS_DEFAULTS.zOrder) {
    result.zOrder = zOrder;
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

/** A price line with only the options that differ from the library's defaults. */
export function normalizePriceLine(
  line: PriceLineConfig,
  defaults: Omit<PriceLineOptions, 'price'>,
): PriceLineConfig | undefined {
  if (typeof line.id !== 'string' || !isFiniteNumber(line.price)) return undefined;
  const result: PlainObject = { id: line.id, price: line.price };
  const source = line as PlainObject;
  for (const [key, fallback] of Object.entries(defaults)) {
    // The library's own `id` option is for hit tests; the editor's id stays out of the export.
    if (key === 'id') continue;
    const value = source[key];
    if (value !== undefined && !deepEqual(value, fallback)) result[key] = value;
  }
  return result as PriceLineConfig;
}

/** A price line as `createPriceLine` takes it: without the editor's id. */
export function libraryPriceLine(line: PriceLineConfig): CreatePriceLineOptions {
  const { id: _id, ...options } = line;
  return options;
}

function normalizeWatermarkLine(line: unknown): WatermarkLineConfig | undefined {
  if (!isPlainObject(line)) return undefined;
  const result: PlainObject = { text: typeof line.text === 'string' ? line.text : '' };
  const keys = ['color', 'fontSize', 'lineHeight', 'fontFamily', 'fontStyle'] as const;
  const defaults: PlainObject = WATERMARK_LINE_DEFAULTS;
  for (const key of keys) {
    const value = line[key];
    const valid =
      key === 'fontSize' || key === 'lineHeight'
        ? isFiniteNumber(value) && value > 0
        : typeof value === 'string';
    if (valid && value !== defaults[key]) result[key] = value;
  }
  return result;
}

/** A watermark with only non-default values; undefined when it has no lines (nothing to draw). */
export function normalizeWatermark(watermark: unknown): WatermarkConfig | undefined {
  if (!isPlainObject(watermark) || !Array.isArray(watermark.lines)) return undefined;
  const lines = watermark.lines
    .map(normalizeWatermarkLine)
    .filter((line): line is WatermarkLineConfig => line !== undefined);
  if (lines.length === 0) return undefined;
  const result: WatermarkConfig = {};
  if (typeof watermark.visible === 'boolean' && watermark.visible !== WATERMARK_DEFAULTS.visible) {
    result.visible = watermark.visible;
  }
  if (
    isOneOf(['left', 'center', 'right'] as const, watermark.horzAlign) &&
    watermark.horzAlign !== WATERMARK_DEFAULTS.horzAlign
  ) {
    result.horzAlign = watermark.horzAlign;
  }
  if (
    isOneOf(['top', 'center', 'bottom'] as const, watermark.vertAlign) &&
    watermark.vertAlign !== WATERMARK_DEFAULTS.vertAlign
  ) {
    result.vertAlign = watermark.vertAlign;
  }
  result.lines = lines;
  return result;
}
