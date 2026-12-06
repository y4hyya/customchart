import type { SeriesMarkerPosition, SeriesMarkerShape } from 'lightweight-charts';
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Circle,
  Dices,
  Plus,
  Square,
  Trash2,
} from 'lucide-react';
import { useId, useMemo, useState, type ReactNode } from 'react';

import { isPricePosition, MARKER_POSITIONS, MARKER_SHAPES } from '../../config/annotations.ts';
import type {
  MarkerConfig,
  PriceLineConfig,
  SeriesConfig,
  StudioConfig,
} from '../../config/types.ts';
import { pinnedEndTime, sourceKey } from '../../data/binance.ts';
import { rootSource, rootSourceId, seriesDataKind } from '../../data/seriesData.ts';
import type { Candle } from '../../data/types.ts';
import { MARKERS_OPTIONS, PRICE_LINE_OPTIONS } from '../../registry/index.ts';
import { useData, useServices, useStudio } from '../../state/context.tsx';
import type { OptionScope } from '../../state/scopes.ts';
import type { MarkerFields } from '../../state/studioStore.ts';
import { ColorControl } from '../../ui/controls/ColorControl.tsx';
import { NumberControl } from '../../ui/controls/NumberControl.tsx';
import { configSwatches, OptionControl } from '../../ui/controls/OptionControl.tsx';
import { SelectControl } from '../../ui/controls/SelectControl.tsx';
import { TextControl } from '../../ui/controls/TextControl.tsx';
import { seriesNames } from './optionFilter.ts';
import { FieldRow, GroupHeading, IconButton, Note } from './rows.tsx';
import { randomMarkers } from './randomMarkers.ts';
import { fromUtcInputValue, toUtcInputValue, utcDateLabel, utcShortLabel } from './time.ts';

const POSITION_LABELS: Record<SeriesMarkerPosition, string> = {
  aboveBar: 'Above bar',
  belowBar: 'Below bar',
  inBar: 'In bar',
  atPriceTop: 'At price, above',
  atPriceMiddle: 'At price',
  atPriceBottom: 'At price, below',
};

const SHAPE_LABELS: Record<SeriesMarkerShape, string> = {
  arrowUp: 'Arrow up',
  arrowDown: 'Arrow down',
  circle: 'Circle',
  square: 'Square',
};

const NEW_MARKER_COLOR = '#2962FF';
const RANDOM_MARKERS = 5;

/** The candles a series is drawn from, once they're loaded. */
function useCandles(config: StudioConfig, series: SeriesConfig): readonly Candle[] | undefined {
  const source = rootSource(config.dataSources, series.dataSourceId);
  return useData((state) => {
    const entry = source ? state.entries[sourceKey(source)] : undefined;
    return entry?.status === 'ready' ? entry.result.candles : undefined;
  });
}

/** What the series plots for a candle: the volume for volume bars, else the close. */
function valueOf(config: StudioConfig, series: SeriesConfig, candle: Candle): number {
  return seriesDataKind(series, config.dataSources).kind === 'volume'
    ? candle.volume
    : candle.close;
}

/** The candle at or nearest to a time. */
function nearestCandle(candles: readonly Candle[], time: number): Candle | undefined {
  let best: Candle | undefined;
  for (const candle of candles) {
    if (!best || Math.abs(candle.time - time) < Math.abs(best.time - time)) best = candle;
  }
  return best;
}

/** The Markers & price lines section: for each series, its markers and its price lines. */
export function AnnotationsSection() {
  const config = useStudio((state) => state.config);
  const names = useMemo(() => seriesNames(config), [config]);
  if (config.series.length === 0) {
    return <Note>Add a series to place markers and price lines on it.</Note>;
  }
  return config.series.map((series) => (
    <SeriesAnnotations
      key={series.id}
      config={config}
      series={series}
      name={names.get(series.id) ?? series.type}
    />
  ));
}

