import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Copy,
  Ellipsis,
  Eye,
  EyeOff,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useId, useMemo, type ReactNode } from 'react';

import { defaultStretchFactor, type RuntimeDefaults } from '../../config/defaults.ts';
import { getPath } from '../../config/paths.ts';
import { overlayScaleIds } from '../../config/scales.ts';
import {
  SERIES_TYPES,
  type PaneConfig,
  type SeriesConfig,
  type SeriesOptionsPatch,
  type SeriesType,
  type StudioConfig,
} from '../../config/types.ts';
import { sourceKey } from '../../data/binance.ts';
import { DEFAULT_VOLUME_DOWN_COLOR, DEFAULT_VOLUME_UP_COLOR } from '../../data/volume.ts';
import type { OptionMeta } from '../../registry/index.ts';
import { useServices, useStudio, useUi, type AppServices } from '../../state/context.tsx';
import type { OptionScope } from '../../state/scopes.ts';
import { NEW_PANE, newOverlayScaleId, type VolumePlacement } from '../../state/studioStore.ts';
import { ColorControl } from '../../ui/controls/ColorControl.tsx';
import { NumberControl } from '../../ui/controls/NumberControl.tsx';
import { configSwatches, OptionControl } from '../../ui/controls/OptionControl.tsx';
import { SelectControl, type SelectOption } from '../../ui/controls/SelectControl.tsx';
import {
  isFiltering,
  isVolumeSeries,
  seriesNames,
  seriesRows,
  type OptionFilter,
  type SeriesRows,
} from './optionFilter.ts';

/** The option that best represents a series' color, for the swatch in its header. */
const MAIN_COLOR: Record<SeriesType, string> = {
  Candlestick: 'upColor',
  Bar: 'upColor',
  Line: 'color',
  Area: 'lineColor',
  Baseline: 'topLineColor',
  Histogram: 'color',
};

const NEW_OVERLAY = '__new-overlay__';

function mainColor(defaults: RuntimeDefaults, config: StudioConfig, series: SeriesConfig): string {
  const source = config.dataSources[series.dataSourceId];
  if (isVolumeSeries(config, series) && source?.kind === 'derived') {
    return source.upColor ?? DEFAULT_VOLUME_UP_COLOR;
  }
  const key = MAIN_COLOR[series.type];
  const value = getPath(series.options, key) ?? getPath(defaults.series[series.type], key);
  return typeof value === 'string' ? value : 'transparent';
}

/** Where a series without a price scale choice lands: the library's defaultVisiblePriceScaleId(). */
function autoScaleId(defaults: RuntimeDefaults, config: StudioConfig): string {
  const left = config.chart.leftPriceScale?.visible ?? defaults.chart.leftPriceScale.visible;
  const right = config.chart.rightPriceScale?.visible ?? defaults.chart.rightPriceScale.visible;
  if (left !== right) return left ? 'left' : 'right';
  return config.chart.defaultVisiblePriceScaleId ?? defaults.chart.defaultVisiblePriceScaleId;
}

/** The "Series & panes" section: panes with their series, each series with its options. */
export function SeriesSection({ filter }: { filter: OptionFilter }) {
  const { ui } = useServices();
  const config = useStudio((state) => state.config);
  const expanded = useUi((state) => state.expandedSeries);
  const setExpanded = ui.getState().setExpandedSeries;
  const names = useMemo(() => seriesNames(config), [config]);

  const card = (series: SeriesConfig, filtering: boolean) => {
    const name = names.get(series.id) ?? series.type;
    const rows = seriesRows(config, series, filter, name);
    if (filtering && rows.options.length === 0 && !rows.scale?.options.length) return null;
    return (
      <SeriesCard
        key={series.id}
        config={config}
        series={series}
        name={name}
        rows={rows}
        filtering={filtering}
        open={filtering || expanded === series.id}
        onToggle={() => {
          setExpanded(expanded === series.id ? null : series.id);
        }}
        onAdded={setExpanded}
      />
    );
  };

  if (isFiltering(filter)) return <>{config.series.map((series) => card(series, true))}</>;

  return (
    <>
      {config.panes.map((pane, index) => (
        <PaneBlock key={pane.id} pane={pane} index={index} paneCount={config.panes.length}>
          {config.series
            .filter((series) => series.paneId === pane.id)
            .map((series) => card(series, false))}
        </PaneBlock>
      ))}
      {config.series.length === 0 && (
        <p className="px-1 py-3 text-[12.5px] text-app-muted">
          No series yet. Add one to chart the BTCUSDT candles.
        </p>
      )}
      <AddMenus onAdded={setExpanded} />
    </>
  );
}

