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

import type { ExtractedOption, OptionsFile } from './extracted.ts';
import generatedJson from './generated/options.json' with { type: 'json' };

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

/** Enum-typed option paths, from the generated registry (plus the background union's `type`). */
function enumPaths(options: readonly ExtractedOption[]): Record<string, EnumRef> {
  const paths: Record<string, EnumRef> = {};
  for (const option of options) {
    if (option.type.kind === 'enum' && isEnumRef(option.type.name))
      paths[option.path] = option.type.name;
  }
  return paths;
}

export function isEnumRef(name: string): name is EnumRef {
  return name in ENUMS;
}

const generated = generatedJson as OptionsFile;

/** Chart option paths whose values are enums. */
export const CHART_ENUM_PATHS: Readonly<Record<string, EnumRef>> = {
  ...enumPaths(generated.chart),
  'layout.background.type': 'ColorType',
};

/** Series option keys whose values are enums (the same for every series type). */
export const SERIES_ENUM_KEYS: Readonly<Record<string, EnumRef>> = enumPaths(
  Object.values(generated.series).flat(),
);

/** Price scale option paths whose values are enums (for `priceScale().applyOptions()`). */
export const PRICE_SCALE_ENUM_PATHS: Readonly<Record<string, EnumRef>> = enumPaths(
  generated.priceScale,
);

/** Price line option keys whose values are enums (for `createPriceLine()`). */
export const PRICE_LINE_ENUM_KEYS: Readonly<Record<string, EnumRef>> = enumPaths(
  generated.priceLine,
);
