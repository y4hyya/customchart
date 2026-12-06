import {
  createChart,
  CandlestickSeries,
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
});
