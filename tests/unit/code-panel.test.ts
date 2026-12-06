import { describe, expect, it } from 'vitest';

import { changedLines } from '../../src/app/code/lineDiff.ts';
import { lineShows, optionTag, tagAndParents } from '../../src/state/codeTags.ts';

describe('changedLines', () => {
  const lines = (text: string) => text.split('');

  it('finds nothing when nothing changed', () => {
    expect(changedLines(lines('abc'), lines('abc'))).toEqual([]);
  });

  it('finds a changed line between unchanged ones', () => {
    expect(changedLines(lines('abcde'), lines('abXde'))).toEqual([2]);
  });

  it('finds inserted lines, not the lines they push down', () => {
    expect(changedLines(lines('abcde'), lines('abXYcde'))).toEqual([2, 3]);
    expect(changedLines(lines('abc'), lines('Xabc'))).toEqual([0]);
  });

  it('finds nothing to flash when lines are only removed', () => {
    expect(changedLines(lines('abcde'), lines('abe'))).toEqual([]);
  });

  it('keeps lines that moved past an insertion', () => {
    // "b" and "d" stay; "X" and "c" (moved) are new in place.
    expect(changedLines(lines('abcd'), lines('abXdc'))).toEqual([2, 4]);
  });

  it('flags every new line when everything changed', () => {
    expect(changedLines(lines('abc'), lines('XYZ'))).toEqual([0, 1, 2]);
  });
});

describe('code tags', () => {
  it('tags options the way codegen tags their lines', () => {
    expect(optionTag({ kind: 'chart' }, 'layout.textColor')).toBe('chart.layout.textColor');
    expect(optionTag({ kind: 'series', seriesId: 'candles' }, 'upColor')).toBe(
      'series.candles.options.upColor',
    );
    expect(optionTag({ kind: 'priceScale', paneId: 'main', scaleId: 'volume' }, 'mode')).toBe(
      'panes.main.priceScales.volume.mode',
    );
  });

  it('matches a line to the option it shows or contains', () => {
    expect(lineShows('chart.layout.background.color', 'chart.layout.background')).toBe(true);
    expect(lineShows('chart.layout.background', 'chart.layout.background')).toBe(true);
    expect(lineShows('chart.layout', 'chart.layout.background')).toBe(false);
    expect(lineShows('chart.layout.backgroundX', 'chart.layout.background')).toBe(false);
  });

  it('lists a tag and its parents, most specific first', () => {
    expect(tagAndParents('a.b.c')).toEqual(['a.b.c', 'a.b', 'a']);
  });
});
