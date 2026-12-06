import fc from 'fast-check';
import { LineStyle } from 'lightweight-charts';

import {
  MARKER_POSITIONS,
  MARKER_SHAPES,
  MARKERS_Z_ORDERS,
  type WatermarkConfig,
} from '../../src/config/annotations.ts';
import { DATE_STYLES, LOCAL_TIME_ZONE, TIME_STYLES } from '../../src/config/formatters.ts';
import { BINANCE_INTERVALS, SERIES_TYPES, type SeriesType } from '../../src/config/types.ts';
import type { SnapshotFile } from '../../src/data/snapshot.ts';
import snapshotJson from '../../src/data/snapshot/btcusdt-1h.json' with { type: 'json' };
import { enumMembers } from '../../src/registry/enums.ts';
import {
  CHART_OPTIONS,
  OVERLAY_SCALE_OPTIONS,
  SERIES_OPTIONS,
  type OptionMeta,
} from '../../src/registry/index.ts';
import {
  NEW_PANE,
  type DataWindowPatch,
  type MarkerFields,
  type PriceLineFields,
  type StudioStore,
} from '../../src/state/studioStore.ts';

/**
 * Random edits a user could make through the UI, applied through the store actions. Shared by
 * the "incremental edits = fresh mount" property test and the fuzzed export round trip.
 */
const COLORS = [
  '#123456',
  '#abc',
  'rgba(10, 20, 30, 0.5)',
  'red',
  'hsl(200, 50%, 40%)',
  '#ff000080',
];

/** Values a user could set through the option's control, by path (one option can have several). */
export function valuesFor(meta: OptionMeta): fc.Arbitrary<{ path: string; value: unknown }> {
  const at = (arbitrary: fc.Arbitrary<unknown>, path = meta.path) =>
    arbitrary.map((value) => ({ path, value }));
  const spec = meta.control;
  switch (spec.kind) {
    case 'color':
      return at(fc.constantFrom(...COLORS));
    case 'toggle':
      return at(fc.boolean());
    case 'enum':
      return at(fc.constantFrom(...enumMembers(spec.enum).map((member) => member.value)));
    case 'select':
      return at(fc.constantFrom(...spec.options));
    case 'number': {
      const steps = Math.min(Math.round((spec.max - spec.min) / spec.step), 100_000);
      return at(
        fc
          .integer({ min: 0, max: steps })
          .map((index) => Number((spec.min + index * spec.step).toFixed(4))),
      );
    }
    case 'text':
      return at(fc.constantFrom(...(spec.suggestions ?? ['text', 'BTC'])));
    case 'background':
      return at(
        fc.oneof(
          fc.constantFrom(...COLORS).map((color) => ({ type: 'solid', color })),
          fc
            .tuple(fc.constantFrom(...COLORS), fc.constantFrom(...COLORS))
            .map(([topColor, bottomColor]) => ({ type: 'gradient', topColor, bottomColor })),
        ),
      );
    case 'priceFormat':
      return fc.oneof(
        at(fc.constantFrom('price', 'volume', 'percent'), 'priceFormat.type'),
        at(fc.integer({ min: 0, max: 6 }), 'priceFormat.precision'),
        at(fc.constantFrom(1, 0.5, 0.1, 0.01, 0.001), 'priceFormat.minMove'),
      );
    case 'priceFormatter':
      return at(
        fc.oneof(
          fc.record({
            preset: fc.constant('currency'),
            currency: fc.constantFrom('USD', 'EUR', 'JPY'),
            decimals: fc.integer({ min: 0, max: 4 }),
          }),
          fc.record({
            preset: fc.constantFrom('compact', 'decimal', 'percent'),
            decimals: fc.integer({ min: 0, max: 4 }),
          }),
        ),
      );
    case 'timeFormatter':
      return at(
        fc.record({
          timeZone: fc.constantFrom(LOCAL_TIME_ZONE, 'UTC', 'America/New_York', 'Asia/Kolkata'),
          dateStyle: fc.constantFrom(...DATE_STYLES),
          timeStyle: fc.constantFrom(...TIME_STYLES),
          hour12: fc.boolean(),
        }),
      );
  }
}

