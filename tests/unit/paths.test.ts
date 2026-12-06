import { describe, expect, it } from 'vitest';

import {
  deepClone,
  deepEqual,
  getPath,
  leafPaths,
  setPath,
  unsetPath,
} from '../../src/config/paths.ts';

describe('getPath / setPath / unsetPath', () => {
  it('reads nested values and returns undefined for missing ones', () => {
    const source = { grid: { vertLines: { color: 'red' } } };
    expect(getPath(source, 'grid.vertLines.color')).toBe('red');
    expect(getPath(source, 'grid.horzLines.color')).toBeUndefined();
    expect(getPath(source, 'grid.vertLines.color.length')).toBeUndefined();
  });

  it('creates intermediate objects when setting', () => {
    const target = {};
    setPath(target, 'layout.background.color', '#000');
    expect(target).toEqual({ layout: { background: { color: '#000' } } });
  });

  it('removes parents left empty after unsetting', () => {
    const target = { layout: { background: { color: '#000' }, textColor: 'red' } };
    unsetPath(target, 'layout.background.color');
    expect(target).toEqual({ layout: { textColor: 'red' } });
    unsetPath(target, 'layout.textColor');
    expect(target).toEqual({});
  });

  it('ignores unset paths that do not exist', () => {
    const target = { a: 1 };
    unsetPath(target, 'b.c.d');
    expect(target).toEqual({ a: 1 });
  });
});

describe('deepEqual / deepClone / leafPaths', () => {
  it('compares nested data and treats undefined keys as absent', () => {
    expect(deepEqual({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] })).toBe(true);
    expect(deepEqual({ a: 1, b: undefined }, { a: 1 })).toBe(true);
    expect(deepEqual({ a: [1] }, { a: [1, 2] })).toBe(false);
    expect(deepEqual(Number.NaN, Number.NaN)).toBe(true);
  });

  it('clones data but keeps functions by reference', () => {
    const formatter = (price: number) => price.toFixed(1);
    const source = { localization: { priceFormatter: formatter }, list: [{ a: 1 }] };
    const copy = deepClone(source);
    expect(copy).toEqual(source);
    expect(copy.list).not.toBe(source.list);
    expect(copy.localization.priceFormatter).toBe(formatter);
  });

  it('lists leaf paths, treating arrays as leaves', () => {
    expect(leafPaths({ a: { b: 1, c: [1, 2] }, d: 'x', e: undefined })).toEqual([
      'a.b',
      'a.c',
      'd',
    ]);
  });
});
