import type { ControlSpec, CuratedOption, SectionId } from './types.ts';

const color: ControlSpec = { kind: 'color' };
const toggle: ControlSpec = { kind: 'toggle' };
const lineStyle: ControlSpec = { kind: 'enum', enum: 'LineStyle' };
const lineWidth: ControlSpec = { kind: 'select', options: [1, 2, 3, 4] };
const margin: ControlSpec = { kind: 'number', min: 0, max: 0.9, step: 0.01, slider: true };

function inSection(
  section: SectionId,
  group: string | undefined,
  entries: [string, string, ControlSpec][],
) {
  return entries.map(([path, label, control]): CuratedOption => ({
    path,
    section,
    group,
    label,
    control,
  }));
}

function priceScale(
  id: 'rightPriceScale' | 'leftPriceScale' | 'overlayPriceScales',
  group: string,
) {
  const overlay = id === 'overlayPriceScales';
  return inSection('priceScales', group, [
    ...(overlay
      ? []
      : ([
          [`${id}.visible`, 'Visible', toggle],
          [`${id}.autoScale`, 'Auto scale', toggle],
        ] satisfies [string, string, ControlSpec][])),
    [`${id}.mode`, 'Mode', { kind: 'enum', enum: 'PriceScaleMode' }],
    [`${id}.invertScale`, 'Inverted', toggle],
    [`${id}.alignLabels`, 'Align labels', toggle],
    [`${id}.scaleMargins.top`, 'Top margin', margin],
    [`${id}.scaleMargins.bottom`, 'Bottom margin', margin],
    [`${id}.borderVisible`, 'Border', toggle],
    [`${id}.borderColor`, 'Border color', color],
    [`${id}.textColor`, 'Text color', color],
    [`${id}.entireTextOnly`, 'Entire labels only', toggle],
    [`${id}.ticksVisible`, 'Ticks', toggle],
    [`${id}.ensureEdgeTickMarksVisible`, 'Edge tick marks', toggle],
    [
      `${id}.minimumWidth`,
      'Minimum width',
      { kind: 'number', min: 0, max: 300, step: 1, unit: 'px' },
    ],
    [
      `${id}.tickMarkDensity`,
      'Tick density',
      { kind: 'number', min: 0.5, max: 10, step: 0.5, slider: true },
    ],
  ]);
}

function crosshairLine(id: 'vertLine' | 'horzLine', group: string) {
  return inSection('crosshair', group, [
    [`crosshair.${id}.visible`, 'Visible', toggle],
    [`crosshair.${id}.color`, 'Color', color],
    [`crosshair.${id}.width`, 'Width', lineWidth],
    [`crosshair.${id}.style`, 'Style', lineStyle],
    [`crosshair.${id}.labelVisible`, 'Label', toggle],
    [`crosshair.${id}.labelBackgroundColor`, 'Label background', color],
  ]);
}

function gridLines(id: 'vertLines' | 'horzLines', group: string) {
  return inSection('grid', group, [
    [`grid.${id}.visible`, 'Visible', toggle],
    [`grid.${id}.color`, 'Color', color],
    [`grid.${id}.style`, 'Style', lineStyle],
  ]);
}

const FONT_STACKS = [
  "-apple-system, BlinkMacSystemFont, 'Trebuchet MS', Roboto, Ubuntu, sans-serif",
  "'Inter', system-ui, sans-serif",
  'system-ui, sans-serif',
  "ui-monospace, 'SF Mono', Menlo, Consolas, monospace",
  "Georgia, 'Times New Roman', serif",
];

const LOCALES = ['en-US', 'en-GB', 'de-DE', 'fr-FR', 'es-ES', 'ja-JP', 'zh-CN', 'tr-TR'];

const DATE_FORMATS = ["dd MMM 'yy", 'yyyy-MM-dd', 'dd.MM.yyyy', 'MM/dd/yyyy', 'dd MMM yyyy'];

/**
 * Every chart option the UI shows, in display order. Labels are short because the section and
 * group give the context. Descriptions, docs links and defaults come from the typings.
 */
