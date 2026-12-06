import { describe, expect, it } from 'vitest';

import { APP_NAME } from '../../src/app/brand.ts';

describe('brand', () => {
  it('uses the agreed product name', () => {
    expect(APP_NAME).toBe('customchart');
  });
});
