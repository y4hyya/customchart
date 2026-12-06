import { LIB_VERSION } from '../config/library.ts';
import { planFor, type ChartPlan } from '../config/plan.ts';
import type { StudioConfig } from '../config/types.ts';
import type { CandlesFor } from './emit/script.ts';
import { linesToText, type CodeLine } from './lines.ts';
import { DEFAULT_CODEGEN_SETTINGS, type CodegenSettings } from './settings.ts';
import { projectFiles, type ProjectFile, type ProjectTarget } from './project.ts';
import { codePenPayload, generateHtml, type CodePenPayload } from './targets/html.ts';
import { generateJson } from './targets/json.ts';
import { generateModule } from './targets/module.ts';
import { generateReact } from './targets/react.ts';

export type { CandlesFor } from './emit/script.ts';
export type { CodePenPayload } from './targets/html.ts';
export type { ProjectFile, ProjectTarget } from './project.ts';
export { PROJECT_NAME, projectMainFile } from './project.ts';

export const CODEGEN_TARGETS = ['html', 'esm', 'ts', 'react', 'json'] as const;
export type CodegenTarget = (typeof CODEGEN_TARGETS)[number];

export type CodeLanguage = 'html' | 'js' | 'ts' | 'tsx' | 'json';

export interface GeneratedFile {
  name: string;
  language: CodeLanguage;
  lines: CodeLine[];
  content: string;
}

export interface GeneratedCode {
  files: GeneratedFile[];
}

export interface TargetInfo {
  /** The tab label. */
  label: string;
  fileName: string;
  language: CodeLanguage;
}

export const TARGET_INFO: Readonly<Record<CodegenTarget, TargetInfo>> = {
  html: { label: 'HTML', fileName: 'index.html', language: 'html' },
  esm: { label: 'JS', fileName: 'chart.js', language: 'js' },
  ts: { label: 'TS', fileName: 'chart.ts', language: 'ts' },
  react: { label: 'React', fileName: 'Chart.tsx', language: 'tsx' },
  json: { label: 'JSON', fileName: 'chart.json', language: 'json' },
};

export interface GenerateOptions {
  /** The loaded candles, for `dataMode: 'inline'`. Without them, the code fetches. */
  candlesFor?: CandlesFor;
}

/** Pure: no DOM access. Same config, settings and candles in, same code out. */
export function generate(
  config: StudioConfig,
  target: CodegenTarget,
  settings: CodegenSettings = DEFAULT_CODEGEN_SETTINGS,
  options: GenerateOptions = {},
): GeneratedCode {
  const lines = TARGETS[target](planFor(config), settings, options);
  const info = TARGET_INFO[target];
  return {
    files: [{ name: info.fileName, language: info.language, lines, content: linesToText(lines) }],
  };
}

/** Whether the target exports as a Vite project too (zip download, StackBlitz). */
export function isProjectTarget(target: CodegenTarget): target is ProjectTarget {
  return target === 'esm' || target === 'ts' || target === 'react';
}

/** The generated file of a target inside a Vite project that runs it. */
export function generateProject(
  config: StudioConfig,
  target: ProjectTarget,
  settings: CodegenSettings = DEFAULT_CODEGEN_SETTINGS,
  options: GenerateOptions = {},
): ProjectFile[] {
  const file = generate(config, target, settings, options).files[0];
  return projectFiles(target, file?.content ?? '', settings, LIB_VERSION);
}

/** The HTML target split into CodePen's HTML, CSS and JS panes. */
export function generateCodePen(
  config: StudioConfig,
  settings: CodegenSettings = DEFAULT_CODEGEN_SETTINGS,
  options: GenerateOptions = {},
): CodePenPayload {
  return codePenPayload(planFor(config), settings, LIB_VERSION, options.candlesFor);
}

const TARGETS: Record<
  CodegenTarget,
  (plan: ChartPlan, settings: CodegenSettings, options: GenerateOptions) => CodeLine[]
> = {
  html: (plan, settings, { candlesFor }) => generateHtml(plan, settings, LIB_VERSION, candlesFor),
  esm: (plan, settings, { candlesFor }) =>
    generateModule(plan, settings, { typescript: false, candlesFor }),
  ts: (plan, settings, { candlesFor }) =>
    generateModule(plan, settings, { typescript: true, candlesFor }),
  react: (plan, settings, { candlesFor }) => generateReact(plan, settings, candlesFor),
  json: (plan) => generateJson(plan),
};
