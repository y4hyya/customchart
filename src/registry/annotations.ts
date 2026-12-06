import type { ControlSpec, CuratedOption, SectionId } from './types.ts';

/**
 * Options of the annotations, shown with the same rows as chart options: price lines, the markers
 * plugin, text watermarks and their lines. Marker fields and a price line's price have their own
 * editors (they're required values without defaults).
 */

const color: ControlSpec = { kind: 'color' };
const toggle: ControlSpec = { kind: 'toggle' };

function entries(section: SectionId, items: [string, string, ControlSpec][]): CuratedOption[] {
  return items.map(([path, label, control]) => ({ path, section, label, control }));
}

export const CURATED_PRICE_LINE_OPTIONS = entries('annotations', [
  ['title', 'Title', { kind: 'text' }],
  ['color', 'Color', color],
  ['lineWidth', 'Width', { kind: 'select', options: [1, 2, 3, 4] }],
  ['lineStyle', 'Style', { kind: 'enum', enum: 'LineStyle' }],
  ['lineVisible', 'Line', toggle],
  ['axisLabelVisible', 'Axis label', toggle],
  ['axisLabelColor', 'Label color', color],
  ['axisLabelTextColor', 'Label text', color],
]);

export const EXCLUDED_PRICE_LINE_OPTIONS: Readonly<Record<string, string>> = {
  id: 'Identifies a line in hit tests of your own code; the editor keeps its own ids.',
  price: 'Edited in its own field: every price line has one.',
  hitTestTolerance: 'Only matters for hit tests in your own code.',
};

export const CURATED_MARKERS_OPTIONS = entries('annotations', [
  ['zOrder', 'Draw order', { kind: 'select', options: ['normal', 'aboveSeries', 'top'] }],
  ['autoScale', 'Auto scale', toggle],
]);

export const CURATED_WATERMARK_OPTIONS = entries('watermark', [
  ['visible', 'Visible', toggle],
  ['horzAlign', 'Horizontal', { kind: 'select', options: ['left', 'center', 'right'] }],
  ['vertAlign', 'Vertical', { kind: 'select', options: ['top', 'center', 'bottom'] }],
]);

export const EXCLUDED_WATERMARK_OPTIONS: Readonly<Record<string, string>> = {
  lines: 'Edited line by line.',
};

const FONT_FAMILIES = [
  "-apple-system, BlinkMacSystemFont, 'Trebuchet MS', Roboto, Ubuntu, sans-serif",
  'Inter, sans-serif',
  'Georgia, serif',
  'ui-monospace, Menlo, monospace',
];

export const CURATED_WATERMARK_LINE_OPTIONS = entries('watermark', [
  ['text', 'Text', { kind: 'text' }],
  ['color', 'Color', color],
  ['fontSize', 'Font size', { kind: 'number', min: 6, max: 200, step: 1, unit: 'px' }],
  ['fontStyle', 'Font style', { kind: 'text', suggestions: ['bold', 'italic', 'italic bold'] }],
  ['fontFamily', 'Font family', { kind: 'text', suggestions: FONT_FAMILIES }],
  ['lineHeight', 'Line height', { kind: 'number', min: 6, max: 300, step: 1, unit: 'px' }],
]);
