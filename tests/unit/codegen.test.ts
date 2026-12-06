import { runInNewContext } from 'node:vm';

import type { UTCTimestamp } from 'lightweight-charts';
import * as prettier from 'prettier';
import { describe, expect, it } from 'vitest';

import {
  CODEGEN_TARGETS,
  generate,
  TARGET_INFO,
  type CodegenTarget,
  type GenerateOptions,
} from '../../src/codegen/index.ts';
import { quoteString } from '../../src/codegen/emit/values.ts';
import type { CodeLine } from '../../src/codegen/lines.ts';
import { DEFAULT_CODEGEN_SETTINGS, type CodegenSettings } from '../../src/codegen/settings.ts';
import { isPlainObject } from '../../src/config/paths.ts';
import { planFor } from '../../src/config/plan.ts';
import type { StudioConfig } from '../../src/config/types.ts';
import type { Candle } from '../../src/data/types.ts';
import { readConfigFixtures } from '../support/fixtures.ts';

const fixtures = readConfigFixtures();

function fixture(name: string): StudioConfig {
  const found = fixtures.find((item) => item.name === name);
  if (!found) throw new Error(`no fixture named ${name}`);
  return found.config;
}

function candle(time: number, values: [number, number, number, number, number]): Candle {
  const [open, high, low, close, volume] = values;
  return { time: time as UTCTimestamp, open, high, low, close, volume };
}

/** Synthetic candles: the last row is too long for one line, so it wraps like Prettier's fill. */
const CANDLES: Candle[] = [
  candle(1_700_000_000, [37123.45, 37500.12, 36999.99, 37321.5, 1234.56789]),
  candle(1_700_003_600, [37321.5, 37400, 37100.25, 37150, 845.2]),
  candle(1_700_007_200, [37150.123456789, 37999.98765432, 37000.000001, 37888.888888, 98765.4321]),
];

const INLINE: GenerateOptions = { candlesFor: () => CANDLES };

function lines(
  config: StudioConfig,
  target: CodegenTarget,
  settings: CodegenSettings = DEFAULT_CODEGEN_SETTINGS,
  options: GenerateOptions = {},
): CodeLine[] {
  const file = generate(config, target, settings, options).files[0];
  if (!file) throw new Error('no file generated');
  return file.lines;
}

function code(
  config: StudioConfig,
  target: CodegenTarget,
  settings: CodegenSettings = DEFAULT_CODEGEN_SETTINGS,
  options: GenerateOptions = {},
): string {
  const file = generate(config, target, settings, options).files[0];
  if (!file) throw new Error('no file generated');
  return file.content;
}

const variants: [string, CodegenSettings, GenerateOptions][] = [
  ['default settings', DEFAULT_CODEGEN_SETTINGS, {}],
  [
    'double quotes, no semicolons',
    { ...DEFAULT_CODEGEN_SETTINGS, quotes: 'double', semicolons: false },
    {},
  ],
  [
    'a fixed size',
    { ...DEFAULT_CODEGEN_SETTINGS, sizing: { mode: 'fixed', width: 800, height: 400 } },
    {},
  ],
  ['embedded candles', { ...DEFAULT_CODEGEN_SETTINGS, dataMode: 'inline' }, INLINE],
  [
    'embedded candles, double quotes, no semicolons',
    { ...DEFAULT_CODEGEN_SETTINGS, dataMode: 'inline', quotes: 'double', semicolons: false },
    INLINE,
  ],
];

/** Every leaf option path in an options object, e.g. `layout.background.color`. */
function leafPaths(value: unknown, prefix: string): string[] {
  if (!isPlainObject(value)) return [prefix];
  return Object.entries(value).flatMap(([key, item]) =>
    item === undefined ? [] : leafPaths(item, `${prefix}.${key}`),
  );
}

/** The tags a line must carry for each option the config sets, so hovering can find it. */
function expectedTags(config: StudioConfig): string[] {
  const plan = planFor(config);
  const tags = leafPaths(plan.chart, 'chart');
  for (const series of plan.series) {
    tags.push(...leafPaths(series.options, `series.${series.id}.options`));
  }
  for (const pane of plan.panes) {
    if (pane.stretchFactor !== undefined) tags.push(`panes.${pane.id}.stretchFactor`);
    for (const [scale, options] of Object.entries(pane.priceScales ?? {})) {
      tags.push(...leafPaths(options, `panes.${pane.id}.priceScales.${scale}`));
    }
  }
  return tags;
}

