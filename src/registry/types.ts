import type { EnumRef } from './enums.ts';

export const SECTIONS = [
  { id: 'presets', title: 'Presets' },
  { id: 'data', title: 'Data' },
  { id: 'series', title: 'Series & panes' },
  { id: 'layout', title: 'Layout' },
  { id: 'grid', title: 'Grid' },
  { id: 'crosshair', title: 'Crosshair' },
  { id: 'priceScales', title: 'Price scales' },
  { id: 'timeScale', title: 'Time scale' },
  { id: 'interaction', title: 'Interaction' },
  { id: 'localization', title: 'Localization & formatters' },
  { id: 'annotations', title: 'Markers & price lines' },
  { id: 'watermark', title: 'Watermark' },
  { id: 'advanced', title: 'Advanced' },
] as const;

export type SectionId = (typeof SECTIONS)[number]['id'];

export type ControlSpec =
  | { kind: 'color' }
  | { kind: 'toggle' }
  | { kind: 'enum'; enum: EnumRef }
  | { kind: 'select'; options: readonly (string | number)[] }
  | { kind: 'number'; min: number; max: number; step: number; slider?: boolean; unit?: string }
  | { kind: 'text'; suggestions?: readonly string[]; validate?: 'locale' }
  /** `layout.background`: a solid color or a vertical gradient. */
  | { kind: 'background' }
  /** A series' `priceFormat`: price, volume or percent, with precision and minimum move. */
  | { kind: 'priceFormat' }
  /** `localization.priceFormatter` as a preset (see src/config/formatters.ts). */
  | { kind: 'priceFormatter' }
  /** `localization.timeFormatter` and the time axis' tick marks as a time zone preset. */
  | { kind: 'timeFormatter' };

/** The UI-only half of an option's metadata, written by hand in `curated.ts`. */
export interface CuratedOption {
  path: string;
  section: SectionId;
  /** Sub-heading inside the section, e.g. "Right scale". */
  group?: string;
  label: string;
  control: ControlSpec;
  /** Shows a notice while the option is off (the license asks for TradingView attribution). */
  notice?: 'attribution';
  /** Replaces the typings' description, for presets that stand in for a function. */
  description?: string;
}

/** Curated UI details merged with what the typings say about the option. */
export interface OptionMeta extends Omit<CuratedOption, 'description'> {
  description: string;
  docsUrl: string;
  /** The typings' `@defaultValue` text, for display. Real defaults are read at runtime. */
  defaultText?: string;
  /** Can't be changed in place (its default is undefined, or it only works at creation). */
  recreate: boolean;
}
