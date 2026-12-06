import * as prettier from 'prettier';
import { describe, expect, it } from 'vitest';

import { generate } from '../../src/codegen/index.ts';
import { DEFAULT_CODEGEN_SETTINGS, type CodegenSettings } from '../../src/codegen/settings.ts';
import type { StudioConfig } from '../../src/config/types.ts';
import { readConfigFixtures } from '../support/fixtures.ts';

const fixtures = readConfigFixtures();

function fixture(name: string): StudioConfig {
  const found = fixtures.find((item) => item.name === name);
  if (!found) throw new Error(`no fixture named ${name}`);
  return found.config;
}

function html(config: StudioConfig, settings = DEFAULT_CODEGEN_SETTINGS): string {
  const file = generate(config, 'html', settings).files[0];
  if (!file) throw new Error('no file generated');
  return file.content;
}

describe('Vanilla HTML codegen', () => {
  it.each(fixtures)('matches the snapshot for $name', async ({ name, config }) => {
    await expect(html(config)).toMatchFileSnapshot(`../fixtures/generated/${name}.html`);
  });

  const variants: [string, CodegenSettings][] = [
    ['default settings', DEFAULT_CODEGEN_SETTINGS],
    [
      'double quotes, no semicolons',
      { ...DEFAULT_CODEGEN_SETTINGS, quotes: 'double', semicolons: false },
    ],
    [
      'fixed size',
      { ...DEFAULT_CODEGEN_SETTINGS, sizing: { mode: 'fixed', width: 800, height: 400 } },
    ],
  ];

  describe.each(variants)('with %s', (_label, settings) => {
    it.each(fixtures)('is already Prettier-formatted for $name', async ({ config }) => {
      const code = html(config, settings);
      const formatted = await prettier.format(code, {
        parser: 'html',
        singleQuote: settings.quotes === 'single',
        semi: settings.semicolons,
      });
      expect(code).toBe(formatted);
    });
  });

  it('uses enum names instead of numbers and imports only what it uses', () => {
    const code = html(fixture('minimal'));
    expect(code).toContain('mode: CrosshairMode.Hidden');
    expect(code).toContain('style: LineStyle.Dotted');
    expect(code).toContain('lineType: LineType.Curved');
    expect(code).toContain(
      'const { createChart, LineSeries, CrosshairMode, LineStyle, LineType } =',
    );
    expect(code).not.toContain('CandlestickSeries');
  });

  it('preserves color strings exactly as written', () => {
    expect(html(fixture('dark'))).toContain("color: 'rgba(42, 46, 57, 0.6)'");
  });

  it('pins the CDN build to the library version', () => {
    expect(html(fixture('default'))).toContain(
      'https://unpkg.com/lightweight-charts@5.3.0/dist/lightweight-charts.standalone.production.js',
    );
  });
});
