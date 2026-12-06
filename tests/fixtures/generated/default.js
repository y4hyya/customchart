import { createChart, CandlestickSeries } from 'lightweight-charts';

// The chart fills the element with id "chart", so give that element a height.
const chart = createChart(document.getElementById('chart'), {
  autoSize: true,
  timeScale: {
    timeVisible: true,
  },
});

const candlestickSeries = chart.addSeries(CandlestickSeries);

// BTCUSDT candles from Binance. Replace this function to chart your own data.
async function loadCandles() {
  const params = new URLSearchParams({
    symbol: 'BTCUSDT',
    interval: '1h',
    limit: '500',
  });
  const url = `https://data-api.binance.vision/api/v3/klines?${params}`;
  const response = await fetch(url);
  const klines = await response.json();
  return klines.map((kline) => ({
    time: Math.floor(kline[0] / 1000),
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
