import { isPlainObject } from '../config/paths.ts';
import { quoteString } from './emit/values.ts';
import { PRINT_WIDTH } from './lines.ts';
import type { CodegenSettings } from './settings.ts';
import { pageCss } from './targets/html.ts';

/** The targets that export as a Vite project (zip download, StackBlitz). */
export type ProjectTarget = 'esm' | 'ts' | 'react';

export interface ProjectFile {
  /** Relative to the project folder, with forward slashes. */
  path: string;
  content: string;
}

/** What the exported projects install. A test keeps these in step with package.json. */
export const PROJECT_VERSIONS = {
  vite: '^8.4.1',
  typescript: '^7.0.2',
  react: '^19.3.1',
  'react-dom': '^19.3.1',
  '@types/react': '^19.3.3',
  '@types/react-dom': '^19.3.0',
  '@vitejs/plugin-react': '^6.3.1',
} as const;

export const PROJECT_NAME = 'btcusdt-chart';

/** Vite's strict template settings, plus noUncheckedIndexedAccess. */
export function projectTsconfig(react: boolean): Record<string, unknown> {
  return {
    compilerOptions: {
      target: 'ES2022',
      lib: ['ES2022', 'DOM', 'DOM.Iterable'],
      module: 'ESNext',
      moduleResolution: 'bundler',
      allowImportingTsExtensions: true,
      verbatimModuleSyntax: true,
      moduleDetection: 'force',
      noEmit: true,
      ...(react ? { jsx: 'react-jsx' } : {}),
      types: ['vite/client'],
      skipLibCheck: true,
      strict: true,
      noUnusedLocals: true,
      noUnusedParameters: true,
      noFallthroughCasesInSwitch: true,
      noUncheckedIndexedAccess: true,
      noUncheckedSideEffectImports: true,
      erasableSyntaxOnly: true,
    },
    include: ['src'],
  };
}

/**
 * A Vite project around the generated code: `npm install`, then `npm run dev`. `code` is the
 * target's generated file, `libVersion` the lightweight-charts version it was written for.
 */
export function projectFiles(
  target: ProjectTarget,
  code: string,
  settings: CodegenSettings,
  libVersion: string,
): ProjectFile[] {
  const typescript = target !== 'esm';
  const react = target === 'react';
  const files: ProjectFile[] = [
    { path: 'package.json', content: printJson(packageJson(target, libVersion)) },
  ];
  if (typescript) files.push({ path: 'tsconfig.json', content: printJson(projectTsconfig(react)) });
  if (react) files.push({ path: 'vite.config.ts', content: viteConfig(settings) });
  files.push({ path: 'index.html', content: indexHtml(target, settings) });
  if (react) {
    files.push({ path: 'src/main.tsx', content: reactMain(settings) });
    files.push({ path: 'src/Chart.tsx', content: code });
  } else {
    files.push({ path: `src/chart.${typescript ? 'ts' : 'js'}`, content: code });
  }
  files.push({ path: '.gitignore', content: 'node_modules\ndist\n' });
  files.push({ path: 'README.md', content: readme(libVersion) });
  return files;
}

/** The file a project opens on (StackBlitz shows it first). */
export function projectMainFile(target: ProjectTarget): string {
  if (target === 'react') return 'src/Chart.tsx';
  return target === 'ts' ? 'src/chart.ts' : 'src/chart.js';
}

function packageJson(target: ProjectTarget, libVersion: string): Record<string, unknown> {
  const v = PROJECT_VERSIONS;
  const typescript = target !== 'esm';
  const dependencies: Record<string, string> = { 'lightweight-charts': libVersion };
  const devDependencies: Record<string, string> = {};
  if (target === 'react') {
    dependencies.react = v.react;
    dependencies['react-dom'] = v['react-dom'];
    devDependencies['@types/react'] = v['@types/react'];
    devDependencies['@types/react-dom'] = v['@types/react-dom'];
    devDependencies['@vitejs/plugin-react'] = v['@vitejs/plugin-react'];
  }
  if (typescript) devDependencies.typescript = v.typescript;
  devDependencies.vite = v.vite;
  return {
    name: PROJECT_NAME,
    private: true,
    version: '0.0.0',
    type: 'module',
    scripts: {
      dev: 'vite',
      build: typescript ? 'tsc && vite build' : 'vite build',
      preview: 'vite preview',
    },
    dependencies,
    devDependencies,
  };
}

