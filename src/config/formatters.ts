import {
  TickMarkType,
  type BarPrice,
  type TickMarkFormatter,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';

import { isPlainObject, type PlainObject } from './paths.ts';
import type { ChartOptionsPatch } from './types.ts';

/**
 * Formatter presets: function-valued options stored as data (a config is JSON). They sit in the
 * config at the option they set, e.g. `chart.localization.priceFormatter`. The plan takes them out
 * of the chart options; the preview builds the functions and the code generators print them, both
 * from the same `Intl` options below, so the two can't format differently.
 */

export const PRICE_PRESETS = ['currency', 'compact', 'decimal', 'percent'] as const;
export type PricePreset = (typeof PRICE_PRESETS)[number];

/** `localization.priceFormatter` as data: an `Intl.NumberFormat` preset. */
export interface PriceFormatterSpec {
  preset: PricePreset;
  /** ISO 4217 code such as `'USD'`, for the currency preset. */
  currency?: string;
  /** Digits after the decimal point. */
  decimals: number;
}

export const DATE_STYLES = ['short', 'medium', 'long', 'full'] as const;
export type DateStyle = (typeof DATE_STYLES)[number];

export const TIME_STYLES = ['none', 'short', 'medium'] as const;
export type TimeStyle = (typeof TIME_STYLES)[number];

/** The viewer's own time zone (the code leaves `timeZone` out). */
export const LOCAL_TIME_ZONE = 'local';

/**
 * `localization.timeFormatter` (the crosshair's time label) and `timeScale.tickMarkFormatter` (the
 * time axis) as data: both show times in one time zone instead of UTC.
 */
export interface TimeFormatterSpec {
  /** An IANA time zone such as `'America/New_York'`, or `'local'`. */
  timeZone: string;
  /** The date in the crosshair label. */
  dateStyle: DateStyle;
  /** The time of day in the crosshair label: none, hours and minutes, or with seconds. */
  timeStyle: TimeStyle;
  /** A 12-hour clock with AM/PM instead of 24 hours. */
  hour12: boolean;
}

export const PRICE_FORMATTER_PATH = 'localization.priceFormatter';
export const TIME_FORMATTER_PATH = 'localization.timeFormatter';
/** Set along with the time formatter, so the axis and the crosshair agree. */
export const TICK_MARK_FORMATTER_PATH = 'timeScale.tickMarkFormatter';

export const DEFAULT_PRICE_FORMATTER: PriceFormatterSpec = {
  preset: 'currency',
  currency: 'USD',
  decimals: 2,
};

export const DEFAULT_TIME_FORMATTER: TimeFormatterSpec = {
  timeZone: LOCAL_TIME_ZONE,
  dateStyle: 'medium',
  timeStyle: 'short',
  hour12: false,
};

const MAX_DECIMALS = 8;

function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (values as readonly string[]).includes(value);
}

export function isValidCurrency(code: string): boolean {
  if (!/^[A-Za-z]{3}$/.test(code)) return false;
  try {
    new Intl.NumberFormat(undefined, { style: 'currency', currency: code });
    return true;
  } catch {
    return false;
  }
}

export function isValidTimeZone(zone: string): boolean {
  if (zone === LOCAL_TIME_ZONE) return true;
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** The preset in canonical form, or undefined when it isn't a valid preset. */
export function normalizePriceFormatter(value: unknown): PriceFormatterSpec | undefined {
  if (!isPlainObject(value) || !isOneOf(PRICE_PRESETS, value.preset)) return undefined;
  const decimals = Number(value.decimals);
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > MAX_DECIMALS) return undefined;
  if (value.preset !== 'currency') return { preset: value.preset, decimals };
  const currency = typeof value.currency === 'string' ? value.currency.toUpperCase() : '';
  if (!isValidCurrency(currency)) return undefined;
  return { preset: 'currency', currency, decimals };
}

/** The preset in canonical form, or undefined when it isn't a valid preset. */
export function normalizeTimeFormatter(value: unknown): TimeFormatterSpec | undefined {
  if (!isPlainObject(value)) return undefined;
  const { timeZone, dateStyle, timeStyle, hour12 } = value;
  if (typeof timeZone !== 'string' || !isValidTimeZone(timeZone)) return undefined;
  if (!isOneOf(DATE_STYLES, dateStyle) || !isOneOf(TIME_STYLES, timeStyle)) return undefined;
  if (typeof hour12 !== 'boolean') return undefined;
  return { timeZone, dateStyle, timeStyle, hour12 };
}

/** `Intl.NumberFormat` options for a price preset. Codegen prints them in this key order. */
export function numberFormatOptions(spec: PriceFormatterSpec): Intl.NumberFormatOptions {
  const digits = { minimumFractionDigits: spec.decimals, maximumFractionDigits: spec.decimals };
  switch (spec.preset) {
    case 'currency':
      return { style: 'currency', currency: spec.currency ?? 'USD', ...digits };
    case 'compact':
      return { notation: 'compact', ...digits };
    case 'decimal':
      return digits;
    case 'percent':
      return { style: 'unit', unit: 'percent', ...digits };
  }
}