export const CURATED_CHART_OPTIONS: readonly CuratedOption[] = [
  {
    path: 'layout.background',
    section: 'layout',
    label: 'Background',
    control: { kind: 'background' },
  },
  ...inSection('layout', undefined, [
    ['layout.textColor', 'Text color', color],
    ['layout.fontSize', 'Font size', { kind: 'number', min: 6, max: 32, step: 1, unit: 'px' }],
    ['layout.fontFamily', 'Font family', { kind: 'text', suggestions: FONT_STACKS }],
  ]),
  {
    path: 'layout.attributionLogo',
    section: 'layout',
    label: 'Attribution logo',
    control: toggle,
    notice: 'attribution',
  },
  ...inSection('layout', 'Pane separators', [
    ['layout.panes.separatorColor', 'Color', color],
    ['layout.panes.separatorHoverColor', 'Hover color', color],
    ['layout.panes.enableResize', 'Resizable', toggle],
  ]),

  ...gridLines('vertLines', 'Vertical lines'),
  ...gridLines('horzLines', 'Horizontal lines'),

  ...inSection('crosshair', undefined, [
    ['crosshair.mode', 'Mode', { kind: 'enum', enum: 'CrosshairMode' }],
    ['crosshair.doNotSnapToHiddenSeriesIndices', 'Skip hidden series', toggle],
  ]),
  ...crosshairLine('vertLine', 'Vertical line'),
  ...crosshairLine('horzLine', 'Horizontal line'),

  ...inSection('priceScales', undefined, [
    ['defaultVisiblePriceScaleId', 'Default scale', { kind: 'select', options: ['right', 'left'] }],
  ]),
  ...priceScale('rightPriceScale', 'Right scale'),
  ...priceScale('leftPriceScale', 'Left scale'),
  ...priceScale('overlayPriceScales', 'Overlay scales'),

  ...inSection('timeScale', undefined, [
    ['timeScale.visible', 'Visible', toggle],
    ['timeScale.timeVisible', 'Show time', toggle],
    ['timeScale.secondsVisible', 'Show seconds', toggle],
    ['timeScale.borderVisible', 'Border', toggle],
    ['timeScale.borderColor', 'Border color', color],
    ['timeScale.ticksVisible', 'Ticks', toggle],
    ['timeScale.allowBoldLabels', 'Bold labels', toggle],
    ['timeScale.uniformDistribution', 'Uniform ticks', toggle],
    [
      'timeScale.minimumHeight',
      'Minimum height',
      { kind: 'number', min: 0, max: 200, step: 1, unit: 'px' },
    ],
    [
      'timeScale.tickMarkMaxCharacterLength',
      'Max label length',
      { kind: 'number', min: 1, max: 30, step: 1 },
    ],
  ]),
  ...inSection('timeScale', 'Spacing', [
    [
      'timeScale.barSpacing',
      'Bar spacing',
      { kind: 'number', min: 0.5, max: 50, step: 0.5, slider: true, unit: 'px' },
    ],
    [
      'timeScale.minBarSpacing',
      'Min bar spacing',
      { kind: 'number', min: 0.1, max: 20, step: 0.1, unit: 'px' },
    ],
    [
      'timeScale.maxBarSpacing',
      'Max bar spacing',
      { kind: 'number', min: 0, max: 200, step: 1, unit: 'px' },
    ],
    [
      'timeScale.rightOffset',
      'Right offset',
      { kind: 'number', min: 0, max: 200, step: 1, unit: 'bars' },
    ],
    [
      'timeScale.rightOffsetPixels',
      'Right offset (px)',
      { kind: 'number', min: 0, max: 500, step: 1, unit: 'px' },
    ],
  ]),
  ...inSection('timeScale', 'Scrolling', [
    ['timeScale.fixLeftEdge', 'Fix left edge', toggle],
    ['timeScale.fixRightEdge', 'Fix right edge', toggle],
    ['timeScale.lockVisibleTimeRangeOnResize', 'Lock range on resize', toggle],
    ['timeScale.rightBarStaysOnScroll', 'Right bar stays', toggle],
    ['timeScale.shiftVisibleRangeOnNewBar', 'Shift on new bar', toggle],
    ['timeScale.allowShiftVisibleRangeOnWhitespaceReplacement', 'Shift on whitespace', toggle],
  ]),

  ...inSection('interaction', 'Scroll', [
    ['handleScroll.mouseWheel', 'Mouse wheel', toggle],
    ['handleScroll.pressedMouseMove', 'Drag', toggle],
    ['handleScroll.horzTouchDrag', 'Horizontal touch drag', toggle],
    ['handleScroll.vertTouchDrag', 'Vertical touch drag', toggle],
  ]),
  ...inSection('interaction', 'Zoom', [
    ['handleScale.mouseWheel', 'Mouse wheel', toggle],
    ['handleScale.pinch', 'Pinch', toggle],
    ['handleScale.axisPressedMouseMove.time', 'Drag time axis', toggle],
    ['handleScale.axisPressedMouseMove.price', 'Drag price axis', toggle],
    ['handleScale.axisDoubleClickReset.time', 'Double-click time axis', toggle],
    ['handleScale.axisDoubleClickReset.price', 'Double-click price axis', toggle],
  ]),
  ...inSection('interaction', 'Kinetic scroll', [
    ['kineticScroll.mouse', 'Mouse', toggle],
    ['kineticScroll.touch', 'Touch', toggle],
  ]),
  ...inSection('interaction', 'Tracking mode', [
    ['trackingMode.exitMode', 'Exit on', { kind: 'enum', enum: 'TrackingModeExitMode' }],
  ]),

  ...inSection('localization', undefined, [
    ['localization.locale', 'Locale', { kind: 'text', suggestions: LOCALES, validate: 'locale' }],
    ['localization.dateFormat', 'Date format', { kind: 'text', suggestions: DATE_FORMATS }],
  ]),
  {
    path: 'localization.priceFormatter',
    section: 'localization',
    label: 'Price format',
    control: { kind: 'priceFormatter' },
    description:
      'Formats every price on the chart (price scale, price labels and crosshair) with ' +
      'Intl.NumberFormat: as a currency, compact (95.1K), a plain number or a percentage, ' +
      'with a fixed number of decimals. The exported code builds the formatter function.',
  },
  {
    path: 'localization.timeFormatter',
    section: 'localization',
    label: 'Time zone',
    control: { kind: 'timeFormatter' },
    description:
      'Shows times in a time zone instead of UTC, on the time axis (timeScale.tickMarkFormatter) ' +
      "and in the crosshair's time label (localization.timeFormatter), with " +
      'Intl.DateTimeFormat. The exported code builds both formatter functions.',
  },

  ...inSection('advanced', undefined, [
    ['hoveredSeriesOnTop', 'Hovered series on top', toggle],
    ['layout.colorSpace', 'Color space', { kind: 'select', options: ['srgb', 'display-p3'] }],
    ['timeScale.ignoreWhitespaceIndices', 'Ignore whitespace', toggle],
  ]),
  ...inSection('advanced', 'Conflation', [
    ['timeScale.enableConflation', 'Enabled', toggle],
    [
      'timeScale.conflationThresholdFactor',
      'Threshold factor',
      { kind: 'number', min: 0.1, max: 10, step: 0.1 },
    ],
    ['timeScale.precomputeConflationOnInit', 'Precompute on init', toggle],
    [
      'timeScale.precomputeConflationPriority',
      'Precompute priority',
      { kind: 'select', options: ['background', 'user-visible', 'user-blocking'] },
    ],
  ]),
];

/** Chart options the UI deliberately leaves out, and why. The registry test keeps this honest. */
export const EXCLUDED_CHART_OPTIONS: Readonly<Record<string, string>> = {
  width: 'Sizing is a code export setting (autoSize or a fixed size).',
  height: 'Sizing is a code export setting (autoSize or a fixed size).',
  autoSize: 'Sizing is a code export setting (autoSize or a fixed size).',
  addDefaultPane: 'The studio always has a main pane.',
  'layout.colorParsers': 'Takes functions; out of scope for a visual editor.',
  'localization.tickmarksPriceFormatter':
    'Takes a function of all visible prices; the price format preset covers the common cases.',
  'localization.percentageFormatter':
    'Only used by percentage price scales; out of scope for the formatter presets.',
  'localization.tickmarksPercentageFormatter':
    'Only used by percentage price scales; out of scope for the formatter presets.',
  'timeScale.tickMarkFormatter': 'Set by the time zone preset (localization.timeFormatter).',
};