function PaneBlock(props: {
  pane: PaneConfig;
  index: number;
  paneCount: number;
  children: ReactNode;
}) {
  const { pane, index, paneCount } = props;
  const { defaults, studio } = useServices();
  const id = useId();
  const title = `Pane ${String(index + 1)}`;
  const modified = pane.stretchFactor !== undefined;
  return (
    <section aria-label={title} className="pb-1" data-pane-id={pane.id}>
      <div
        className="flex h-9 items-center gap-1.5"
        data-code-tag={`panes.${pane.id}.stretchFactor`}
      >
        <span
          aria-hidden
          className={`size-1.5 shrink-0 rounded-full ${modified ? 'bg-app-accent' : ''}`}
        />
        <h3 className="flex-1 text-[11px] font-medium tracking-wide text-app-muted uppercase">
          {title}
          {index === 0 && paneCount > 1 ? ' · main' : ''}
        </h3>
        <label htmlFor={id} className="text-[11.5px] text-app-muted" title="Pane stretch factor">
          Height
        </label>
        <div className="w-[56px] shrink-0">
          <NumberControl
            id={id}
            label={`${title} height`}
            value={pane.stretchFactor ?? defaultStretchFactor(defaults, index)}
            min={0.1}
            max={10}
            step={0.1}
            onChange={(value) => {
              studio.getState().setPaneStretch(pane.id, value);
            }}
          />
        </div>
        {paneCount > 1 ? (
          <button
            type="button"
            aria-label={`Remove ${title.toLowerCase()} and its series`}
            title="Remove the pane and its series"
            onClick={() => {
              studio.getState().removePane(pane.id);
            }}
            className="shrink-0 rounded p-1 text-app-muted hover:bg-app-subtle hover:text-app-text"
          >
            <Trash2 className="size-3.5" aria-hidden />
          </button>
        ) : (
          <span className="w-[22px] shrink-0" />
        )}
      </div>
      <div className="flex flex-col gap-1">{props.children}</div>
    </section>
  );
}

interface SeriesCardProps {
  config: StudioConfig;
  series: SeriesConfig;
  name: string;
  rows: SeriesRows;
  open: boolean;
  /** Search or "modified only" is on: show matching rows only, without the structure fields. */
  filtering: boolean;
  onToggle: () => void;
  onAdded: (id: string) => void;
}

