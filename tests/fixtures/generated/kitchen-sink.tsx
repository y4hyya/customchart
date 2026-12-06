import { useEffect, useRef, useState } from 'react';
import {
  createChart,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  LineStyle,
  PriceScaleMode,
  TrackingModeExitMode,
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
          type: ColorType.VerticalGradient,
          topColor: '#0f172a',
          bottomColor: 'rgba(15, 23, 42, 0.6)',
        },
        textColor: 'hsl(210, 20%, 80%)',
        fontSize: 11,
        panes: {
          separatorColor: '#334155',
          enableResize: false,
        },
      },
      leftPriceScale: {
        visible: true,
        mode: PriceScaleMode.Logarithmic,
        scaleMargins: {
          top: 0.15,
          bottom: 0.25,
        },
        borderColor: '#475569',
      },
      rightPriceScale: {
        invertScale: true,
        textColor: '#94a3b8',
        minimumWidth: 72,
      },
      overlayPriceScales: {
        ticksVisible: true,
      },
      crosshair: {
        mode: CrosshairMode.MagnetOHLC,
        vertLine: {
          color: '#38bdf8',
          width: 2,
          style: LineStyle.Solid,
          labelBackgroundColor: '#0369a1',
        },
        horzLine: {
          visible: false,
        },
      },
      grid: {
        vertLines: {
          visible: false,
        },
        horzLines: {
          color: 'rgba(148, 163, 184, 0.15)',
          style: LineStyle.Dashed,
        },
      },
      handleScroll: {
        mouseWheel: false,
      },
      handleScale: {
        axisPressedMouseMove: {
          price: false,
        },
        pinch: false,
      },
      kineticScroll: {
        mouse: true,
      },
      trackingMode: {
        exitMode: TrackingModeExitMode.OnTouchEnd,
      },
      localization: {
        locale: 'de-DE',
        dateFormat: 'dd.MM.yyyy',
      },
      timeScale: {
        timeVisible: true,
        secondsVisible: false,
        barSpacing: 9,
        rightOffset: 5,
        rightOffsetPixels: 40,
        fixLeftEdge: true,
        borderColor: '#475569',
      },
      hoveredSeriesOnTop: false,
    });

    const candlestickSeries = chart.addSeries(CandlestickSeries);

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
    interval: '4h',
    limit: '150',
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