/** Hourly candles: the property test's (from 1_700_000_000) and the bundled snapshot's. */
const SNAPSHOT_END = (snapshotJson as SnapshotFile).candles.at(-1)?.[0] ?? 1_796_558_400;
const HOUR = 3600;

/** On a candle, between candles, and outside both windows (markers there snap to the edge). */
const markerTime = fc.oneof(
  fc.integer({ min: -3, max: 63 }).map((k) => 1_700_000_000 + k * HOUR),
  fc.integer({ min: -3, max: 400 }).map((k) => SNAPSHOT_END - k * HOUR),
  fc.integer({ min: 0, max: 60 }).map((k) => 1_700_000_000 + k * HOUR + HOUR / 2),
);

const markerFieldValues = {
  time: markerTime,
  position: fc.constantFrom(...MARKER_POSITIONS),
  shape: fc.constantFrom(...MARKER_SHAPES),
  color: fc.constantFrom(...COLORS),
  text: fc.constantFrom('Buy', 'Sell', ''),
  size: fc.constantFrom(0.5, 1, 2, 3),
  price: fc.constantFrom(95, 120.5, 150, 60_000, 90_000),
};

/** A price position without a price can come up too: the store drops that marker. */
const markerFields: fc.Arbitrary<MarkerFields> = fc.record(markerFieldValues, {
  requiredKeys: ['time', 'position', 'shape', 'color'],
});
const markerPatch: fc.Arbitrary<Partial<MarkerFields>> = fc.record(markerFieldValues, {
  requiredKeys: [],
});

const priceLineValues = {
  price: fc.constantFrom(95, 120.5, 150, 60_000, 90_000),
  color: fc.constantFrom(...COLORS),
  lineWidth: fc.constantFrom(1, 2, 3, 4),
  lineStyle: fc.constantFrom(
    LineStyle.Solid,
    LineStyle.Dotted,
    LineStyle.Dashed,
    LineStyle.LargeDashed,
    LineStyle.SparseDotted,
  ),
  lineVisible: fc.boolean(),
  axisLabelVisible: fc.boolean(),
  title: fc.constantFrom('', 'Target', 'Stop'),
  axisLabelColor: fc.constantFrom('', ...COLORS),
  axisLabelTextColor: fc.constantFrom('', ...COLORS),
};
type PriceLineKey = keyof typeof priceLineValues;

const priceLineFields: fc.Arbitrary<PriceLineFields> = fc.record(priceLineValues, {
  requiredKeys: ['price'],
});

/** One option of a price line, or `undefined` to reset it. */
const priceLineOption = fc
  .constantFrom(...(Object.keys(priceLineValues) as PriceLineKey[]))
  .chain((key) =>
    fc
      .option(priceLineValues[key] as fc.Arbitrary<unknown>, { nil: undefined })
      .map((value) => ({ key, value })),
  );

const watermarkLine = fc.record(
  {
    text: fc.constantFrom('BTCUSDT', '1H', 'customchart', ''),
    color: fc.constantFrom(...COLORS),
    fontSize: fc.constantFrom(12, 24, 48, 64),
    lineHeight: fc.constantFrom(20, 60),
    fontFamily: fc.constantFrom('monospace', 'Georgia, serif'),
    fontStyle: fc.constantFrom('', 'bold', 'italic bold'),
  },
  { requiredKeys: ['text'] },
);

/** `undefined` removes the watermark; one without lines is dropped. */
const watermark: fc.Arbitrary<WatermarkConfig | undefined> = fc.option(
  fc.record(
    {
      visible: fc.boolean(),
      horzAlign: fc.constantFrom('left' as const, 'center' as const, 'right' as const),
      vertAlign: fc.constantFrom('top' as const, 'center' as const, 'bottom' as const),
      lines: fc.array(watermarkLine, { maxLength: 3 }),
    },
    { requiredKeys: ['lines'] },
  ),
  { nil: undefined },
);

/** Windows inside the bundled snapshot, so the mocked Binance always has candles for them. */
const dataWindow: fc.Arbitrary<DataWindowPatch> = fc.record(
  {
    interval: fc.constantFrom(...BINANCE_INTERVALS),
    limit: fc.constantFrom(50, 120, 300, 1000),
    endTime: fc.option(
      fc.integer({ min: 0, max: 400 }).map((k) => (SNAPSHOT_END - k * HOUR) * 1000),
      { nil: undefined },
    ),
  },
  { requiredKeys: [] },
);

