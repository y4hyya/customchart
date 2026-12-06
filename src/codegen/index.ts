import { LIB_VERSION } from '../config/library.ts';
import { buildPlan, type ChartPlan } from '../config/plan.ts';
import type { StudioConfig } from '../config/types.ts';
import { linesToText, type CodeLine } from './lines.ts';
import { DEFAULT_CODEGEN_SETTINGS, type CodegenSettings } from './settings.ts';
import { generateHtml } from './targets/html.ts';

export type CodegenTarget = 'html';

export interface GeneratedFile {
  name: string;
  language: 'html' | 'js' | 'ts' | 'tsx' | 'json';
  lines: CodeLine[];
  content: string;
}

export interface GeneratedCode {
  files: GeneratedFile[];
}

/** Pure: no DOM access. Same config and settings in, same code out. */
export function generate(
  config: StudioConfig,
  target: CodegenTarget,
  settings: CodegenSettings = DEFAULT_CODEGEN_SETTINGS,
): GeneratedCode {
  return { files: TARGETS[target](buildPlan(config), settings) };
}

const TARGETS: Record<
  CodegenTarget,
  (plan: ChartPlan, settings: CodegenSettings) => GeneratedFile[]
> = {
  html: (plan, settings) => {
    const lines = generateHtml(plan, settings, LIB_VERSION);
    return [{ name: 'index.html', language: 'html', lines, content: linesToText(lines) }];
  },
};
