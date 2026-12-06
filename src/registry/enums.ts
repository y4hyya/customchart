import {
  ColorType,
  CrosshairMode,
  LastPriceAnimationMode,
  LineStyle,
  LineType,
  PriceLineSource,
  PriceScaleMode,
  TrackingModeExitMode,
} from 'lightweight-charts';

/** The library's own enum objects: generated code names members exactly as they exist at runtime. */
export const ENUMS = {
  ColorType,
  CrosshairMode,
  LastPriceAnimationMode,
  LineStyle,
  LineType,
  PriceLineSource,
  PriceScaleMode,
  TrackingModeExitMode,
} as const;

export type EnumRef = keyof typeof ENUMS;

export interface EnumMember {
  name: string;
  value: number | string;
}

/** Members in declaration order. Numeric enums also map value → name at runtime; those keys are skipped. */
export function enumMembers(ref: EnumRef): EnumMember[] {
  return Object.entries(ENUMS[ref])
    .filter(([name]) => Number.isNaN(Number(name)))
    .map(([name, value]) => ({ name, value: value as number | string }));
}

export function enumMemberName(ref: EnumRef, value: unknown): string | undefined {
  return enumMembers(ref).find((member) => member.value === value)?.name;
}

/**
 * Chart option paths whose values are enums. Replaced by metadata generated from the typings in M2.
 */
export const CHART_ENUM_PATHS: Readonly<Record<string, EnumRef>> = {
  'layout.background.type': 'ColorType',
  'grid.vertLines.style': 'LineStyle',
  'grid.horzLines.style': 'LineStyle',
  'crosshair.mode': 'CrosshairMode',
  'crosshair.vertLine.style': 'LineStyle',
  'crosshair.horzLine.style': 'LineStyle',
  'leftPriceScale.mode': 'PriceScaleMode',
  'rightPriceScale.mode': 'PriceScaleMode',
  'overlayPriceScales.mode': 'PriceScaleMode',
  'trackingMode.exitMode': 'TrackingModeExitMode',
};

/** Series option keys whose values are enums (same meaning for every series type). */
export const SERIES_ENUM_KEYS: Readonly<Record<string, EnumRef>> = {
  priceLineSource: 'PriceLineSource',
  priceLineStyle: 'LineStyle',
  baseLineStyle: 'LineStyle',
  lineStyle: 'LineStyle',
  lineType: 'LineType',
  lastPriceAnimation: 'LastPriceAnimationMode',
  topLineStyle: 'LineStyle',
  bottomLineStyle: 'LineStyle',
};