/** `undefined` resets the option. */
function optionEdit(metas: readonly OptionMeta[]) {
  return fc.oneof(
    { weight: 4, arbitrary: fc.oneof(...metas.map(valuesFor)) },
    {
      weight: 1,
      arbitrary: fc.constantFrom(...metas.map((meta) => ({ path: meta.path, value: undefined }))),
    },
  );
}

const pick = fc.nat({ max: 20 });
const seriesType = fc.constantFrom<SeriesType>(...SERIES_TYPES);

export type Edit =
  | { kind: 'chart'; path: string; value: unknown }
  | { kind: 'series'; pick: number; path: string; value: unknown }
  | { kind: 'scale'; pick: number; path: string; value: unknown }
  | { kind: 'addSeries'; type: SeriesType }
  | { kind: 'addVolume'; overlay: boolean }
  | { kind: 'remove'; pick: number }
  | { kind: 'duplicate'; pick: number }
  | { kind: 'move'; pick: number; up: boolean }
  | { kind: 'type'; pick: number; type: SeriesType }
  | { kind: 'pane'; pick: number; target: number }
  | { kind: 'priceScale'; pick: number; scale: string | undefined }
  | { kind: 'stretch'; pick: number; value: number | undefined }
  | { kind: 'removePane'; pick: number }
  | { kind: 'volumeColor'; pick: number; up: boolean; value: string | undefined }
  | { kind: 'addMarkers'; pick: number; markers: MarkerFields[] }
  | { kind: 'updateMarker'; pick: number; marker: number; patch: Partial<MarkerFields> }
  | { kind: 'removeMarker'; pick: number; marker: number }
  | { kind: 'clearMarkers'; pick: number }
  | { kind: 'markersOption'; pick: number; key: 'autoScale' | 'zOrder'; value: unknown }
  | { kind: 'addPriceLine'; pick: number; line: PriceLineFields }
  | { kind: 'priceLineOption'; pick: number; line: number; key: string; value: unknown }
  | { kind: 'removePriceLine'; pick: number; line: number }
  | { kind: 'watermark'; pick: number; watermark: WatermarkConfig | undefined }
  | { kind: 'dataWindow'; patch: DataWindowPatch };