function SeriesAnnotations(props: { config: StudioConfig; series: SeriesConfig; name: string }) {
  const { config, series, name } = props;
  const { studio } = useServices();
  const candles = useCandles(config, series);
  /** The marker or price line whose editor is open: `marker:<id>` or `line:<id>`. */
  const [open, setOpen] = useState<string | null>(null);
  const markersScope = useMemo<OptionScope>(
    () => ({ kind: 'markers', seriesId: series.id }),
    [series.id],
  );
  const actions = studio.getState();
  const last = candles?.at(-1);
  const first = candles?.[0];
  const sourceId = rootSourceId(config.dataSources, series.dataSourceId);
  const source = rootSource(config.dataSources, series.dataSourceId);
  const toggle = (key: string) => {
    setOpen((current) => (current === key ? null : key));
  };

  const addMarker = () => {
    if (!last) return;
    const [id] = actions.addMarkers(series.id, [
      { time: last.time, position: 'aboveBar', shape: 'arrowDown', color: NEW_MARKER_COLOR },
    ]);
    if (id) setOpen(`marker:${id}`);
  };
  const addRandomMarkers = () => {
    if (!candles) return;
    const taken = new Set(series.markers.map((marker) => marker.time));
    actions.addMarkers(series.id, randomMarkers(candles, RANDOM_MARKERS, taken));
  };
  const addPriceLine = () => {
    if (!last) return;
    const id = actions.addPriceLine(series.id, { price: valueOf(config, series, last) });
    if (id) setOpen(`line:${id}`);
  };

  return (
    <section aria-label={`${name}: markers and price lines`} data-series-id={series.id}>
      <GroupHeading>{name}</GroupHeading>
      <ListHeader title="Markers" count={series.markers.length}>
        <IconButton label={`Add a marker to ${name}`} disabled={!last} onClick={addMarker}>
          <Plus className="size-3.5" aria-hidden />
        </IconButton>
        <IconButton
          label={`Add random markers to ${name}`}
          disabled={!candles}
          onClick={addRandomMarkers}
        >
          <Dices className="size-3.5" aria-hidden />
        </IconButton>
        <IconButton
          label={`Remove every marker of ${name}`}
          disabled={series.markers.length === 0}
          onClick={() => {
            actions.clearMarkers(series.id);
          }}
        >
          <Trash2 className="size-3.5" aria-hidden />
        </IconButton>
      </ListHeader>
      {series.markers.map((marker) => {
        const key = `marker:${marker.id}`;
        const outside =
          first !== undefined &&
          last !== undefined &&
          (marker.time < first.time || marker.time > last.time);
        return (
          <MarkerItem
            key={marker.id}
            series={series}
            marker={marker}
            outside={outside}
            open={open === key}
            onToggle={() => {
              toggle(key);
            }}
            priceAt={(time) => {
              const candle = candles && nearestCandle(candles, time);
              return candle ? valueOf(config, series, candle) : 0;
            }}
          />
        );
      })}
      {series.markers.length > 0 && (
        <>
          {MARKERS_OPTIONS.map((meta) => (
            <OptionControl key={meta.path} meta={meta} scope={markersScope} />
          ))}
          {source && sourceId && source.endTime === undefined && (
            <Note
              action={
                last && {
                  label: 'Pin the window',
                  onClick: () => {
                    actions.setDataWindow(sourceId, {
                      endTime: pinnedEndTime(last.time, source.interval),
                    });
                  },
                }
              }
            >
              Markers sit at fixed times, and new candles move them along. Pin the data window to
              keep these candles.
            </Note>
          )}
        </>
      )}
      <ListHeader title="Price lines" count={series.priceLines.length}>
        <IconButton label={`Add a price line to ${name}`} disabled={!last} onClick={addPriceLine}>
          <Plus className="size-3.5" aria-hidden />
        </IconButton>
      </ListHeader>
      {series.priceLines.map((line) => {
        const key = `line:${line.id}`;
        return (
          <PriceLineItem
            key={line.id}
            series={series}
            line={line}
            open={open === key}
            onToggle={() => {
              toggle(key);
            }}
          />
        );
      })}
    </section>
  );
}

