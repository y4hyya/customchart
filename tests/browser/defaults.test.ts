import { ColorType, CrosshairMode, LineStyle, PriceLineSource } from 'lightweight-charts';
import { describe, expect, it } from 'vitest';

import { readRuntimeDefaults } from '../../src/config/defaults.ts';
import { SERIES_TYPES } from '../../src/config/types.ts';

describe('readRuntimeDefaults', () => {
  const defaults = readRuntimeDefaults();

  it('reads the full chart options from a real chart', () => {
    expect(defaults.libVersion).toBe('5.3.0');
    expect(defaults.chart.layout.background).toEqual({ type: ColorType.Solid, color: '#FFFFFF' });
    expect(defaults.chart.crosshair.mode).toBe(CrosshairMode.Magnet);
    expect(defaults.chart.localization.locale).toBe(navigator.language);
    expect(defaults.chart.timeScale.tickMarkFormatter).toBeUndefined();
  });

  it('reads defaults for every series type', () => {
    for (const type of SERIES_TYPES) {
      expect(defaults.series[type].priceLineStyle).toBe(LineStyle.Dashed);
    }
    expect(defaults.series.Candlestick.upColor).toBe('#26a69a');
    expect(defaults.series.Line.lineWidth).toBe(3);
  });

  it('reads price scale and price line defaults', () => {
    expect(defaults.priceScales.right.visible).toBe(true);
    expect(defaults.priceScales.left.visible).toBe(false);
    expect(defaults.priceScales.overlay.scaleMargins).toEqual({ top: 0.2, bottom: 0.1 });
    expect(defaults.priceLine).not.toHaveProperty('price');
    expect(defaults.series.Line.priceLineSource).toBe(PriceLineSource.LastBar);
  });

  it('reads pane stretch factors: the default pane starts at twice the others', () => {
    expect(defaults.panes).toEqual({ mainStretchFactor: 2, addedStretchFactor: 1 });
  });

  it('cleans up the hidden chart', () => {
    expect(document.body.children).toHaveLength(0);
  });
});
