import { ColorType, LineStyle, type SeriesPartialOptionsMap } from 'lightweight-charts';

import type { ChartOptionsPatch, SeriesType } from '../config/types.ts';

/**
 * A built-in look: colors, fonts, grid, crosshair and borders for the chart, colors for each
 * series type and for volume bars. Applying one restyles the chart and keeps everything else
 * (see src/presets/index.ts).
 */
export interface Look {
  id: string;
  name: string;
  description: string;
  chart: ChartOptionsPatch;
  series: { [T in SeriesType]?: SeriesPartialOptionsMap[T] };
  volume?: { upColor: string; downColor: string };
}

/** Up and down colors for both candle styles, with matching borders and wicks. */
function candles(up: string, down: string) {
  return {
    Candlestick: {
      upColor: up,
      downColor: down,
      borderUpColor: up,
      borderDownColor: down,
      wickUpColor: up,
      wickDownColor: down,
    },
    Bar: { upColor: up, downColor: down },
  };
}

/** Colors for the line types, from one line color and a fill (an `rgba()` with `{alpha}`). */
function lines(
  line: string,
  fill: (alpha: number) => string,
  below: string,
  belowFill: (alpha: number) => string,
) {
  return {
    Line: { color: line, lineWidth: 2 as const },
    Area: { lineColor: line, topColor: fill(0.28), bottomColor: fill(0), lineWidth: 2 as const },
    Baseline: {
      topLineColor: line,
      topFillColor1: fill(0.28),
      topFillColor2: fill(0.04),
      bottomLineColor: below,
      bottomFillColor1: belowFill(0.04),
      bottomFillColor2: belowFill(0.28),
      lineWidth: 2 as const,
    },
  };
}

const rgba = (rgb: string) => (alpha: number) => `rgba(${rgb}, ${String(alpha)})`;

