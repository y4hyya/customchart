import {
  createChart,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  PriceScaleMode,
  type HistogramData,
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

loadCandles().then((candles) => {
  candlestickSeries.setData(candles);
  volumeSeries.setData(candles.map(toVolumeData));
  volumeSeries2.setData(candles.map(toVolumeData2));
  volumeSeries3.setData(candles.map(toVolumeData2));
});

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