function ListHeader(props: { title: string; count: number; children: ReactNode }) {
  return (
    <div className="flex h-8 items-center gap-0.5 pl-3">
      <span className="flex-1 text-[12.5px] font-medium">
        {props.title}
        {props.count > 0 && (
          <span className="ml-1.5 text-[11.5px] font-normal text-app-muted">{props.count}</span>
        )}
      </span>
      {props.children}
    </div>
  );
}

/** One row of a list that opens an editor below it. */
function ItemRow(props: {
  codeTag: string;
  label: string;
  open: boolean;
  onToggle: () => void;
  onRemove: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex h-8 items-center gap-1 pl-3" data-code-tag={props.codeTag}>
      <button
        type="button"
        aria-expanded={props.open}
        aria-label={`Edit ${props.label}`}
        onClick={props.onToggle}
        className="flex h-full min-w-0 flex-1 items-center gap-1.5 rounded text-left text-[12px] hover:bg-app-subtle"
      >
        <ChevronRight
          aria-hidden
          className={`size-3.5 shrink-0 text-app-muted transition-transform ${props.open ? 'rotate-90' : ''}`}
        />
        {props.children}
      </button>
      <IconButton label={`Remove ${props.label}`} onClick={props.onRemove}>
        <Trash2 className="size-3.5" aria-hidden />
      </IconButton>
    </div>
  );
}

function MarkerGlyph({ shape, color }: { shape: SeriesMarkerShape; color: string }) {
  const style = { color };
  const className = 'size-3 shrink-0';
  switch (shape) {
    case 'arrowUp':
      return <ArrowUp className={className} style={style} strokeWidth={3} aria-hidden />;
    case 'arrowDown':
      return <ArrowDown className={className} style={style} strokeWidth={3} aria-hidden />;
    case 'circle':
      return <Circle className={className} style={style} fill="currentColor" aria-hidden />;
    case 'square':
      return <Square className={className} style={style} fill="currentColor" aria-hidden />;
  }
}

function MarkerItem(props: {
  series: SeriesConfig;
  marker: MarkerConfig;
  outside: boolean;
  open: boolean;
  onToggle: () => void;
  /** What the series plots near a time, for markers moved to a price position. */
  priceAt: (time: number) => number;
}) {
  const { series, marker, outside, open, onToggle, priceAt } = props;
  const { studio } = useServices();
  const actions = studio.getState();
  const update = (patch: Partial<MarkerFields>) => {
    actions.updateMarker(series.id, marker.id, patch);
  };
  const label = `marker at ${utcDateLabel(marker.time)}`;
  const timeId = useId();
  const positionId = useId();
  const shapeId = useId();
  const colorId = useId();
  const textId = useId();
  const sizeId = useId();
  const priceId = useId();
  const tag = `series.${series.id}.markers.${marker.id}`;

  return (
    <>
      <ItemRow
        codeTag={tag}
        label={label}
        open={open}
        onToggle={onToggle}
        onRemove={() => {
          actions.removeMarker(series.id, marker.id);
        }}
      >
        <MarkerGlyph shape={marker.shape} color={marker.color} />
        <span className="shrink-0 font-mono text-[11.5px]">{utcShortLabel(marker.time)}</span>
        <span className="min-w-0 truncate text-app-muted">{marker.text}</span>
        {outside && (
          <span
            className="ml-auto shrink-0 pr-1 text-[11px] text-amber-700 dark:text-amber-400"
            title="Outside the loaded candles: the library draws it at the nearest candle."
          >
            off chart
          </span>
        )}
      </ItemRow>
      {open && (
        <div className="pl-3" role="group" aria-label={`Edit ${label}`}>
          <FieldRow id={timeId} label="Time (UTC)" codeTag={tag} wide>
            <input
              id={timeId}
              type="datetime-local"
              step={60}
              value={toUtcInputValue(marker.time)}
              onChange={(event) => {
                const time = fromUtcInputValue(event.target.value);
                if (time !== undefined) update({ time });
              }}
              className="h-7 w-full min-w-0 rounded border border-app-border bg-app-panel px-1 text-[11.5px] text-app-text outline-none focus:border-app-accent"
            />
          </FieldRow>
          <FieldRow id={positionId} label="Position" codeTag={tag}>
            <SelectControl
              id={positionId}
              value={marker.position}
              options={MARKER_POSITIONS.map((position) => ({
                label: POSITION_LABELS[position],
                value: position,
              }))}
              onChange={(value) => {
                const position = value as SeriesMarkerPosition;
                // A price position needs a price: what the series plots at the marker's time.
                update(
                  isPricePosition(position)
                    ? { position, price: marker.price ?? priceAt(marker.time) }
                    : { position },
                );
              }}
            />
          </FieldRow>
          {isPricePosition(marker.position) && (
            <FieldRow id={priceId} label="Price" codeTag={tag}>
              <NumberControl
                id={priceId}
                label="Price"
                value={marker.price}
                min={0}
                max={10_000_000}
                step={0.01}
                onChange={(price) => {
                  if (price !== undefined) update({ price });
                }}
              />
            </FieldRow>
          )}
          <FieldRow id={shapeId} label="Shape" codeTag={tag}>
            <SelectControl
              id={shapeId}
              value={marker.shape}
              options={MARKER_SHAPES.map((shape) => ({ label: SHAPE_LABELS[shape], value: shape }))}
              onChange={(value) => {
                update({ shape: value as SeriesMarkerShape });
              }}
            />
          </FieldRow>
          <FieldRow id={colorId} label="Color" codeTag={tag}>
            <ColorControl
              id={colorId}
              label="Marker color"
              value={marker.color}
              swatches={() => configSwatches(studio.getState().config)}
              onChange={(color) => {
                if (color !== undefined) update({ color });
              }}
            />
          </FieldRow>
          <FieldRow id={textId} label="Text" codeTag={tag}>
            <TextControl
              id={textId}
              value={marker.text ?? ''}
              onChange={(text) => {
                update({ text: text ?? '' });
              }}
            />
          </FieldRow>
          <FieldRow id={sizeId} label="Size" modified={marker.size !== undefined} codeTag={tag}>
            <NumberControl
              id={sizeId}
              label="Size"
              value={marker.size ?? 1}
              min={0.5}
              max={5}
              step={0.5}
              onChange={(size) => {
                update({ size: size ?? 1 });
              }}
            />
          </FieldRow>
        </div>
      )}
    </>
  );
}

