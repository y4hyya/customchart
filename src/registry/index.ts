import { CREATION_ONLY_CHART_PATHS } from '../config/library.ts';
import { CURATED_CHART_OPTIONS } from './curated.ts';
import type { OptionsFile } from './extracted.ts';
import generatedJson from './generated/options.json';
import { SECTIONS, type OptionMeta, type SectionId } from './types.ts';

export const GENERATED = generatedJson as OptionsFile;

const DOCS_URL = 'https://tradingview.github.io/lightweight-charts/docs/api/interfaces';

const extractedChartOptions = new Map(GENERATED.chart.map((option) => [option.path, option]));

function toMeta(curated: (typeof CURATED_CHART_OPTIONS)[number]): OptionMeta {
  const extracted = extractedChartOptions.get(curated.path);
  if (!extracted) {
    throw new Error(`Curated option ${curated.path} is not in the typings. Run extract-options.`);
  }
  return {
    ...curated,
    description: extracted.description,
    docsUrl: `${DOCS_URL}/${extracted.interface}#${extracted.property.toLowerCase()}`,
    defaultText: extracted.defaultValue,
    recreate: extracted.optional || CREATION_ONLY_CHART_PATHS.includes(curated.path),
  };
}

/** Every chart option the UI shows, in display order. */
export const CHART_OPTIONS: readonly OptionMeta[] = CURATED_CHART_OPTIONS.map(toMeta);

export interface SectionOptions {
  id: SectionId;
  title: string;
  options: OptionMeta[];
}

export function optionsBySection(options: readonly OptionMeta[]): SectionOptions[] {
  return SECTIONS.map((section) => ({
    ...section,
    options: options.filter((option) => option.section === section.id),
  })).filter((section) => section.options.length > 0);
}

/** Case-insensitive match of every word against label, group, section, path and description. */
export function matchesSearch(option: OptionMeta, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const section = SECTIONS.find((item) => item.id === option.section)?.title ?? '';
  const haystack = [option.label, option.group ?? '', section, option.path, option.description]
    .join(' ')
    .toLowerCase();
  return words.every((word) => haystack.includes(word));
}

export { SECTIONS };
export type { OptionMeta, SectionId };
