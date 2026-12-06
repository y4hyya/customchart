/** Shapes of `src/registry/generated/options.json`, written by `scripts/extract-options.ts`. */

export type ExtractedType =
  | { kind: 'boolean' }
  | { kind: 'number' }
  | { kind: 'string' }
  | { kind: 'enum'; name: string }
  | { kind: 'literal'; values: (string | number)[] }
  | { kind: 'function'; text: string }
  | { kind: 'array'; text: string }
  | { kind: 'union'; text: string }
  | { kind: 'other'; text: string };

export interface ExtractedOption {
  /** Dotted path from the options root, e.g. `crosshair.vertLine.color`. */
  path: string;
  /** The interface that declares the property; its docs page is `/docs/api/interfaces/<name>`. */
  interface: string;
  property: string;
  description: string;
  /** The `@defaultValue` text from the typings (for display; real defaults are read at runtime). */
  defaultValue?: string;
  deprecated?: string;
  type: ExtractedType;
  optional: boolean;
}

export interface OptionsFile {
  libVersion: string;
  chart: ExtractedOption[];
  series: Record<
    'Candlestick' | 'Bar' | 'Line' | 'Area' | 'Baseline' | 'Histogram',
    ExtractedOption[]
  >;
  priceScale: ExtractedOption[];
  priceLine: ExtractedOption[];
  textWatermark: ExtractedOption[];
  textWatermarkLine: ExtractedOption[];
  seriesMarkers: ExtractedOption[];
  /** The fields of one marker (`SeriesMarkerBase`), for descriptions. */
  seriesMarker: ExtractedOption[];
}
