import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { UTCTimestamp } from 'lightweight-charts';
import * as prettier from 'prettier';
import { describe, expect, it } from 'vitest';

import { generate } from '../../src/codegen/index.ts';
import {
  printJson,
  PROJECT_VERSIONS,
  projectFiles,
  projectTsconfig,
  type ProjectFile,
  type ProjectTarget,
} from '../../src/codegen/project.ts';
import { DEFAULT_CODEGEN_SETTINGS, type CodegenSettings } from '../../src/codegen/settings.ts';
import { LIB_VERSION } from '../../src/config/library.ts';
import type { Candle } from '../../src/data/types.ts';
import { readConfigFixtures } from '../support/fixtures.ts';

const ROOT = join(import.meta.dirname, '..', '..');
const fixtures = readConfigFixtures();

const CANDLES: Candle[] = [
  { time: 1_700_000_000 as UTCTimestamp, open: 1, high: 2, low: 0.5, close: 1.5, volume: 10 },
];

const variants: [string, CodegenSettings, boolean][] = [
  ['default', DEFAULT_CODEGEN_SETTINGS, false],
  [
    'inline',
    {
      dataMode: 'inline',
      sizing: { mode: 'fixed', width: 640, height: 360 },
      quotes: 'double',
      semicolons: false,
    },
    true,
  ],
];

const TARGETS: ProjectTarget[] = ['esm', 'ts', 'react'];

function project(
  target: ProjectTarget,
  name: string,
  settings: CodegenSettings,
  inline: boolean,
): ProjectFile[] {
  const config = fixtures.find((item) => item.name === name)?.config;
  if (!config) throw new Error(`no fixture named ${name}`);
  const options = inline ? { candlesFor: () => CANDLES } : {};
  const file = generate(config, target, settings, options).files[0];
  if (!file) throw new Error('no file generated');
  return projectFiles(target, file.content, settings, LIB_VERSION);
}

describe('exported projects', () => {
  it('install the versions this repo runs and tests with', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    const installed = { ...pkg.dependencies, ...pkg.devDependencies };
    for (const [name, range] of Object.entries(PROJECT_VERSIONS)) {
      const ours = name === 'typescript' ? installed['typescript-7'] : installed[name];
      expect(`^${(ours ?? '').replace('npm:typescript@', '')}`, name).toBe(range);
    }
  });

  it('have the files a Vite project needs', () => {
    const paths = (target: ProjectTarget) =>
      project(target, 'default', DEFAULT_CODEGEN_SETTINGS, false).map((file) => file.path);
    expect(paths('esm')).toEqual([
      'package.json',
      'index.html',
      'src/chart.js',
      '.gitignore',
      'README.md',
    ]);
    expect(paths('ts')).toEqual([
      'package.json',
      'tsconfig.json',
      'index.html',
      'src/chart.ts',
      '.gitignore',
      'README.md',
    ]);
    expect(paths('react')).toEqual([
      'package.json',
      'tsconfig.json',
      'vite.config.ts',
      'index.html',
      'src/main.tsx',
      'src/Chart.tsx',
      '.gitignore',
      'README.md',
    ]);
  });

  it('prints JSON like Prettier: short plain arrays on one line', () => {
    expect(printJson({ a: [1, 2], b: { c: [] }, d: [{ e: true }] })).toBe(
      '{\n  "a": [1, 2],\n  "b": {\n    "c": []\n  },\n  "d": [\n    {\n      "e": true\n    }\n  ]\n}\n',
    );
  });

  describe.each(variants)('with %s settings', (_label, settings, inline) => {
    it.each(TARGETS)('are Prettier-formatted for %s', async (target) => {
      for (const file of project(target, 'volume', settings, inline)) {
        if (file.path === '.gitignore') continue;
        const formatted = await prettier.format(file.content, {
          filepath: file.path,
          singleQuote: settings.quotes === 'single',
          semi: settings.semicolons,
        });
        expect(file.content, file.path).toBe(formatted);
      }
    });
  });
});

/**
 * Writes every fixture's TypeScript and React project (both settings variants) into one folder
 * and runs the compiler over all of them: the same strict settings the projects ship with, plus
 * exactOptionalPropertyTypes. Users get TypeScript 7; the repo builds with 6, so both must pass.
 */
describe('exported TypeScript', () => {
  const directory = join(ROOT, 'node_modules', '.cache', 'customchart-exports');

  function writeProjects(): void {
    rmSync(directory, { recursive: true, force: true });
    for (const { name } of fixtures) {
      for (const [label, settings, inline] of variants) {
        for (const target of ['ts', 'react'] as const) {
          for (const file of project(target, name, settings, inline)) {
            const path = join(directory, `${name}-${label}-${target}`, file.path);
            mkdirSync(dirname(path), { recursive: true });
            writeFileSync(path, file.content);
          }
        }
      }
    }
    const tsconfig = projectTsconfig(true) as { compilerOptions: object };
    const options = { ...tsconfig.compilerOptions, exactOptionalPropertyTypes: true };
    const include = ['*/src', '*/vite.config.ts'];
    writeFileSync(
      join(directory, 'tsconfig.json'),
      printJson({ compilerOptions: options, include }),
    );
  }

  const compilers: [string, string][] = [
    ['TypeScript 6', join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc')],
    ['TypeScript 7', join(ROOT, 'node_modules', 'typescript-7', 'bin', 'tsc')],
  ];

  it.each(compilers)(
    'type-checks with %s',
    (_label, tsc) => {
      writeProjects();
      const result = spawnSync(process.execPath, [tsc, '-p', join(directory, 'tsconfig.json')], {
        encoding: 'utf8',
      });
      expect(result.stdout + result.stderr).toBe('');
      expect(result.status).toBe(0);
    },
    120_000,
  );
});
