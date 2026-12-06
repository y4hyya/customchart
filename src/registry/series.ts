import { SERIES_TYPES, type SeriesType } from '../config/types.ts';
import type { ControlSpec } from './types.ts';

/** The UI half of a series option's metadata. Paths are relative to the series options. */
export interface CuratedSeriesOption {
  path: string;
  /** The series types that have this option. */
  types: readonly SeriesType[];
  group: string;
  label: string;
  control: ControlSpec;
}

const color: ControlSpec = { kind: 'color' };
const toggle: ControlSpec = { kind: 'toggle' };
const lineStyle: ControlSpec = { kind: 'enum', enum: 'LineStyle' };
const lineWidth: ControlSpec = { kind: 'select', options: [1, 2, 3, 4] };
const pixels = (max: number): ControlSpec => ({ kind: 'number', min: 0, max, step: 1, unit: 'px' });
const price: ControlSpec = { kind: 'number', min: 0, max: 10_000_000, step: 1 };

const ALL = SERIES_TYPES;
const LINES: readonly SeriesType[] = ['Line', 'Area', 'Baseline'];

function entries(
  types: readonly SeriesType[],
  group: string,
  list: [string, string, ControlSpec][],
): CuratedSeriesOption[] {
  return list.map(([path, label, control]) => ({ path, types, group, label, control }));
}

/** The line options Line, Area and Baseline share, after each type's own colors. */
const lineStyleOptions = (types: readonly SeriesType[]) =>
  entries(types, 'Style', [
    ['lineWidth', 'Line width', lineWidth],
    ['lineStyle', 'Line style', lineStyle],
    ['lineType', 'Line type', { kind: 'enum', enum: 'LineType' }],
    ['lineVisible', 'Line', toggle],
  ]);

/** Every series option the UI shows, in display order. */
export const CURATED_SERIES_OPTIONS: readonly CuratedSeriesOption[] = [
  ...entries(ALL, 'General', [
    ['title', 'Title', { kind: 'text' }],
    ['visible', 'Visible', toggle],
  ]),

  ...entries(['Candlestick'], 'Style', [
    ['upColor', 'Up color', color],
    ['downColor', 'Down color', color],
    ['wickVisible', 'Wicks', toggle],
    ['wickUpColor', 'Wick up', color],
    ['wickDownColor', 'Wick down', color],
    ['borderVisible', 'Borders', toggle],
    ['borderUpColor', 'Border up', color],
    ['borderDownColor', 'Border down', color],
  ]),
  ...entries(['Bar'], 'Style', [
    ['upColor', 'Up color', color],
    ['downColor', 'Down color', color],
    ['openVisible', 'Open tick', toggle],
    ['thinBars', 'Thin bars', toggle],
  ]),
  ...entries(['Line'], 'Style', [['color', 'Color', color]]),
  ...lineStyleOptions(['Line']),
  ...entries(['Area'], 'Style', [
    ['lineColor', 'Line color', color],
    ['topColor', 'Top fill', color],
    ['bottomColor', 'Bottom fill', color],
    ['invertFilledArea', 'Fill above line', toggle],
    ['relativeGradient', 'Relative gradient', toggle],
  ]),
  ...lineStyleOptions(['Area']),
  ...entries(['Baseline'], 'Style', [
    ['baseValue.price', 'Base value', price],
    ['relativeGradient', 'Relative gradient', toggle],
  ]),
  ...lineStyleOptions(['Baseline']),
  ...entries(['Baseline'], 'Above base', [
    ['topLineColor', 'Line', color],
    ['topFillColor1', 'Fill (top)', color],
    ['topFillColor2', 'Fill (at base)', color],
  ]),
  ...entries(['Baseline'], 'Below base', [
    ['bottomLineColor', 'Line', color],
    ['bottomFillColor1', 'Fill (at base)', color],
    ['bottomFillColor2', 'Fill (bottom)', color],
  ]),
  ...entries(['Histogram'], 'Style', [
    ['color', 'Color', color],
    ['base', 'Base', price],
  ]),

  ...entries(LINES, 'Point markers', [
    ['pointMarkersVisible', 'Visible', toggle],
    ['pointMarkersRadius', 'Radius', { kind: 'number', min: 1, max: 10, step: 0.5, unit: 'px' }],
  ]),
  ...entries(LINES, 'Crosshair marker', [
    ['crosshairMarkerVisible', 'Visible', toggle],
    ['crosshairMarkerRadius', 'Radius', pixels(20)],
    ['crosshairMarkerBorderWidth', 'Border width', pixels(10)],
    ['crosshairMarkerBorderColor', 'Border color', color],
    ['crosshairMarkerBackgroundColor', 'Fill color', color],
  ]),

  ...entries(ALL, 'Last value', [['lastValueVisible', 'Label', toggle]]),
  ...entries(LINES, 'Last value', [
    ['lastPriceAnimation', 'Animation', { kind: 'enum', enum: 'LastPriceAnimationMode' }],
  ]),
  ...entries(ALL, 'Price line', [
    ['priceLineVisible', 'Visible', toggle],
    ['priceLineSource', 'Source', { kind: 'enum', enum: 'PriceLineSource' }],
    ['priceLineColor', 'Color', color],
    ['priceLineWidth', 'Width', lineWidth],
    ['priceLineStyle', 'Style', lineStyle],
  ]),
  ...entries(ALL, 'Price format', [['priceFormat', 'Type', { kind: 'priceFormat' }]]),
  ...entries(ALL, 'Base line', [
    ['baseLineVisible', 'Visible', toggle],
    ['baseLineColor', 'Color', color],
    ['baseLineWidth', 'Width', lineWidth],
    ['baseLineStyle', 'Style', lineStyle],
  ]),
  ...entries(ALL, 'Advanced', [
    ['hitTestTolerance', 'Hover tolerance', pixels(20)],
    ['conflationThresholdFactor', 'Conflation', { kind: 'number', min: 0.1, max: 10, step: 0.1 }],
  ]),
];

/** Series options the UI deliberately leaves out, and why. The registry test keeps this honest. */
export const EXCLUDED_SERIES_OPTIONS: Readonly<Record<string, string>> = {
  priceScaleId: "Chosen with the series' price scale picker.",
  autoscaleInfoProvider: 'Takes a function; out of scope for a visual editor.',
  'baseValue.type': "'price' is the only base value type.",
  borderColor:
    'Only used when the series is created, to overwrite both border colors; set those instead.',
  wickColor:
    'Only used when the series is created, to overwrite both wick colors; set those instead.',
};

/** Options of an overlay price scale, edited per pane. Paths are relative to `PriceScaleOptions`. */
export const CURATED_OVERLAY_SCALE_OPTIONS: readonly {
  path: string;
  label: string;
  control: ControlSpec;
}[] = [
  {
    path: 'scaleMargins.top',
    label: 'Top margin',
    control: { kind: 'number', min: 0, max: 0.9, step: 0.01, slider: true },
  },
  {
    path: 'scaleMargins.bottom',
    label: 'Bottom margin',
    control: { kind: 'number', min: 0, max: 0.9, step: 0.01, slider: true },
  },
  { path: 'mode', label: 'Mode', control: { kind: 'enum', enum: 'PriceScaleMode' } },
  { path: 'invertScale', label: 'Inverted', control: { kind: 'toggle' } },
];
