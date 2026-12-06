import { useEffect, useRef, useState } from 'react';
import {
  createChart,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  PriceScaleMode,
  type HistogramData,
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
      timeScale: {
        timeVisible: true,
      },
    });

    const candlestickSeries = chart.addSeries(CandlestickSeries);

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: {
        type: 'volume',
      },
      priceScaleId: 'volume',
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: {
        top: 0.8,
        bottom: 0,
      },
    });

    const volumeSeries2 = chart.addSeries(
      HistogramSeries,
      {
        priceFormat: {
          type: 'volume',
        },
        lastValueVisible: false,
      },
      1,
    );

    const volumeSeries3 = chart.addSeries(
      LineSeries,
      {
        priceScaleId: 'spread',
        lineWidth: 1,
      },
      1,
    );
    volumeSeries3.priceScale().applyOptions({
      mode: PriceScaleMode.Logarithmic,
      scaleMargins: {
        top: 0.05,
        bottom: 0.1,
      },
    });

    showCandlesRef.current = (data) => {
      candlestickSeries.setData(data);
      volumeSeries.setData(data.map(toVolumeData));
      volumeSeries2.setData(data.map(toVolumeData2));
      volumeSeries3.setData(data.map(toVolumeData2));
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
    interval: '4h',
    limit: '400',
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

// Volume bars take the color of their candle's direction.
function toVolumeData(candle: Candle): HistogramData<UTCTimestamp> {
  const up = candle.close >= candle.open;
  return {
    time: candle.time,
    value: candle.volume,
    color: up ? 'rgba(38, 166, 154, 0.5)' : 'rgba(239, 83, 80, 0.5)',
  };
}

function toVolumeData2(candle: Candle): HistogramData<UTCTimestamp> {
  const up = candle.close >= candle.open;
  return {
    time: candle.time,
    value: candle.volume,
    color: up ? '#26a69a' : '#ef5350',
  };
}
