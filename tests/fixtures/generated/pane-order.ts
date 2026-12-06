import {
  createChart,
  AreaSeries,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  type HistogramData,
  type LineData,
  type UTCTimestamp,
} from 'lightweight-charts';

// The chart fills the element with id "chart", so give that element a height.
const container = document.getElementById('chart');
if (!container) throw new Error('No element with id "chart"');

const chart = createChart(container, {
  autoSize: true,
  timeScale: {
    timeVisible: true,
  },
});

const candlestickSeries = chart.addSeries(CandlestickSeries);

const areaSeries = chart.addSeries(AreaSeries, {}, 1);
areaSeries.getPane().setStretchFactor(0.5);

const lineSeries = chart.addSeries(
  LineSeries,
  {
    color: '#f59e0b',
  },
  2,
);
lineSeries.getPane().setStretchFactor(0.4);

const volumeSeries = chart.addSeries(
  HistogramSeries,
  {
    priceFormat: {
      type: 'volume',
    },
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
    limit: '500',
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
  areaSeries.setData(candles.map(toLineData));
  lineSeries.setData(candles.map(toLineData));
  volumeSeries.setData(candles.map(toVolumeData));
});

// Series without OHLC bars plot the close price.
function toLineData(candle: Candle): LineData<UTCTimestamp> {
  return { time: candle.time, value: candle.close };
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