function indexHtml(target: ProjectTarget, settings: CodegenSettings): string {
  const react = target === 'react';
  // The React component sizes its own element; the others fill #chart the way the page does.
  const css = react ? ['body {', '  margin: 0;', '}'] : pageCss(settings).map((line) => line.text);
  const indent = (lines: readonly string[], depth: number) =>
    lines.map((line) => (line === '' ? '' : `${'  '.repeat(depth)}${line}`));
  const entry = react ? '/src/main.tsx' : `/src/chart.${target === 'ts' ? 'ts' : 'js'}`;
  return [
    '<!doctype html>',
    '<html lang="en">',
    '  <head>',
    '    <meta charset="utf-8" />',
    '    <meta name="viewport" content="width=device-width, initial-scale=1" />',
    '    <title>BTCUSDT chart</title>',
    '    <style>',
    ...indent(css, 3),
    '    </style>',
    '  </head>',
    '  <body>',
    `    <div id="${react ? 'root' : 'chart'}"></div>`,
    `    <script type="module" src="${entry}"></script>`,
    '  </body>',
    '</html>',
    '',
  ].join('\n');
}

function reactMain(settings: CodegenSettings): string {
  const quote = settings.quotes === 'single' ? "'" : '"';
  const semi = settings.semicolons ? ';' : '';
  const str = (value: string) => quoteString(value, quote);
  return [
    `import { StrictMode } from ${str('react')}${semi}`,
    `import { createRoot } from ${str('react-dom/client')}${semi}`,
    '',
    `import App from ${str('./Chart.tsx')}${semi}`,
    '',
    `const root = document.getElementById(${str('root')})${semi}`,
    `if (!root) throw new Error(${str('No element with id "root"')})${semi}`,
    '',
    'createRoot(root).render(',
    '  <StrictMode>',
    '    <App />',
    '  </StrictMode>,',
    `)${semi}`,
    '',
  ].join('\n');
}

function viteConfig(settings: CodegenSettings): string {
  const quote = settings.quotes === 'single' ? "'" : '"';
  const semi = settings.semicolons ? ';' : '';
  return [
    `import react from ${quoteString('@vitejs/plugin-react', quote)}${semi}`,
    `import { defineConfig } from ${quoteString('vite', quote)}${semi}`,
    '',
    'export default defineConfig({',
    '  plugins: [react()],',
    `})${semi}`,
    '',
  ].join('\n');
}

function readme(libVersion: string): string {
  return [
    '# BTCUSDT chart',
    '',
    `A [TradingView Lightweight Charts™](https://www.tradingview.com/lightweight-charts/) ${libVersion} chart, made with [customchart](https://customchart.yahyayahya.com).`,
    '',
    '```sh',
    'npm install',
    'npm run dev',
    '```',
    '',
  ].join('\n');
}

/**
 * JSON the way Prettier prints it: objects expanded, arrays of plain values on one line when they
 * fit. (Without such arrays, that's exactly what `JSON.stringify(value, null, 2)` prints.)
 */
export function printJson(value: unknown): string {
  return `${printJsonValue(value, 0, 0, 0)}\n`;
}

/** `lead` is how much of the line comes before the value, `trail` how much after (a comma). */
function printJsonValue(value: unknown, depth: number, lead: number, trail: number): string {
  const pad = '  '.repeat(depth + 1);
  const end = '  '.repeat(depth);
  // Each child on its own line: [what goes before the value (a key), the value].
  const block = (children: readonly [string, unknown][]) =>
    children
      .map(([key, item], index) => {
        const comma = index < children.length - 1 ? 1 : 0;
        const printed = printJsonValue(item, depth + 1, pad.length + key.length, comma);
        return `${pad}${key}${printed}`;
      })
      .join(',\n');
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    const plain = value.every((item) => !Array.isArray(item) && !isPlainObject(item));
    const flat = `[${value.map((item) => JSON.stringify(item)).join(', ')}]`;
    if (plain && lead + flat.length + trail <= PRINT_WIDTH) return flat;
    return `[\n${block(value.map((item) => ['', item]))}\n${end}]`;
  }
  if (isPlainObject(value)) {
    const entries = Object.entries(value).filter(([, item]) => item !== undefined);
    if (entries.length === 0) return '{}';
    return `{\n${block(entries.map(([key, item]) => [`${JSON.stringify(key)}: `, item]))}\n${end}}`;
  }
  return JSON.stringify(value);
}
