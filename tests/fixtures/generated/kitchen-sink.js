import {
  createChart,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  LineStyle,
  PriceScaleMode,
  TrackingModeExitMode,
} from 'lightweight-charts';

// The chart fills the element with id "chart", so give that element a height.
const chart = createChart(document.getElementById('chart'), {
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

// BTCUSDT candles from Binance. Replace this function to chart your own data.
async function loadCandles() {
  const params = new URLSearchParams({
    symbol: 'BTCUSDT',
    interval: '4h',
    limit: '150',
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