function SeriesCard({
  config,
  series,
  name,
  rows,
  open,
  filtering,
  onToggle,
  onAdded,
}: SeriesCardProps) {
  const { defaults, studio } = useServices();
  const bodyId = useId();
  const seriesScope = useMemo<OptionScope>(
    () => ({ kind: 'series', seriesId: series.id }),
    [series.id],
  );
  const scaleId = rows.scale?.scaleId;
  const scaleScope = useMemo<OptionScope | undefined>(
    () =>
      scaleId === undefined ? undefined : { kind: 'priceScale', paneId: series.paneId, scaleId },
    [scaleId, series.paneId],
  );
  const visible = series.options.visible ?? defaults.series[series.type].visible;
  const actions = studio.getState();

  return (
    <div
      className="rounded-md border border-app-border bg-app-panel"
      data-series-id={series.id}
      role="group"
      aria-label={name}
    >
      <div
        className="flex h-9 items-center gap-1 pr-1 pl-1.5"
        data-code-tag={`series.${series.id}`}
      >
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          disabled={filtering}
          onClick={onToggle}
          className="flex h-full min-w-0 flex-1 items-center gap-1.5 text-left"
        >
          <ChevronRight
            aria-hidden
            className={`size-3.5 shrink-0 text-app-muted transition-transform ${open ? 'rotate-90' : ''}`}
          />
          <span
            aria-hidden
            className="checkerboard size-3 shrink-0 rounded-sm border border-app-border"
          >
            <span
              className="block size-full rounded-[1px]"
              style={{ background: mainColor(defaults, config, series) }}
            />
          </span>
          <span className={`truncate text-[13px] ${visible ? '' : 'text-app-muted line-through'}`}>
            {name}
          </span>
          {series.options.title && (
            <span className="shrink-0 text-[11px] text-app-muted">{series.type}</span>
          )}
        </button>
        <button
          type="button"
          aria-label={visible ? `Hide ${name}` : `Show ${name}`}
          title={visible ? 'Hide' : 'Show'}
          onClick={() => {
            actions.setOption(seriesScope, 'visible', !visible);
          }}
          className="shrink-0 rounded p-1 text-app-muted hover:bg-app-subtle hover:text-app-text"
        >
          {visible ? (
            <Eye className="size-3.5" aria-hidden />
          ) : (
            <EyeOff className="size-3.5" aria-hidden />
          )}
        </button>
        <SeriesMenu series={series} name={name} onAdded={onAdded} />
      </div>
      {open && (
        <div id={bodyId} className="border-t border-app-border px-1 pb-1">
          {!filtering && <StructureFields config={config} series={series} />}
          <OptionRows options={rows.options} scope={seriesScope} />
          {rows.scale && scaleScope && rows.scale.options.length > 0 && (
            <>
              <GroupHeading>Overlay scale “{rows.scale.scaleId}”</GroupHeading>
              {rows.scale.options.map((meta) => (
                <OptionControl key={meta.path} meta={meta} scope={scaleScope} />
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function GroupHeading({ children }: { children: ReactNode }) {
  return (
    <h4 className="pt-2 pb-0.5 pl-3 text-[11px] font-medium tracking-wide text-app-muted uppercase">
      {children}
    </h4>
  );
}

function OptionRows({ options, scope }: { options: readonly OptionMeta[]; scope: OptionScope }) {
  return options.map((meta, index) => {
    const startsGroup = meta.group !== undefined && meta.group !== options[index - 1]?.group;
    return (
      <div key={meta.path}>
        {startsGroup && <GroupHeading>{meta.group}</GroupHeading>}
        <OptionControl meta={meta} scope={scope} />
      </div>
    );
  });
}

/** A label and a control, aligned with the option rows. */
function FieldRow(props: {
  id: string;
  label: string;
  modified?: boolean;
  /** The tag of the code lines that show this field (see src/state/codeTags.ts). */
  codeTag?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex h-9 items-center gap-1.5" data-code-tag={props.codeTag}>
      <span
        aria-hidden
        className={`size-1.5 shrink-0 rounded-full ${props.modified ? 'bg-app-accent' : ''}`}
      />
      <label htmlFor={props.id} className="min-w-0 flex-1 truncate text-[13px]">
        {props.label}
      </label>
      <div className="flex w-[148px] shrink-0 justify-end">{props.children}</div>
      <span className="w-[22px] shrink-0" />
    </div>
  );
}

/** Type, pane and price scale of a series, plus the volume colors for volume bars. */
function StructureFields({ config, series }: { config: StudioConfig; series: SeriesConfig }) {
  const { defaults, studio } = useServices();
  const typeId = useId();
  const paneId = useId();
  const scaleId = useId();
  const upId = useId();
  const downId = useId();
  const actions = studio.getState();

  const paneOptions: SelectOption[] = [
    ...config.panes.map((pane, index) => ({
      label: `Pane ${String(index + 1)}`,
      value: pane.id,
    })),
    { label: 'New pane', value: NEW_PANE },
  ];

  const chosenScale = series.options.priceScaleId;
  const overlays = overlayScaleIds(config.series, series.paneId);
  const scaleOptions: SelectOption[] = [
    { label: `Auto (${autoScaleId(defaults, config)})`, value: '' },
    { label: 'Right', value: 'right' },
    { label: 'Left', value: 'left' },
    ...overlays.map((id) => ({ label: `Overlay “${id}”`, value: id })),
    { label: 'New overlay', value: NEW_OVERLAY },
  ];

  const source = config.dataSources[series.dataSourceId];
  const volume = isVolumeSeries(config, series) && source?.kind === 'derived' ? source : undefined;

  return (
    <>
      <FieldRow id={typeId} label="Type">
        <SelectControl
          id={typeId}
          value={series.type}
          options={SERIES_TYPES.map((type) => ({ label: type, value: type }))}
          onChange={(type) => {
            actions.setSeriesType(series.id, type as SeriesType);
          }}
        />
      </FieldRow>
      <FieldRow id={paneId} label="Pane" codeTag={`series.${series.id}.paneId`}>
        <SelectControl
          id={paneId}
          value={series.paneId}
          options={paneOptions}
          onChange={(pane) => {
            actions.setSeriesPane(series.id, String(pane));
          }}
        />
      </FieldRow>
      <FieldRow
        id={scaleId}
        label="Price scale"
        modified={chosenScale !== undefined}
        codeTag={`series.${series.id}.options.priceScaleId`}
      >
        <SelectControl
          id={scaleId}
          value={chosenScale ?? ''}
          options={scaleOptions}
          onChange={(value) => {
            const scope: OptionScope = { kind: 'series', seriesId: series.id };
            if (value === '') {
              actions.resetOption(scope, 'priceScaleId');
              return;
            }
            const next =
              value === NEW_OVERLAY ? newOverlayScaleId(config, series.paneId) : String(value);
            actions.setOption(scope, 'priceScaleId', next);
          }}
        />
      </FieldRow>
      {volume && (
        <>
          <FieldRow
            id={upId}
            label="Up bars"
            modified={volume.upColor !== undefined}
            codeTag={`dataSources.${series.dataSourceId}.upColor`}
          >
            <ColorControl
              id={upId}
              label="Up bars"
              value={volume.upColor ?? DEFAULT_VOLUME_UP_COLOR}
              swatches={() => configSwatches(studio.getState().config)}
              onChange={(value) => {
                actions.setVolumeColor(series.dataSourceId, 'upColor', value);
              }}
            />
          </FieldRow>
          <FieldRow
            id={downId}
            label="Down bars"
            modified={volume.downColor !== undefined}
            codeTag={`dataSources.${series.dataSourceId}.downColor`}
          >
            <ColorControl
              id={downId}
              label="Down bars"
              value={volume.downColor ?? DEFAULT_VOLUME_DOWN_COLOR}
              swatches={() => configSwatches(studio.getState().config)}
              onChange={(value) => {
                actions.setVolumeColor(series.dataSourceId, 'downColor', value);
              }}
            />
          </FieldRow>
        </>
      )}
    </>
  );
}

const MENU_CONTENT =
  'z-50 min-w-44 rounded-md border border-app-border bg-app-panel p-1 text-[13px] text-app-text shadow-lg';
const MENU_ITEM =
  'flex cursor-default items-center gap-2 rounded px-2 py-1.5 outline-none select-none data-[disabled]:opacity-40 data-[highlighted]:bg-app-subtle';

function SeriesMenu(props: { series: SeriesConfig; name: string; onAdded: (id: string) => void }) {
  const { series, name, onAdded } = props;
  const { studio } = useServices();
  const config = useStudio((state) => state.config);
  const inPane = config.series.filter((item) => item.paneId === series.paneId);
  const position = inPane.findIndex((item) => item.id === series.id);
  const actions = studio.getState();
  const resettable = Object.keys(series.options).some((key) => key !== 'priceScaleId');

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={`${name}: more actions`}
        className="shrink-0 rounded p-1 text-app-muted hover:bg-app-subtle hover:text-app-text data-[state=open]:bg-app-subtle"
      >
        <Ellipsis className="size-3.5" aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={4} className={MENU_CONTENT}>
          <DropdownMenu.Item
            className={MENU_ITEM}
            onSelect={() => {
              const id = actions.duplicateSeries(series.id);
              if (id) onAdded(id);
            }}
          >
            <Copy className="size-3.5 text-app-muted" aria-hidden /> Duplicate
          </DropdownMenu.Item>
          <DropdownMenu.Item
            className={MENU_ITEM}
            disabled={position <= 0}
            onSelect={() => {
              actions.moveSeries(series.id, -1);
            }}
          >
            <ArrowUp className="size-3.5 text-app-muted" aria-hidden /> Move up
          </DropdownMenu.Item>
          <DropdownMenu.Item
            className={MENU_ITEM}
            disabled={position === inPane.length - 1}
            onSelect={() => {
              actions.moveSeries(series.id, 1);
            }}
          >
            <ArrowDown className="size-3.5 text-app-muted" aria-hidden /> Move down
          </DropdownMenu.Item>
          <DropdownMenu.Item
            className={MENU_ITEM}
            disabled={!resettable}
            onSelect={() => {
              actions.resetOptions(
                { kind: 'series', seriesId: series.id },
                Object.keys(series.options).filter((key) => key !== 'priceScaleId'),
              );
            }}
          >
            <RotateCcw className="size-3.5 text-app-muted" aria-hidden /> Reset options
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-app-border" />
          <DropdownMenu.Item
            className={`${MENU_ITEM} text-app-danger`}
            onSelect={() => {
              actions.removeSeries(series.id);
            }}
          >
            <Trash2 className="size-3.5" aria-hidden /> Remove
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** A Baseline series starts at the average close, so both of its areas show. */
function baselineSeed(services: AppServices): SeriesOptionsPatch | undefined {
  const config = services.studio.getState().config;
  const source = Object.values(config.dataSources).find((item) => item.kind === 'binance');
  if (source?.kind !== 'binance') return undefined;
  const entry = services.data.getState().entries[sourceKey(source)];
  if (entry?.status !== 'ready' || entry.result.candles.length === 0) return undefined;
  const { candles } = entry.result;
  const mean = candles.reduce((sum, candle) => sum + candle.close, 0) / candles.length;
  return { baseValue: { type: 'price', price: Number(mean.toPrecision(4)) } };
}

const BUTTON =
  'flex h-7 items-center gap-1 rounded-md border border-app-border px-2 text-[12.5px] text-app-text hover:bg-app-subtle data-[state=open]:bg-app-subtle';

function AddMenus({ onAdded }: { onAdded: (id: string) => void }) {
  const services = useServices();
  const actions = services.studio.getState();
  const addVolume = (placement: VolumePlacement) => {
    onAdded(actions.addVolume(placement));
  };

  return (
    <div className="flex gap-2 pt-2 pb-1">
      <DropdownMenu.Root>
        <DropdownMenu.Trigger className={BUTTON}>
          <Plus className="size-3.5" aria-hidden /> Add series
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="start" sideOffset={4} className={MENU_CONTENT}>
            {SERIES_TYPES.map((type) => (
              <DropdownMenu.Item
                key={type}
                className={MENU_ITEM}
                onSelect={() => {
                  const options = type === 'Baseline' ? baselineSeed(services) : undefined;
                  onAdded(actions.addSeries(type, options));
                }}
              >
                {type}
              </DropdownMenu.Item>
            ))}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger className={BUTTON}>
          <Plus className="size-3.5" aria-hidden /> Add volume
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="start" sideOffset={4} className={MENU_CONTENT}>
            <DropdownMenu.Item
              className={MENU_ITEM}
              onSelect={() => {
                addVolume('overlay');
              }}
            >
              Under the price (overlay)
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className={MENU_ITEM}
              onSelect={() => {
                addVolume('pane');
              }}
            >
              In its own pane
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  );
}
