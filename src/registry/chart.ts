import type { EnumRef } from './enums.ts';

const DOCS = 'https://tradingview.github.io/lightweight-charts/docs/api/interfaces';

export type ControlSpec = { kind: 'color' } | { kind: 'enum'; enum: EnumRef };

/** Everything the UI needs to render one option's control. */
export interface OptionMeta {
  /** Dotted path inside the chart options, e.g. `grid.vertLines.color`. */
  path: string;
  section: string;
  label: string;
  /** From the option's JSDoc in the library typings. */
  description: string;
  /** The option's entry in the official API docs (anchors are lowercase). */
  docsUrl: string;
  control: ControlSpec;
}

/**
 * The M1 controls, written by hand. M2 replaces this list with metadata generated from the
 * library typings (`scripts/extract-options.ts`) plus curated UI details.
 */
export const CHART_OPTIONS: readonly OptionMeta[] = [
  {
    path: 'layout.background.color',
    section: 'Layout',
    label: 'Background',
    description: 'Chart and scales background color.',
    docsUrl: `${DOCS}/SolidColor#color`,
    control: { kind: 'color' },
  },
  {
    path: 'layout.textColor',
    section: 'Layout',
    label: 'Text color',
    description: 'Color of text on the scales.',
    docsUrl: `${DOCS}/LayoutOptions#textcolor`,
    control: { kind: 'color' },
  },
  {
    path: 'grid.vertLines.color',
    section: 'Grid',
    label: 'Vertical lines',
    description: 'Vertical grid line color.',
    docsUrl: `${DOCS}/GridLineOptions#color`,
    control: { kind: 'color' },
  },
  {
    path: 'grid.horzLines.color',
    section: 'Grid',
    label: 'Horizontal lines',
    description: 'Horizontal grid line color.',
    docsUrl: `${DOCS}/GridLineOptions#color`,
    control: { kind: 'color' },
  },
  {
    path: 'crosshair.mode',
    section: 'Crosshair',
    label: 'Mode',
    description:
      'How the crosshair follows the cursor: freely (Normal), snapped to the data (Magnet, MagnetOHLC), or not at all (Hidden).',
    docsUrl: `${DOCS}/CrosshairOptions#mode`,
    control: { kind: 'enum', enum: 'CrosshairMode' },
  },
];

/** Options grouped by section, sections in first-appearance order. */
export function optionsBySection(options: readonly OptionMeta[]): [string, OptionMeta[]][] {
  const sections = new Map<string, OptionMeta[]>();
  for (const option of options) {
    const list = sections.get(option.section) ?? [];
    list.push(option);
    sections.set(option.section, list);
  }
  return [...sections];
}
