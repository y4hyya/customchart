import { describe, expect, it } from 'vitest';

import { diffAgainst, diffLeaves, normalizeOptions } from '../../src/config/normalize.ts';

const defaults = {
  layout: { background: { type: 'solid', color: '#FFFFFF' }, textColor: '#191919', fontSize: 12 },
  grid: { vertLines: { color: '#D6DCDE', visible: true }, horzLines: { color: '#D6DCDE' } },
  crosshair: { mode: 1 },
};

describe('diffAgainst', () => {
  it('keeps only values that differ from the defaults', () => {
    expect(
      diffAgainst(defaults, {
        layout: { textColor: '#191919', fontSize: 14 },
        grid: { vertLines: { color: '#D6DCDE', visible: false } },
      }),
    ).toEqual({ layout: { fontSize: 14 }, grid: { vertLines: { visible: false } } });
  });

  it('returns undefined when everything equals the defaults', () => {
    expect(diffAgainst(defaults, { crosshair: { mode: 1 }, layout: {} })).toBeUndefined();
  });

  it('orders keys like the defaults, whatever order they were set in', () => {
    const result = diffAgainst(defaults, { crosshair: { mode: 0 }, layout: { fontSize: 20 } });
    expect(Object.keys(result as object)).toEqual(['layout', 'crosshair']);
  });

  it('keeps values whose default is undefined, and unknown keys last', () => {
    expect(diffAgainst(defaults, { custom: { x: 1 }, layout: { fontFamily: 'Inter' } })).toEqual({
      layout: { fontFamily: 'Inter' },
      custom: { x: 1 },
    });
  });

  it('compares arrays as a whole', () => {
    expect(diffAgainst({ lines: [1, 2] }, { lines: [1, 2] })).toBeUndefined();
    expect(diffAgainst({ lines: [1, 2] }, { lines: [1] })).toEqual({ lines: [1] });
  });

  it('normalizeOptions always returns an object', () => {
    expect(normalizeOptions(defaults, { crosshair: { mode: 1 } })).toEqual({});
  });
});

describe('diffLeaves', () => {
  it('reports added, changed and removed leaves', () => {
    const changes = diffLeaves(
      { grid: { vertLines: { color: 'red' } }, crosshair: { mode: 0 } },
      { grid: { vertLines: { color: 'blue' } }, layout: { fontSize: 14 } },
    );
    expect(changes).toEqual([
      { path: 'grid.vertLines.color', previous: 'red', next: 'blue' },
      { path: 'crosshair.mode', previous: 0, next: undefined },
      { path: 'layout.fontSize', previous: undefined, next: 14 },
    ]);
  });
});
