import { useEffect, useRef, useState } from 'react';
import {
  createChart,
  CandlestickSeries,
  CrosshairMode,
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
      layout: {
        background: {
          color: '#131722',
        },
        textColor: '#d1d4dc',
        fontFamily:
          "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      },
      grid: {
        vertLines: {
          color: 'rgba(42, 46, 57, 0.6)',
        },
        horzLines: {
          color: 'rgba(42, 46, 57, 0.6)',
        },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
      },
      timeScale: {
        timeVisible: true,
        borderColor: '#2a2e39',
      },
    });

    const candlestickSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#089981',
      downColor: '#f23645',
      wickUpColor: '#089981',
      wickDownColor: '#f23645',
      borderVisible: false,
    });

    showCandlesRef.current = (data) => {
      candlestickSeries.setData(data);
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
