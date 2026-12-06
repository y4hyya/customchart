import {
  createChart,
  CandlestickSeries,
  CrosshairMode,
} from 'lightweight-charts';

// The chart fills the element with id "chart", so give that element a height.
const chart = createChart(document.getElementById('chart'), {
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

// BTCUSDT candles from Binance. Replace this function to chart your own data.
async function loadCandles() {
  const params = new URLSearchParams({
    symbol: 'BTCUSDT',
    interval: '1h',
    limit: '300',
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