export const LOOKS: readonly Look[] = [
  {
    id: 'classic-light',
    name: 'Classic Light',
    description: "The library's own look: white, with teal and red candles.",
    chart: {},
    series: {},
  },
  {
    id: 'classic-dark',
    name: 'Classic Dark',
    description: 'Deep navy with soft gray text and quiet grid lines.',
    chart: {
      layout: {
        background: { type: ColorType.Solid, color: '#131722' },
        textColor: '#D1D4DC',
        panes: { separatorColor: '#2A2E39' },
      },
      grid: { vertLines: { color: '#1E222D' }, horzLines: { color: '#1E222D' } },
      rightPriceScale: { borderColor: '#2A2E39' },
      leftPriceScale: { borderColor: '#2A2E39' },
      timeScale: { borderColor: '#2A2E39' },
    },
    series: {},
  },
  {
    id: 'minimal',
    name: 'Minimal',
    description: 'Monochrome hollow candles, no borders and only horizontal grid lines.',
    chart: {
      layout: { textColor: '#6B7280', panes: { separatorColor: '#E5E7EB' } },
      grid: { vertLines: { visible: false }, horzLines: { color: '#F1F2F4' } },
      crosshair: {
        vertLine: { color: '#9CA3AF', style: LineStyle.Dashed, labelBackgroundColor: '#374151' },
        horzLine: { color: '#9CA3AF', style: LineStyle.Dashed, labelBackgroundColor: '#374151' },
      },
      rightPriceScale: { borderVisible: false },
      leftPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false },
    },
    series: {
      Candlestick: {
        upColor: 'rgba(255, 255, 255, 0)',
        downColor: '#111827',
        borderUpColor: '#111827',
        borderDownColor: '#111827',
        wickUpColor: '#111827',
        wickDownColor: '#111827',
      },
      Bar: { upColor: '#111827', downColor: '#9CA3AF' },
      ...lines('#111827', rgba('17, 24, 39'), '#9CA3AF', rgba('156, 163, 175')),
      Histogram: { color: '#D1D5DB' },
    },
    volume: { upColor: 'rgba(17, 24, 39, 0.12)', downColor: 'rgba(17, 24, 39, 0.3)' },
  },
  {
    id: 'terminal',
    name: 'Terminal',
    description: 'Phosphor green on black, in a monospace font with dotted grid lines.',
    chart: {
      layout: {
        background: { type: ColorType.Solid, color: '#050805' },
        textColor: '#33FF66',
        fontFamily: "Menlo, Monaco, Consolas, 'Courier New', monospace",
        panes: { separatorColor: 'rgba(51, 255, 102, 0.3)' },
      },
      grid: {
        vertLines: { color: 'rgba(51, 255, 102, 0.1)', style: LineStyle.Dotted },
        horzLines: { color: 'rgba(51, 255, 102, 0.1)', style: LineStyle.Dotted },
      },
      crosshair: {
        vertLine: { color: 'rgba(51, 255, 102, 0.6)', labelBackgroundColor: '#33FF66' },
        horzLine: { color: 'rgba(51, 255, 102, 0.6)', labelBackgroundColor: '#33FF66' },
      },
      rightPriceScale: { borderColor: 'rgba(51, 255, 102, 0.3)' },
      leftPriceScale: { borderColor: 'rgba(51, 255, 102, 0.3)' },
      timeScale: { borderColor: 'rgba(51, 255, 102, 0.3)' },
    },
    series: {
      ...candles('#33FF66', '#FF5555'),
      ...lines('#33FF66', rgba('51, 255, 102'), '#FF5555', rgba('255, 85, 85')),
      Histogram: { color: '#33FF66' },
    },
    volume: { upColor: 'rgba(51, 255, 102, 0.35)', downColor: 'rgba(255, 85, 85, 0.35)' },
  },
  {
    id: 'pastel',
    name: 'Pastel',
    description: 'Mint and rose candles and a lavender line on warm cream.',
    chart: {
      layout: {
        background: { type: ColorType.Solid, color: '#FFFBF5' },
        textColor: '#5B5675',
        panes: { separatorColor: '#EDE4D8' },
      },
      grid: { vertLines: { color: '#F3ECE2' }, horzLines: { color: '#F3ECE2' } },
      crosshair: {
        vertLine: { color: '#B8AFCB', labelBackgroundColor: '#8E84B0' },
        horzLine: { color: '#B8AFCB', labelBackgroundColor: '#8E84B0' },
      },
      rightPriceScale: { borderColor: '#E8DFD3' },
      leftPriceScale: { borderColor: '#E8DFD3' },
      timeScale: { borderColor: '#E8DFD3' },
    },
    series: {
      ...candles('#6CC4A1', '#F2909B'),
      ...lines('#9B8AE6', rgba('155, 138, 230'), '#F2909B', rgba('242, 144, 155')),
      Histogram: { color: '#A9C8EC' },
    },
    volume: { upColor: 'rgba(108, 196, 161, 0.45)', downColor: 'rgba(242, 144, 155, 0.45)' },
  },
  {
    id: 'high-contrast',
    name: 'High contrast',
    description: 'Black text and borders, larger labels, and blue and orange for color-blind eyes.',
    chart: {
      layout: { textColor: '#000000', fontSize: 14, panes: { separatorColor: '#000000' } },
      grid: { vertLines: { color: '#D0D0D0' }, horzLines: { color: '#D0D0D0' } },
      crosshair: {
        vertLine: { color: '#000000', style: LineStyle.Solid, labelBackgroundColor: '#000000' },
        horzLine: { color: '#000000', style: LineStyle.Solid, labelBackgroundColor: '#000000' },
      },
      rightPriceScale: { borderColor: '#000000' },
      leftPriceScale: { borderColor: '#000000' },
      timeScale: { borderColor: '#000000' },
    },
    series: {
      ...candles('#0072B2', '#D55E00'),
      Line: { color: '#0072B2' },
      Area: {
        lineColor: '#0072B2',
        topColor: 'rgba(0, 114, 178, 0.35)',
        bottomColor: 'rgba(0, 114, 178, 0.05)',
      },
      Baseline: {
        topLineColor: '#0072B2',
        topFillColor1: 'rgba(0, 114, 178, 0.35)',
        topFillColor2: 'rgba(0, 114, 178, 0.05)',
        bottomLineColor: '#D55E00',
        bottomFillColor1: 'rgba(213, 94, 0, 0.05)',
        bottomFillColor2: 'rgba(213, 94, 0, 0.35)',
      },
      Histogram: { color: '#0072B2' },
    },
    volume: { upColor: 'rgba(0, 114, 178, 0.5)', downColor: 'rgba(213, 94, 0, 0.5)' },
  },
];
