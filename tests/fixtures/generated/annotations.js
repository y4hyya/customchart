import {
  createChart,
  CandlestickSeries,
  LineSeries,
  createSeriesMarkers,
  createTextWatermark,
  LineStyle,
  TickMarkType,
} from 'lightweight-charts';

// Prices in USD.
const priceFormat = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

// Dates and times in America/New_York, where the library shows UTC.
const timeZone = 'America/New_York';
const crosshairTimeFormat = new Intl.DateTimeFormat('en-US', {
  timeZone,
  dateStyle: 'medium',
  timeStyle: 'short',
  hour12: true,
});
const tickMarkFormats = {
  [TickMarkType.Year]: { year: 'numeric' },
  [TickMarkType.Month]: { month: 'short' },
  [TickMarkType.DayOfMonth]: { day: 'numeric' },
  [TickMarkType.Time]: { hour: '2-digit', minute: '2-digit', hour12: true },
  [TickMarkType.TimeWithSeconds]: {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  },
};

function formatCrosshairTime(time) {
  return crosshairTimeFormat.format(new Date(time * 1000));
}

function formatTickMark(time, tickMarkType, locale) {
  const date = new Date(time * 1000);
  return date.toLocaleString(locale, {
    ...tickMarkFormats[tickMarkType],
    timeZone,
  });
}

// The chart fills the element with id "chart", so give that element a height.
const chart = createChart(document.getElementById('chart'), {
  autoSize: true,
  localization: {
    locale: 'en-US',
    priceFormatter: (price) => priceFormat.format(price),
    timeFormatter: formatCrosshairTime,
  },
  timeScale: {
    timeVisible: true,
    tickMarkFormatter: formatTickMark,
  },
});

const candlestickSeries = chart.addSeries(CandlestickSeries);
createTextWatermark(candlestickSeries.getPane(), {
  lines: [
    {
      text: 'BTCUSDT',
      color: 'rgba(120, 123, 134, 0.25)',
      fontSize: 64,
      fontStyle: 'bold',
    },
    {
      text: '1H',
      fontSize: 24,
    },
  ],
});
candlestickSeries.createPriceLine({
  price: 60000,
  color: '#2962FF',
  lineStyle: LineStyle.Dotted,
  title: 'Target',
});
candlestickSeries.createPriceLine({
  price: 45000,
  lineWidth: 2,
  axisLabelVisible: false,
});
createSeriesMarkers(
  candlestickSeries,
  [
    {
      time: 1796130000, // 2026-12-01 13:00 UTC
      position: 'aboveBar',
      shape: 'arrowDown',
      color: '#ef5350',
      text: 'Sell',
    },
    {
      time: 1796202000, // 2026-12-02 09:00 UTC
      position: 'belowBar',
      shape: 'arrowUp',
      color: '#26a69a',
      text: 'Buy',
      size: 2,
    },
    {
      time: 1796346000, // 2026-12-04 01:00 UTC
      position: 'atPriceTop',
      shape: 'circle',
      color: '#2962FF',
      price: 53637.54,
    },
    {
      time: 1796418000, // 2026-12-04 21:00 UTC
      position: 'inBar',
      shape: 'square',
      color: '#f7a600',
    },
  ],
  {
    zOrder: 'top',
  },
);

const lineSeries = chart.addSeries(LineSeries, {}, 1);
createTextWatermark(lineSeries.getPane(), {
  horzAlign: 'left',
  vertAlign: 'top',
  lines: [
    {
      text: 'Close',
      color: 'rgba(41, 98, 255, 0.3)',
      fontSize: 24,
    },
  ],
});
createSeriesMarkers(
  lineSeries,
  [
    {
      time: 1796346000, // 2026-12-04 01:00 UTC
      position: 'aboveBar',
      shape: 'circle',
      color: '#2962FF',
      text: 'Low',
    },
  ],
  {
    autoScale: false,
  },
);

// BTCUSDT candles from Binance. Replace this function to chart your own data.
async function loadCandles() {
  const params = new URLSearchParams({
    symbol: 'BTCUSDT',
    interval: '1h',
    limit: '300',
    endTime: '1796508000000',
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
  lineSeries.setData(candles.map(toLineData));
});

// Series without OHLC bars plot the close price.
function toLineData(candle) {
  return { time: candle.time, value: candle.close };
}
