import { useEffect, useRef, useState } from 'react';
import {
  createChart,
  AreaSeries,
  BarSeries,
  BaselineSeries,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  LastPriceAnimationMode,
  LineStyle,
  LineType,
  PriceLineSource,
  type LineData,
  type UTCTimestamp,
} from 'lightweight-charts';

export interface Candle {
  time: UTCTimestamp;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export function Chart({ candles }: { candles: Candle[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  // Set while the chart exists: shows new candles without a new chart.
  const showCandlesRef = useRef<((candles: Candle[]) => void) | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const chart = createChart(container, {
      autoSize: true,
      leftPriceScale: {
        visible: true,
      },
      timeScale: {
        timeVisible: true,
      },
    });

    const candlestickSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#22c55e',
      downColor: '#ef4444',
      borderVisible: false,
      wickUpColor: '#16a34a',
      wickDownColor: '#dc2626',
      title: 'BTC',
      priceLineColor: '#f59e0b',
      priceLineStyle: LineStyle.Solid,
      priceFormat: {
        precision: 1,
        minMove: 0.1,
      },
    });
    candlestickSeries.getPane().setStretchFactor(3);

    const barSeries = chart.addSeries(BarSeries, {
      upColor: 'rgba(34, 197, 94, 0.6)',
      downColor: 'rgba(239, 68, 68, 0.6)',
      openVisible: false,
      thinBars: false,
      priceScaleId: 'left',
      lastValueVisible: false,
    });

    const lineSeries = chart.addSeries(
      LineSeries,
      {
        color: '#8b5cf6',
        lineStyle: LineStyle.Dotted,
        lineWidth: 2,
        lineType: LineType.Curved,
        pointMarkersVisible: true,
        pointMarkersRadius: 2,
        crosshairMarkerRadius: 6,
        crosshairMarkerBackgroundColor: '#ffffff',
        priceLineSource: PriceLineSource.LastVisible,
      },
      1,
    );

    const areaSeries = chart.addSeries(
      AreaSeries,
      {
        topColor: 'rgba(14, 165, 233, 0.4)',
        bottomColor: 'rgba(14, 165, 233, 0)',
        invertFilledArea: true,
        lineColor: '#0ea5e9',
        lineWidth: 1,
        priceScaleId: 'area',
        visible: false,
      },
      1,
    );

    const baselineSeries = chart.addSeries(
      BaselineSeries,
      {
        baseValue: {
          price: 100000,
        },
        topLineColor: '#059669',
        bottomLineColor: '#e11d48',
        relativeGradient: true,
        lineType: LineType.WithSteps,
        lastPriceAnimation: LastPriceAnimationMode.Continuous,
      },
      2,
    );
    baselineSeries.getPane().setStretchFactor(0.6);

    const histogramSeries = chart.addSeries(
      HistogramSeries,
      {
        color: 'rgba(148, 163, 184, 0.5)',
        base: 90000,
        priceLineVisible: false,
        priceFormat: {
          type: 'percent',
        },
        hitTestTolerance: 6,
      },
      2,
    );

    showCandlesRef.current = (data) => {
      candlestickSeries.setData(data);
      barSeries.setData(data);
      lineSeries.setData(data.map(toLineData));
      areaSeries.setData(data.map(toLineData));
      baselineSeries.setData(data.map(toLineData));
      histogramSeries.setData(data.map(toLineData));
    };
    return () => {
      showCandlesRef.current = null;
      chart.remove();
    };
  }, []);

  useEffect(() => {
    showCandlesRef.current?.(candles);
  }, [candles]);

  return <div ref={containerRef} style={{ height: 400 }} />;
}

// BTCUSDT candles from Binance. Replace this function to chart your own data.
export async function loadCandles(): Promise<Candle[]> {
  const params = new URLSearchParams({
    symbol: 'BTCUSDT',
    interval: '1h',
    limit: '300',
  });
  const url = `https://data-api.binance.vision/api/v3/klines?${params}`;
  const response = await fetch(url);
  type Kline = [
    openTime: number,
    open: string,
    high: string,
    low: string,
    close: string,
    volume: string,
  ];
  const klines = (await response.json()) as Kline[];
  return klines.map((kline) => ({
    time: Math.floor(kline[0] / 1000) as UTCTimestamp,
    open: Number(kline[1]),
    high: Number(kline[2]),
    low: Number(kline[3]),
    close: Number(kline[4]),
    volume: Number(kline[5]),
  }));
}

/** Loads the candles and shows them in the chart. */
export default function App() {
  const [candles, setCandles] = useState<Candle[]>([]);

  useEffect(() => {
    loadCandles().then(setCandles);
  }, []);

  return <Chart candles={candles} />;
}

// Series without OHLC bars plot the close price.
function toLineData(candle: Candle): LineData<UTCTimestamp> {
  return { time: candle.time, value: candle.close };
}