export const edit: fc.Arbitrary<Edit> = fc.oneof(
  {
    weight: 6,
    arbitrary: optionEdit(CHART_OPTIONS).map((e): Edit => ({ kind: 'chart', ...e })),
  },
  {
    weight: 6,
    arbitrary: fc
      .tuple(pick, optionEdit(SERIES_OPTIONS))
      .map(([index, e]): Edit => ({ kind: 'series', pick: index, ...e })),
  },
  {
    weight: 2,
    arbitrary: fc
      .tuple(pick, optionEdit(OVERLAY_SCALE_OPTIONS))
      .map(([index, e]): Edit => ({ kind: 'scale', pick: index, ...e })),
  },
  { weight: 2, arbitrary: seriesType.map((type): Edit => ({ kind: 'addSeries', type })) },
  { weight: 1, arbitrary: fc.boolean().map((overlay): Edit => ({ kind: 'addVolume', overlay })) },
  { weight: 1, arbitrary: pick.map((index): Edit => ({ kind: 'remove', pick: index })) },
  { weight: 1, arbitrary: pick.map((index): Edit => ({ kind: 'duplicate', pick: index })) },
  {
    weight: 1,
    arbitrary: fc
      .tuple(pick, fc.boolean())
      .map(([index, up]): Edit => ({ kind: 'move', pick: index, up })),
  },
  {
    weight: 2,
    arbitrary: fc
      .tuple(pick, seriesType)
      .map(([index, type]): Edit => ({ kind: 'type', pick: index, type })),
  },
  {
    weight: 2,
    arbitrary: fc
      .tuple(pick, fc.nat({ max: 3 }))
      .map(([index, target]): Edit => ({ kind: 'pane', pick: index, target })),
  },
  {
    weight: 2,
    arbitrary: fc
      .tuple(pick, fc.constantFrom('right', 'left', 'overlay', 'other', undefined))
      .map(([index, scale]): Edit => ({ kind: 'priceScale', pick: index, scale })),
  },
  {
    weight: 1,
    arbitrary: fc
      .tuple(pick, fc.option(fc.constantFrom(0.5, 1, 2, 3.5), { nil: undefined }))
      .map(([index, value]): Edit => ({ kind: 'stretch', pick: index, value })),
  },
  { weight: 1, arbitrary: pick.map((index): Edit => ({ kind: 'removePane', pick: index })) },
  {
    weight: 1,
    arbitrary: fc
      .tuple(pick, fc.boolean(), fc.option(fc.constantFrom(...COLORS), { nil: undefined }))
      .map(([index, up, value]): Edit => ({ kind: 'volumeColor', pick: index, up, value })),
  },
  {
    weight: 2,
    arbitrary: fc
      .tuple(pick, fc.array(markerFields, { minLength: 1, maxLength: 4 }))
      .map(([index, markers]): Edit => ({ kind: 'addMarkers', pick: index, markers })),
  },
  {
    weight: 1,
    arbitrary: fc.tuple(pick, pick, markerPatch).map(([index, marker, patch]): Edit => ({
      kind: 'updateMarker',
      pick: index,
      marker,
      patch,
    })),
  },
  {
    weight: 1,
    arbitrary: fc
      .tuple(pick, pick)
      .map(([index, marker]): Edit => ({ kind: 'removeMarker', pick: index, marker })),
  },
  { weight: 1, arbitrary: pick.map((index): Edit => ({ kind: 'clearMarkers', pick: index })) },
  {
    weight: 1,
    arbitrary: fc
      .tuple(
        pick,
        fc.oneof(
          fc
            .option(fc.boolean(), { nil: undefined })
            .map((value) => ({ key: 'autoScale' as const, value })),
          fc
            .option(fc.constantFrom(...MARKERS_Z_ORDERS), { nil: undefined })
            .map((value) => ({ key: 'zOrder' as const, value })),
        ),
      )
      .map(([index, option]): Edit => ({ kind: 'markersOption', pick: index, ...option })),
  },
  {
    weight: 2,
    arbitrary: fc
      .tuple(pick, priceLineFields)
      .map(([index, line]): Edit => ({ kind: 'addPriceLine', pick: index, line })),
  },
  {
    weight: 1,
    arbitrary: fc.tuple(pick, pick, priceLineOption).map(([index, line, option]): Edit => ({
      kind: 'priceLineOption',
      pick: index,
      line,
      ...option,
    })),
  },
  {
    weight: 1,
    arbitrary: fc
      .tuple(pick, pick)
      .map(([index, line]): Edit => ({ kind: 'removePriceLine', pick: index, line })),
  },
  {
    weight: 2,
    arbitrary: fc
      .tuple(pick, watermark)
      .map(([index, value]): Edit => ({ kind: 'watermark', pick: index, watermark: value })),
  },
  { weight: 1, arbitrary: dataWindow.map((patch): Edit => ({ kind: 'dataWindow', patch })) },
);

/** Builds up some structure first, so more runs edit several series and panes. */
export const setup: fc.Arbitrary<Edit[]> = fc.array(
  fc.oneof(
    seriesType.map((type): Edit => ({ kind: 'addSeries', type })),
    fc.boolean().map((overlay): Edit => ({ kind: 'addVolume', overlay })),
    fc
      .tuple(pick, fc.nat({ max: 3 }))
      .map(([index, target]): Edit => ({ kind: 'pane', pick: index, target })),
    fc
      .tuple(pick, fc.constantFrom('left', 'overlay', 'other'))
      .map(([index, scale]): Edit => ({ kind: 'priceScale', pick: index, scale })),
  ),
  { maxLength: 4 },
);

function nth<T>(items: readonly T[], index: number): T | undefined {
  return items.length === 0 ? undefined : items[index % items.length];
}