function PriceLineItem(props: {
  series: SeriesConfig;
  line: PriceLineConfig;
  open: boolean;
  onToggle: () => void;
}) {
  const { series, line, open, onToggle } = props;
  const { studio } = useServices();
  const actions = studio.getState();
  const priceId = useId();
  const scope = useMemo<OptionScope>(
    () => ({ kind: 'priceLine', seriesId: series.id, lineId: line.id }),
    [series.id, line.id],
  );
  const tag = `series.${series.id}.priceLines.${line.id}`;
  const price = line.price.toLocaleString('en-US', { maximumFractionDigits: 8 });
  const label = `price line at ${price}`;

  return (
    <>
      <ItemRow
        codeTag={tag}
        label={label}
        open={open}
        onToggle={onToggle}
        onRemove={() => {
          actions.removePriceLine(series.id, line.id);
        }}
      >
        <span
          aria-hidden
          className="h-0.5 w-3 shrink-0 rounded-full bg-app-muted"
          style={line.color ? { background: line.color } : undefined}
        />
        <span className="shrink-0 font-mono text-[11.5px]">{price}</span>
        <span className="min-w-0 truncate text-app-muted">{line.title}</span>
      </ItemRow>
      {open && (
        <div className="pl-3" role="group" aria-label={`Edit ${label}`}>
          <FieldRow id={priceId} label="Price" codeTag={`${tag}.price`}>
            <NumberControl
              id={priceId}
              label="Price"
              value={line.price}
              min={0}
              max={10_000_000}
              step={0.01}
              onChange={(value) => {
                if (value !== undefined) {
                  actions.setPriceLineOption(series.id, line.id, 'price', value);
                }
              }}
            />
          </FieldRow>
          {PRICE_LINE_OPTIONS.map((meta) => (
            <OptionControl key={meta.path} meta={meta} scope={scope} />
          ))}
        </div>
      )}
    </>
  );
}