describe.each(CODEGEN_TARGETS)('%s codegen', (target) => {
  const info = TARGET_INFO[target];

  it.each(fixtures)('matches the snapshot for $name', async ({ name, config }) => {
    await expect(code(config, target)).toMatchFileSnapshot(
      `../fixtures/generated/${name}.${info.language}`,
    );
  });

  it.each(fixtures)('tags a line for every option set in $name', ({ config }) => {
    const tags = new Set(lines(config, target).flatMap((line) => line.paths));
    for (const tag of expectedTags(config)) expect(tags).toContain(tag);
  });

  describe.each(variants)('with %s', (_label, settings, options) => {
    it.each(fixtures)('is already Prettier-formatted for $name', async ({ config }) => {
      const output = code(config, target, settings, options);
      const formatted = await prettier.format(output, {
        filepath: info.fileName,
        singleQuote: settings.quotes === 'single',
        semi: settings.semicolons,
      });
      expect(output).toBe(formatted);
    });
  });
});

describe('Vanilla HTML', () => {
  it('uses enum names instead of numbers and imports only what it uses', () => {
    const html = code(fixture('minimal'), 'html');
    expect(html).toContain('mode: CrosshairMode.Hidden');
    expect(html).toContain('style: LineStyle.Dotted');
    expect(html).toContain('lineType: LineType.Curved');
    expect(html).toContain(
      'const { createChart, LineSeries, CrosshairMode, LineStyle, LineType } =',
    );
    expect(html).not.toContain('CandlestickSeries');
  });

  it('preserves color strings exactly as written', () => {
    expect(code(fixture('dark'), 'html')).toContain("color: 'rgba(42, 46, 57, 0.6)'");
  });

  it("keeps any text inside its script element, so a string can't close it", () => {
    const hostile = '</script><script>alert(1)</script><!--';
    const config = structuredClone(fixture('annotations'));
    const marker = config.series[0]?.markers[0];
    const line = config.series[0]?.priceLines[0];
    if (!marker || !line) throw new Error('the fixture has a marker and a price line');
    marker.text = hostile;
    line.title = hostile;
    const html = code(config, 'html');
    const closings = (text: string) => text.match(/<\/script/gi)?.length ?? 0;
    expect(closings(html)).toBe(closings(code(fixture('annotations'), 'html')));
    expect(html).not.toContain('<!--');
    const literal = quoteString(hostile, "'");
    expect(literal).toBe("'\\x3C/script><script>alert(1)\\x3C/script>\\x3C!--'");
    expect(runInNewContext(literal)).toBe(hostile);
  });

  it('pins the CDN build to the library version', () => {
    expect(code(fixture('default'), 'html')).toContain(
      'https://unpkg.com/lightweight-charts@5.3.0/dist/lightweight-charts.standalone.production.js',
    );
  });
});