/** Applies one edit through the store actions, the way the UI does. */
export function applyEdit(store: StudioStore, step: Edit): void {
  const state = store.getState();
  const { config } = state;
  const series = 'pick' in step ? nth(config.series, step.pick) : undefined;
  const set = (scope: Parameters<typeof state.setOption>[0], path: string, value: unknown) => {
    if (value === undefined) state.resetOption(scope, path);
    else state.setOption(scope, path, value);
  };
  switch (step.kind) {
    case 'chart':
      set({ kind: 'chart' }, step.path, step.value);
      return;
    case 'series': {
      // Edits only apply to series types that have the option.
      const metaPath = step.path.startsWith('priceFormat.') ? 'priceFormat' : step.path;
      const applies = SERIES_OPTIONS.some(
        (meta) => meta.path === metaPath && series && meta.types.includes(series.type),
      );
      if (series && applies) set({ kind: 'series', seriesId: series.id }, step.path, step.value);
      return;
    }
    case 'scale': {
      const scaleId = series?.options.priceScaleId;
      if (series && scaleId && scaleId !== 'left' && scaleId !== 'right') {
        set({ kind: 'priceScale', paneId: series.paneId, scaleId }, step.path, step.value);
      }
      return;
    }
    case 'addSeries':
      state.addSeries(step.type);
      return;
    case 'addVolume':
      state.addVolume(step.overlay ? 'overlay' : 'pane');
      return;
    case 'remove':
      if (series) state.removeSeries(series.id);
      return;
    case 'duplicate':
      if (series) state.duplicateSeries(series.id);
      return;
    case 'move':
      if (series) state.moveSeries(series.id, step.up ? -1 : 1);
      return;
    case 'type':
      if (series) state.setSeriesType(series.id, step.type);
      return;
    case 'pane': {
      const target = config.panes[step.target]?.id ?? NEW_PANE;
      if (series) state.setSeriesPane(series.id, target);
      return;
    }
    case 'priceScale':
      if (series) set({ kind: 'series', seriesId: series.id }, 'priceScaleId', step.scale);
      return;
    case 'stretch': {
      const pane = nth(config.panes, step.pick);
      if (pane) state.setPaneStretch(pane.id, step.value);
      return;
    }
    case 'removePane': {
      const pane = nth(config.panes, step.pick);
      if (pane) state.removePane(pane.id);
      return;
    }
    case 'volumeColor': {
      const source = series ? config.dataSources[series.dataSourceId] : undefined;
      if (series && source?.kind === 'derived') {
        state.setVolumeColor(series.dataSourceId, step.up ? 'upColor' : 'downColor', step.value);
      }
      return;
    }
    case 'addMarkers':
      if (series) state.addMarkers(series.id, step.markers);
      return;
    case 'updateMarker': {
      const marker = series ? nth(series.markers, step.marker) : undefined;
      if (series && marker) state.updateMarker(series.id, marker.id, step.patch);
      return;
    }
    case 'removeMarker': {
      const marker = series ? nth(series.markers, step.marker) : undefined;
      if (series && marker) state.removeMarker(series.id, marker.id);
      return;
    }
    case 'clearMarkers':
      if (series) state.clearMarkers(series.id);
      return;
    case 'markersOption':
      if (series) {
        if (step.key === 'autoScale') {
          state.setMarkersOption(series.id, 'autoScale', step.value as boolean | undefined);
        } else {
          state.setMarkersOption(
            series.id,
            'zOrder',
            step.value as (typeof MARKERS_Z_ORDERS)[number] | undefined,
          );
        }
      }
      return;
    case 'addPriceLine':
      if (series) state.addPriceLine(series.id, step.line);
      return;
    case 'priceLineOption': {
      const line = series ? nth(series.priceLines, step.line) : undefined;
      if (series && line) state.setPriceLineOption(series.id, line.id, step.key, step.value);
      return;
    }
    case 'removePriceLine': {
      const line = series ? nth(series.priceLines, step.line) : undefined;
      if (series && line) state.removePriceLine(series.id, line.id);
      return;
    }
    case 'watermark': {
      const pane = nth(config.panes, step.pick);
      if (pane) state.setWatermark(pane.id, step.watermark);
      return;
    }
    case 'dataWindow': {
      const sourceId = Object.keys(config.dataSources).find(
        (id) => config.dataSources[id]?.kind === 'binance',
      );
      if (sourceId) state.setDataWindow(sourceId, step.patch);
      return;
    }
  }
}
