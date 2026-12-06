import { version } from 'lightweight-charts';
import { describe, expect, it } from 'vitest';

import { SERIES_TYPES } from '../../src/config/types.ts';
import {
  CURATED_MARKERS_OPTIONS,
  CURATED_PRICE_LINE_OPTIONS,
  CURATED_WATERMARK_LINE_OPTIONS,
  CURATED_WATERMARK_OPTIONS,
  EXCLUDED_PRICE_LINE_OPTIONS,
  EXCLUDED_WATERMARK_OPTIONS,
} from '../../src/registry/annotations.ts';
import { CURATED_CHART_OPTIONS, EXCLUDED_CHART_OPTIONS } from '../../src/registry/curated.ts';
import { isEnumRef } from '../../src/registry/enums.ts';
import type { ExtractedOption, ExtractedType } from '../../src/registry/extracted.ts';
import {
  CHART_OPTIONS,
  GENERATED,
  matchesSearch,
  OVERLAY_SCALE_OPTIONS,
  PRICE_LINE_OPTIONS,
  SERIES_OPTIONS,
  seriesOptionsFor,
  WATERMARK_LINE_OPTIONS,
} from '../../src/registry/index.ts';
import type { CuratedOption } from '../../src/registry/types.ts';
import {
  CURATED_OVERLAY_SCALE_OPTIONS,
  CURATED_SERIES_OPTIONS,
  EXCLUDED_SERIES_OPTIONS,
} from '../../src/registry/series.ts';
import type { ControlSpec } from '../../src/registry/types.ts';

const extracted = new Map(GENERATED.chart.map((option) => [option.path, option]));

/** Which extracted types each control can edit. */
const FITS: Record<ControlSpec['kind'], ExtractedType['kind'][]> = {
  color: ['string'],
  text: ['string'],
  toggle: ['boolean'],
  number: ['number'],
  enum: ['enum'],
  select: ['literal'],
  background: ['union'],
  priceFormat: ['union'],
  priceFormatter: ['function'],
  timeFormatter: ['function'],
};

function expectFit(control: ControlSpec, type: ExtractedType | undefined, label: string): void {
  expect(FITS[control.kind], label).toContain(type?.kind);
  if (control.kind === 'enum') {
    expect(type, label).toEqual({ kind: 'enum', name: control.enum });
  }
  if (control.kind === 'select' && type?.kind === 'literal') {
    expect([...control.options].sort(), label).toEqual([...type.values].sort());
  }
}

function byPath(options: readonly ExtractedOption[]) {
  return new Map(options.map((option) => [option.path, option]));
}

describe('option registry', () => {
  it('was generated from the installed library (run `npm run extract-options` after upgrades)', () => {
    expect(GENERATED.libVersion).toBe(version());
  });

  it('only curates options that exist in the typings', () => {
    const unknown = CURATED_CHART_OPTIONS.map((option) => option.path).filter(
      (path) => !extracted.has(path),
    );
    expect(unknown).toEqual([]);
  });

  it('lists each option once', () => {
    const paths = CURATED_CHART_OPTIONS.map((option) => option.path);
    expect(paths.filter((path, index) => paths.indexOf(path) !== index)).toEqual([]);
  });

  it('covers every chart option in the typings, or says why not', () => {
    const covered = new Set([
      ...CURATED_CHART_OPTIONS.map((option) => option.path),
      ...Object.keys(EXCLUDED_CHART_OPTIONS),
    ]);
    const uncovered = GENERATED.chart
      .filter((option) => !option.deprecated)
      .map((option) => option.path)
      .filter((path) => !covered.has(path));
    // New library options show up here. Curate them in src/registry/curated.ts.
    expect(uncovered).toEqual([]);
    expect(Object.keys(EXCLUDED_CHART_OPTIONS).filter((path) => !extracted.has(path))).toEqual([]);
  });

  it('gives each option a control that fits its type', () => {
    for (const option of CURATED_CHART_OPTIONS) {
      expectFit(option.control, extracted.get(option.path)?.type, option.path);
    }
  });

  it('knows every enum the typings use', () => {
    const names = [...GENERATED.chart, ...Object.values(GENERATED.series).flat()].flatMap(
      (option) => (option.type.kind === 'enum' ? [option.type.name] : []),
    );
    expect(names.filter((name) => !isEnumRef(name))).toEqual([]);
  });

  it('links each option to its entry in the API docs', () => {
    const meta = CHART_OPTIONS.find((option) => option.path === 'timeScale.rightOffset');
    expect(meta?.docsUrl).toBe(
      'https://tradingview.github.io/lightweight-charts/docs/api/interfaces/HorzScaleOptions#rightoffset',
    );
    expect(meta?.description).toContain('margin space in bars');
  });

  it('marks options that need a fresh chart', () => {
    const recreate = CHART_OPTIONS.filter((option) => option.recreate).map((option) => option.path);
    expect(recreate).toEqual(
      expect.arrayContaining([
        'layout.colorSpace',
        'timeScale.rightOffsetPixels',
        'rightPriceScale.textColor',
      ]),
    );
    expect(recreate).not.toContain('layout.textColor');
  });

  it('finds options by label, path and description', () => {
    const border = CHART_OPTIONS.filter((option) => matchesSearch(option, 'border')).map(
      (option) => option.path,
    );
    expect(border).toEqual(
      expect.arrayContaining(['timeScale.borderColor', 'rightPriceScale.borderVisible']),
    );
    expect(border).not.toContain('layout.textColor');
    const rightMargins = CHART_OPTIONS.filter((option) => matchesSearch(option, 'right margin'));
    expect(rightMargins.map((option) => option.path)).toEqual(
      expect.arrayContaining([
        'rightPriceScale.scaleMargins.top',
        'rightPriceScale.scaleMargins.bottom',
      ]),
    );
    expect(rightMargins.map((option) => option.path)).not.toContain(
      'leftPriceScale.scaleMargins.top',
    );
  });
});