describe('ES module and TypeScript', () => {
  it('imports from the npm package', () => {
    expect(code(fixture('minimal'), 'esm')).toContain(
      [
        'import {',
        '  createChart,',
        '  LineSeries,',
        '  CrosshairMode,',
        '  LineStyle,',
        '  LineType,',
        "} from 'lightweight-charts';",
      ].join('\n'),
    );
    expect(code(fixture('default'), 'esm')).toContain(
      "import { createChart, CandlestickSeries } from 'lightweight-charts';",
    );
  });

  it('checks for the container in TypeScript', () => {
    const ts = code(fixture('default'), 'ts');
    expect(ts).toContain("const container = document.getElementById('chart');");
    expect(ts).toContain('if (!container) throw new Error(\'No element with id "chart"\');');
    expect(ts).toContain('const chart = createChart(container, {');
    expect(ts).toContain('type UTCTimestamp');
  });

  it('adds the series pane by pane, so each lands in its pane', () => {
    const esm = code(fixture('pane-order'), 'esm');
    const order = [
      'chart.addSeries(CandlestickSeries)',
      'chart.addSeries(AreaSeries, {}, 1)',
      'areaSeries.getPane().setStretchFactor(0.5);',
      'const lineSeries = chart.addSeries(\n  LineSeries,',
      'lineSeries.getPane().setStretchFactor(0.4);',
      'const volumeSeries = chart.addSeries(\n  HistogramSeries,',
    ].map((text) => esm.indexOf(text));
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(esm).not.toContain('chart.panes()');
  });

  it("doesn't keep an unused chart variable when there are no series", () => {
    const ts = code(fixture('no-series'), 'ts');
    expect(ts).toContain('createChart(container, {');
    expect(ts).not.toContain('const chart');
    expect(ts).not.toContain('loadCandles');
  });

  it('embeds the loaded candles instead of fetching them', () => {
    const settings: CodegenSettings = { ...DEFAULT_CODEGEN_SETTINGS, dataMode: 'inline' };
    const ts = code(fixture('default'), 'ts', settings, INLINE);
    expect(ts).toContain('// Embedded BTCUSDT 1h candles.');
    expect(ts).toContain('[1700000000, 37123.45, 37500.12, 36999.99, 37321.5, 1234.56789],');
    expect(ts).toContain('time: time as UTCTimestamp,');
    expect(ts).not.toContain('fetch(');
    // Without loaded candles, it fetches.
    expect(code(fixture('default'), 'ts', settings)).toContain('await fetch(url)');
  });
});

describe('embedded candles', () => {
  const settings: CodegenSettings = { ...DEFAULT_CODEGEN_SETTINGS, dataMode: 'inline' };
  const long = candle(1_700_007_200, [37150.12345, 37999.98765, 37000.00001, 37888.8888, 98765.4]);
  const short = candle(1_700_000_000, [1, 2, 0.5, 1.5, 10]);
  const cases: [string, Candle[]][] = [
    ['no candles', []],
    ['one short candle', [short]],
    ['one long candle', [long]],
    ['two candles', [short, long]],
  ];

  describe.each(cases)('with %s', (_label, candles) => {
    it.each(['html', 'esm', 'ts', 'react'] as const)(
      'is Prettier-formatted for %s',
      async (target) => {
        const output = code(fixture('default'), target, settings, { candlesFor: () => candles });
        const formatted = await prettier.format(output, {
          filepath: TARGET_INFO[target].fileName,
          singleQuote: true,
        });
        expect(output).toBe(formatted);
      },
    );
  });
});

describe('React', () => {
  it('creates the chart in an effect and removes it on cleanup', () => {
    const tsx = code(fixture('default'), 'react');
    expect(tsx).toContain("import { useEffect, useRef, useState } from 'react';");
    expect(tsx).toContain('export function Chart({ candles }: { candles: Candle[] }) {');
    expect(tsx).toContain('chart.remove();');
    expect(tsx).toContain('showCandlesRef.current?.(candles);');
    expect(tsx).toContain('export default function App() {');
  });

  it('keeps the chart variable for cleanup when there are no series', () => {
    const tsx = code(fixture('no-series'), 'react');
    expect(tsx).toContain('const chart = createChart(container, {');
    expect(tsx).toContain('export default function Chart() {');
    expect(tsx).not.toContain('useState');
  });
});

describe('JSON', () => {
  it('is the plan options as JSON.stringify prints them, pane by pane', () => {
    const config = fixture('pane-order');
    const json = code(config, 'json');
    const parsed: unknown = JSON.parse(json);
    expect(json).toBe(`${JSON.stringify(parsed, null, 2)}\n`);
    const plan = planFor(config);
    expect(parsed).toEqual({
      chart: plan.chart,
      series: [
        { type: 'Candlestick', options: {} },
        { type: 'Area', pane: 1, options: {} },
        { type: 'Line', pane: 2, options: { color: '#f59e0b' } },
        { type: 'Histogram', pane: 2, options: { priceFormat: { type: 'volume' } } },
      ],
      panes: [{}, { stretchFactor: 0.5 }, { stretchFactor: 0.4 }],
    });
  });

  it('keeps enum values as numbers', () => {
    expect(code(fixture('minimal'), 'json')).toMatch(/"mode": \d/);
  });
});
