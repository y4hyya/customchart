import { useEffect, useRef, useState } from 'react';
import {
  createChart,
  LineSeries,
  CrosshairMode,
  LineStyle,
  LineType,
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
      layout: {
        background: {
          color: 'white',
        },
        textColor: '#333',
        fontSize: 13,
      },
      grid: {
        vertLines: {
          visible: false,
        },
        horzLines: {
          style: LineStyle.Dotted,
          color: '#eeeeee',
        },
      },
      crosshair: {
        mode: CrosshairMode.Hidden,
      },
      rightPriceScale: {
        borderVisible: false,
      },
      timeScale: {
        borderVisible: false,
      },
    });

    const lineSeries = chart.addSeries(LineSeries, {
      color: '#2962FF',
      lineWidth: 2,
      lineType: LineType.Curved,
      priceLineVisible: false,
    });

    showCandlesRef.current = (data) => {
      lineSeries.setData(data.map(toLineData));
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
    interval: '1d',
    limit: '200',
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