describe('series option registry', () => {
  it.each(SERIES_TYPES)('covers every %s option in the typings, or says why not', (type) => {
    const curated = CURATED_SERIES_OPTIONS.filter((option) => option.types.includes(type));
    const extractedPaths = byPath(GENERATED.series[type]);
    // Curated options must exist for every type they claim.
    expect(
      curated.map((option) => option.path).filter((path) => !extractedPaths.has(path)),
    ).toEqual([]);
    const covered = new Set([
      ...curated.map((option) => option.path),
      ...Object.keys(EXCLUDED_SERIES_OPTIONS),
    ]);
    const uncovered = GENERATED.series[type]
      .filter((option) => !option.deprecated)
      .map((option) => option.path)
      .filter((path) => !covered.has(path));
    // New library options show up here. Curate them in src/registry/series.ts.
    expect(uncovered).toEqual([]);
  });

  it('excludes only options that exist', () => {
    const all = new Set(Object.values(GENERATED.series).flatMap((list) => list.map((o) => o.path)));
    expect(Object.keys(EXCLUDED_SERIES_OPTIONS).filter((path) => !all.has(path))).toEqual([]);
  });

  it('lists each option once per series type', () => {
    for (const type of SERIES_TYPES) {
      const paths = seriesOptionsFor(type).map((option) => option.path);
      expect(
        paths.filter((path, index) => paths.indexOf(path) !== index),
        type,
      ).toEqual([]);
    }
  });

  it('gives each option a control that fits its type, for every series type', () => {
    for (const option of CURATED_SERIES_OPTIONS) {
      for (const type of option.types) {
        const extractedType = byPath(GENERATED.series[type]).get(option.path)?.type;
        expectFit(option.control, extractedType, `${type}.${option.path}`);
      }
    }
  });

  it('links series options to the interface that declares them', () => {
    const wick = SERIES_OPTIONS.find((option) => option.path === 'wickUpColor');
    expect(wick?.docsUrl).toBe(
      'https://tradingview.github.io/lightweight-charts/docs/api/interfaces/CandlestickStyleOptions#wickupcolor',
    );
    const title = SERIES_OPTIONS.find((option) => option.path === 'title');
    expect(title?.docsUrl).toContain('/SeriesOptionsCommon#title');
  });

  it('marks series options whose default is undefined', () => {
    const recreate = SERIES_OPTIONS.filter((option) => option.recreate).map((o) => o.path);
    expect(recreate).toEqual(
      expect.arrayContaining(['pointMarkersRadius', 'conflationThresholdFactor']),
    );
    expect(recreate).not.toContain('color');
  });

  it('describes the overlay scale options from PriceScaleOptions', () => {
    const extractedScale = byPath(GENERATED.priceScale);
    for (const option of CURATED_OVERLAY_SCALE_OPTIONS) {
      expectFit(option.control, extractedScale.get(option.path)?.type, option.path);
    }
    expect(OVERLAY_SCALE_OPTIONS.map((option) => option.docsUrl)).toContain(
      'https://tradingview.github.io/lightweight-charts/docs/api/interfaces/PriceScaleOptions#mode',
    );
  });

  it('finds series options by the series type', () => {
    const candles = seriesOptionsFor('Candlestick').filter((option) =>
      matchesSearch(option, 'candlestick wick', 'Candlestick Candlestick'),
    );
    expect(candles.map((option) => option.path)).toEqual(
      expect.arrayContaining(['wickVisible', 'wickUpColor', 'wickDownColor']),
    );
  });
});

describe('annotation option registry', () => {
  const groups: [string, readonly CuratedOption[], ExtractedOption[], Record<string, string>][] = [
    ['price line', CURATED_PRICE_LINE_OPTIONS, GENERATED.priceLine, EXCLUDED_PRICE_LINE_OPTIONS],
    ['markers', CURATED_MARKERS_OPTIONS, GENERATED.seriesMarkers, {}],
    ['watermark', CURATED_WATERMARK_OPTIONS, GENERATED.textWatermark, EXCLUDED_WATERMARK_OPTIONS],
    ['watermark line', CURATED_WATERMARK_LINE_OPTIONS, GENERATED.textWatermarkLine, {}],
  ];

  it.each(groups)(
    'covers every %s option in the typings, or says why not',
    (_, curated, all, excluded) => {
      const paths = byPath(all);
      for (const option of curated) {
        expectFit(option.control, paths.get(option.path)?.type, option.path);
      }
      const covered = new Set([...curated.map((option) => option.path), ...Object.keys(excluded)]);
      expect(all.map((option) => option.path).filter((path) => !covered.has(path))).toEqual([]);
      expect(Object.keys(excluded).filter((path) => !paths.has(path))).toEqual([]);
    },
  );

  it('links annotation options to the API docs', () => {
    expect(PRICE_LINE_OPTIONS.find((option) => option.path === 'axisLabelVisible')?.docsUrl).toBe(
      'https://tradingview.github.io/lightweight-charts/docs/api/interfaces/PriceLineOptions#axislabelvisible',
    );
    expect(WATERMARK_LINE_OPTIONS.find((option) => option.path === 'fontSize')?.docsUrl).toBe(
      'https://tradingview.github.io/lightweight-charts/docs/api/interfaces/TextWatermarkLineOptions#fontsize',
    );
  });
});
