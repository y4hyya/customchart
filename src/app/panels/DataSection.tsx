import { RefreshCw } from 'lucide-react';
import { useId } from 'react';

import { DEFAULT_DATA_WINDOW } from '../../config/initialConfig.ts';
import {
  BINANCE_INTERVALS,
  type BinanceInterval,
  type BinanceSourceConfig,
} from '../../config/types.ts';
import { MAX_CANDLES } from '../../config/normalizeConfig.ts';
import { pinnedEndTime, sourceKey } from '../../data/binance.ts';
import { useData, useServices, useStudio } from '../../state/context.tsx';
import { NumberControl } from '../../ui/controls/NumberControl.tsx';
import { SelectControl } from '../../ui/controls/SelectControl.tsx';
import { ToggleControl } from '../../ui/controls/ToggleControl.tsx';
import { binanceSources } from './optionFilter.ts';
import { FieldRow, IconButton, Note } from './rows.tsx';
import { utcDateLabel } from './time.ts';

const INTERVAL_LABELS: Record<BinanceInterval, string> = {
  '1m': '1 minute',
  '5m': '5 minutes',
  '15m': '15 minutes',
  '1h': '1 hour',
  '4h': '4 hours',
  '1d': '1 day',
  '1w': '1 week',
};

const INTRADAY: ReadonlySet<BinanceInterval> = new Set(['1m', '5m', '15m', '1h', '4h']);

const MIN_CANDLES = 50;

/** The Data section: the candle window of the Binance source, and where the candles came from. */
export function DataSection() {
  const config = useStudio((state) => state.config);
  return binanceSources(config).map(([id, source]) => (
    <SourceFields key={id} sourceId={id} source={source} />
  ));
}

function SourceFields({ sourceId, source }: { sourceId: string; source: BinanceSourceConfig }) {
  const { studio, data, defaults } = useServices();
  const entry = useData((state) => state.entries[sourceKey(source)]);
  const timeVisible = useStudio(
    (state) => state.config.chart.timeScale?.timeVisible ?? defaults.chart.timeScale.timeVisible,
  );
  const intervalId = useId();
  const limitId = useId();
  const pinId = useId();
  const actions = studio.getState();
  const tag = (field: string) => `dataSources.${sourceId}.${field}`;
  const loaded = entry?.status === 'ready' ? entry.result : undefined;
  const last = loaded?.candles.at(-1);
  const pinned = source.endTime !== undefined;

  return (
    <div data-source-id={sourceId}>
      <div className="flex h-9 items-center gap-1.5 pl-3 text-[13px]">
        <span className="flex-1">Symbol</span>
        <span className="pr-[28px] font-mono text-[12px] text-app-muted">
          {source.symbol} · Binance
        </span>
      </div>
      <FieldRow
        id={intervalId}
        label="Interval"
        modified={source.interval !== DEFAULT_DATA_WINDOW.interval}
        codeTag={tag('interval')}
        onReset={() => {
          actions.setDataWindow(sourceId, { interval: DEFAULT_DATA_WINDOW.interval });
        }}
      >
        <SelectControl
          id={intervalId}
          value={source.interval}
          options={BINANCE_INTERVALS.map((interval) => ({
            label: INTERVAL_LABELS[interval],
            value: interval,
          }))}
          onChange={(interval) => {
            actions.setDataWindow(sourceId, { interval: interval as BinanceInterval });
          }}
        />
      </FieldRow>
      <FieldRow
        id={limitId}
        label="Candles"
        modified={source.limit !== DEFAULT_DATA_WINDOW.limit}
        codeTag={tag('limit')}
        onReset={() => {
          actions.setDataWindow(sourceId, { limit: DEFAULT_DATA_WINDOW.limit });
        }}
      >
        <NumberControl
          id={limitId}
          label="Candles"
          value={source.limit}
          min={MIN_CANDLES}
          max={MAX_CANDLES}
          step={50}
          slider
          onChange={(limit) => {
            actions.setDataWindow(sourceId, { limit: limit ?? DEFAULT_DATA_WINDOW.limit });
          }}
        />
      </FieldRow>
      <FieldRow
        id={pinId}
        label="Pin window"
        modified={pinned}
        codeTag={tag('endTime')}
        onReset={() => {
          actions.setDataWindow(sourceId, { endTime: undefined });
        }}
      >
        <ToggleControl
          id={pinId}
          value={pinned}
          disabled={!pinned && !last}
          onChange={(pin) => {
            actions.setDataWindow(sourceId, {
              endTime: pin && last ? pinnedEndTime(last.time, source.interval) : undefined,
            });
          }}
        />
      </FieldRow>
      <Note>
        {pinned
          ? `Ends with the candle of ${last ? utcDateLabel(last.time) : '…'}. Share links and the exported code load these same candles.`
          : 'Follows the latest candles. Pin the window to keep markers and shared links on the same candles.'}
      </Note>
      <div className="flex h-9 items-center gap-1.5 pl-3 text-[12px]" data-testid="data-loaded">
        <span className="min-w-0 flex-1 truncate text-app-muted">
          {entry?.status === 'error'
            ? 'Could not load candles'
            : loaded
              ? `${String(loaded.candles.length)} candles, loaded at ${new Date(loaded.loadedAt).toLocaleTimeString()}`
              : 'Loading…'}
        </span>
        <IconButton
          label="Refresh candles"
          disabled={entry?.status === 'loading'}
          onClick={() => {
            data.getState().load(source, { refresh: true });
          }}
        >
          <RefreshCw
            className={`size-3.5 ${entry?.status === 'loading' ? 'animate-spin' : ''}`}
            aria-hidden
          />
        </IconButton>
      </div>
      {loaded?.origin === 'snapshot' && (
        <Note tone="warning">
          Binance is unreachable from this browser, so the chart shows a saved snapshot of hourly
          candles. The exported code still loads live candles.
        </Note>
      )}
      {INTRADAY.has(source.interval) && !timeVisible && (
        <Note
          action={{
            label: 'Show times',
            onClick: () => {
              actions.setChartOption('timeScale.timeVisible', true);
            },
          }}
        >
          Intraday candles read better with times on the time axis.
        </Note>
      )}
    </div>
  );
}
