import { version } from 'lightweight-charts';
import { describe, expect, it } from 'vitest';

import { CURATED_CHART_OPTIONS, EXCLUDED_CHART_OPTIONS } from '../../src/registry/curated.ts';
import { isEnumRef } from '../../src/registry/enums.ts';
import type { ExtractedType } from '../../src/registry/extracted.ts';
import { CHART_OPTIONS, GENERATED, matchesSearch } from '../../src/registry/index.ts';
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
};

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
      const type = extracted.get(option.path)?.type;
      expect(FITS[option.control.kind], option.path).toContain(type?.kind);
      if (option.control.kind === 'enum') {
        expect(type, option.path).toEqual({ kind: 'enum', name: option.control.enum });
      }
      if (option.control.kind === 'select' && type?.kind === 'literal') {
        expect([...option.control.options].sort(), option.path).toEqual([...type.values].sort());
      }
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
