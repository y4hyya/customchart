import {
  createChart,
  LineSeries,
  type IChartApi,
  type PriceLineOptions,
  type PriceScaleOptions,
  type SeriesOptionsMap,
  type TimeChartOptions,
} from 'lightweight-charts';

import { LIB_VERSION, SERIES_DEFINITIONS } from './library.ts';
import { deepClone } from './paths.ts';
import { SERIES_TYPES, type SeriesType } from './types.ts';

export type SeriesDefaults = { [T in SeriesType]: SeriesOptionsMap[T] };

/** Library defaults read from a real chart, so they can never drift from the installed version. */
export interface RuntimeDefaults {
  libVersion: string;
  chart: TimeChartOptions;
  series: SeriesDefaults;
  priceScales: { right: PriceScaleOptions; left: PriceScaleOptions; overlay: PriceScaleOptions };
  priceLine: Omit<PriceLineOptions, 'price'>;
  /** The default pane starts with twice the stretch factor of panes added later. */
  panes: { mainStretchFactor: number; addedStretchFactor: number };
}

/** The stretch factor a pane gets when the config doesn't set one. */
export function defaultStretchFactor(defaults: RuntimeDefaults, paneIndex: number): number {
  return paneIndex === 0 ? defaults.panes.mainStretchFactor : defaults.panes.addedStretchFactor;
}

const OVERLAY_PROBE_ID = 'customchart-overlay-probe';

/**
 * Creates a hidden chart, reads every default it exposes, then destroys it.
 * Browser only. Takes a few milliseconds.
 */
export function readRuntimeDefaults(): RuntimeDefaults {
  const container = document.createElement('div');
  container.style.cssText =
    'position:absolute;left:-10000px;top:0;width:400px;height:300px;visibility:hidden';
  document.body.append(container);
  const chart = createChart(container);
  try {
    const probe = chart.addSeries(LineSeries, { priceScaleId: OVERLAY_PROBE_ID });
    const { price: _price, ...priceLine } = probe.createPriceLine({ price: 0 }).options();
    const [mainPane] = chart.panes();
    const addedPane = chart.addPane();
    const defaults: RuntimeDefaults = {
      libVersion: LIB_VERSION,
      chart: deepClone(chart.options()),
      series: readSeriesDefaults(chart),
      priceScales: {
        right: deepClone(chart.priceScale('right').options()),
        left: deepClone(chart.priceScale('left').options()),
        overlay: deepClone(chart.priceScale(OVERLAY_PROBE_ID).options()),
      },
      priceLine,
      panes: {
        mainStretchFactor: mainPane?.getStretchFactor() ?? 1,
        addedStretchFactor: addedPane.getStretchFactor(),
      },
    };
    chart.removeSeries(probe);
    return defaults;
  } finally {
    chart.remove();
    container.remove();
  }
}

function readSeriesDefaults(chart: IChartApi): SeriesDefaults {
  const read = <T extends SeriesType>(type: T): SeriesOptionsMap[T] => {
    const series = chart.addSeries(SERIES_DEFINITIONS[type]);
    // options() is typed Readonly; the clone is a fresh, mutable copy.
    const options = deepClone(series.options()) as SeriesOptionsMap[T];
    chart.removeSeries(series);
    return options;
  };
  const entries = SERIES_TYPES.map((type) => [type, read(type)] as const);
  return Object.fromEntries(entries) as SeriesDefaults;
}
