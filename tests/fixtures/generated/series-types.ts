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

// The chart fills the element with id "chart", so give that element a height.
const container = document.getElementById('chart');
if (!container) throw new Error('No element with id "chart"');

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

interface Candle {
  time: UTCTimestamp;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

// BTCUSDT candles from Binance. Replace this function to chart your own data.
async function loadCandles(): Promise<Candle[]> {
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

loadCandles().then((candles) => {
  candlestickSeries.setData(candles);
  barSeries.setData(candles);
  lineSeries.setData(candles.map(toLineData));
  areaSeries.setData(candles.map(toLineData));
  baselineSeries.setData(candles.map(toLineData));
  histogramSeries.setData(candles.map(toLineData));
});

// Series without OHLC bars plot the close price.
function toLineData(candle: Candle): LineData<UTCTimestamp> {
  return { time: candle.time, value: candle.close };
}
