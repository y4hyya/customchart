import {
  createChart,
  LineSeries,
  CrosshairMode,
  LineStyle,
  LineType,
} from 'lightweight-charts';

// The chart fills the element with id "chart", so give that element a height.
const chart = createChart(document.getElementById('chart'), {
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

// BTCUSDT candles from Binance. Replace this function to chart your own data.
async function loadCandles() {
  const params = new URLSearchParams({
    symbol: 'BTCUSDT',
    interval: '1d',
    limit: '200',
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
  lineSeries.setData(candles.map(toLineData));
});

// Series without OHLC bars plot the close price.
function toLineData(candle) {
  return { time: candle.time, value: candle.close };
}