/** The `timeZone` option, or undefined for the viewer's own. */
export function timeZoneOption(spec: TimeFormatterSpec): string | undefined {
  return spec.timeZone === LOCAL_TIME_ZONE ? undefined : spec.timeZone;
}

/** `Intl.DateTimeFormat` options for the crosshair's time label, without the time zone. */
export function crosshairTimeOptions(spec: TimeFormatterSpec): Intl.DateTimeFormatOptions {
  return spec.timeStyle === 'none'
    ? { dateStyle: spec.dateStyle }
    : { dateStyle: spec.dateStyle, timeStyle: spec.timeStyle, hour12: spec.hour12 };
}

/** Tick mark types in enum order. */
export const TICK_MARK_TYPES = [
  TickMarkType.Year,
  TickMarkType.Month,
  TickMarkType.DayOfMonth,
  TickMarkType.Time,
  TickMarkType.TimeWithSeconds,
] as const;

/**
 * The library's own tick mark formats (see `defaultTickMarkFormatter`), with the preset's clock.
 * Only the time zone differs from the default labels.
 */
export function tickMarkFormatOptions(
  spec: TimeFormatterSpec,
): Record<TickMarkType, Intl.DateTimeFormatOptions> {
  return {
    [TickMarkType.Year]: { year: 'numeric' },
    [TickMarkType.Month]: { month: 'short' },
    [TickMarkType.DayOfMonth]: { day: 'numeric' },
    [TickMarkType.Time]: { hour: '2-digit', minute: '2-digit', hour12: spec.hour12 },
    [TickMarkType.TimeWithSeconds]: {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: spec.hour12,
    },
  };
}

/** The formatters of a chart, ready to build: each preset with the locale it formats for. */
export interface FormatterPlan {
  price?: { spec: PriceFormatterSpec; locale: string | undefined };
  time?: { spec: TimeFormatterSpec; locale: string | undefined };
}

/**
 * Splits the chart options of a config into plain options and formatter presets. The presets use
 * the chart's locale when it's set, else the browser's (as the library does for dates).
 */
export function splitFormatters(chart: ChartOptionsPatch): {
  chart: ChartOptionsPatch;
  formatters: FormatterPlan;
} {
  const localization = chart.localization as PlainObject | undefined;
  const price = normalizePriceFormatter(localization?.priceFormatter);
  const time = normalizeTimeFormatter(localization?.timeFormatter);
  if (
    !localization ||
    (!('priceFormatter' in localization) && !('timeFormatter' in localization))
  ) {
    return { chart, formatters: {} };
  }
  const { priceFormatter: _price, timeFormatter: _time, ...rest } = localization;
  const plain: ChartOptionsPatch = { ...chart, localization: rest };
  if (Object.keys(rest).length === 0) delete plain.localization;
  const locale = typeof rest.locale === 'string' ? rest.locale : undefined;
  const formatters: FormatterPlan = {};
  if (price) formatters.price = { spec: price, locale };
  if (time) formatters.time = { spec: time, locale };
  return { chart: plain, formatters };
}

function toDate(time: Time): Date {
  // The studio only plots UTC timestamps (seconds), never business days.
  return new Date((time as UTCTimestamp) * 1000);
}

export function buildPriceFormatter(
  spec: PriceFormatterSpec,
  locale: string | undefined,
): (price: BarPrice) => string {
  const format = new Intl.NumberFormat(locale, numberFormatOptions(spec));
  return (price) => format.format(price);
}

export function buildTimeFormatter(
  spec: TimeFormatterSpec,
  locale: string | undefined,
): (time: Time) => string {
  const timeZone = timeZoneOption(spec);
  const format = new Intl.DateTimeFormat(locale, {
    ...(timeZone === undefined ? {} : { timeZone }),
    ...crosshairTimeOptions(spec),
  });
  return (time) => format.format(toDate(time));
}

export function buildTickMarkFormatter(spec: TimeFormatterSpec): TickMarkFormatter {
  const formats = tickMarkFormatOptions(spec);
  const timeZone = timeZoneOption(spec);
  return (time, tickMarkType, locale) =>
    toDate(time).toLocaleString(locale, {
      ...formats[tickMarkType],
      ...(timeZone === undefined ? {} : { timeZone }),
    });
}

/** The function-valued chart options the formatters set, for `createChart`/`applyOptions`. */
export function formatterOptions(formatters: FormatterPlan): ChartOptionsPatch {
  const options: ChartOptionsPatch = {};
  const { price, time } = formatters;
  if (price || time) {
    options.localization = {
      ...(price ? { priceFormatter: buildPriceFormatter(price.spec, price.locale) } : {}),
      ...(time ? { timeFormatter: buildTimeFormatter(time.spec, time.locale) } : {}),
    };
  }
  if (time) options.timeScale = { tickMarkFormatter: buildTickMarkFormatter(time.spec) };
  return options;
}
