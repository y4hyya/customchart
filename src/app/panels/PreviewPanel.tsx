import { ColorType, type TimeChartOptions } from 'lightweight-charts';
import { useEffect, useMemo, type RefObject } from 'react';

import type { PlainObject } from '../../config/paths.ts';
import { planFor } from '../../config/plan.ts';
import type { BinanceSourceConfig, ChartOptionsPatch } from '../../config/types.ts';
import { sourceKey } from '../../data/binance.ts';
import { rootSource, seriesDataFor } from '../../data/seriesData.ts';
import type { ChartController } from '../../preview/ChartController.ts';
import { Preview } from '../../preview/Preview.tsx';
import type { CandleEntry } from '../../state/dataStore.ts';
import { useData, useServices, useStudio } from '../../state/context.tsx';

export function PreviewPanel({
  controllerRef,
}: {
  controllerRef: RefObject<ChartController | null>;
}) {
  const { defaults, data } = useServices();
  const config = useStudio((state) => state.config);
  const entries = useData((state) => state.entries);
  const plan = planFor(config);

  const sources = useMemo(() => {
    const unique = new Map<string, BinanceSourceConfig>();
    for (const series of plan.series) {
      const source = rootSource(plan.dataSources, series.dataSourceId);
      if (source) unique.set(sourceKey(source), source);
    }
    return [...unique.values()];
  }, [plan]);

  useEffect(() => {
    for (const source of sources) data.getState().load(source);
  }, [sources, data]);

  const seriesData = useMemo(
    () =>
      seriesDataFor(plan, (source) => {
        const entry = entries[sourceKey(source)];
        return entry?.status === 'ready' ? entry.result.candles : undefined;
      }),
    [plan, entries],
  );

  const [first] = sources;
  const entry = first ? entries[sourceKey(first)] : undefined;

  return (
    <section aria-label="Preview" className="flex min-h-0 min-w-0 flex-col">
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-app-border bg-app-panel px-4 text-xs">
        <span className="font-medium text-app-muted">Preview</span>
        {first && <DataStatus source={first} entry={entry} />}
      </div>
      <div className="min-h-0 flex-1 p-4">
        {/* The stage takes the chart's background: the canvas is sized in whole pixels, so a
            fractional container would otherwise show a hairline of another color. */}
        <div
          className="relative h-full overflow-hidden rounded-lg border border-app-border shadow-sm"
          style={{ background: chartBackground(config.chart, defaults.chart) }}
        >
          <Preview
            plan={plan}
            data={seriesData}
            defaults={defaults}
            controllerRef={controllerRef}
          />
        </div>
      </div>
    </section>
  );
}

function chartBackground(chart: ChartOptionsPatch, defaults: TimeChartOptions): string {
  const background: PlainObject = { ...defaults.layout.background, ...chart.layout?.background };
  if (background.type === ColorType.VerticalGradient) {
    return `linear-gradient(${String(background.topColor)}, ${String(background.bottomColor)})`;
  }
  return String(background.color);
}

function DataStatus({
  source,
  entry,
}: {
  source: BinanceSourceConfig;
  entry: CandleEntry | undefined;
}) {
  const label = `${source.symbol} · ${source.interval}`;
  let detail = 'Loading…';
  let tone = 'text-app-muted';
  if (entry?.status === 'ready') {
    const live = entry.result.origin === 'live';
    detail = live ? 'Live from Binance' : 'Binance unreachable: bundled snapshot';
    tone = live ? 'text-app-muted' : 'text-amber-600 dark:text-amber-400';
  } else if (entry?.status === 'error') {
    detail = 'Could not load data';
    tone = 'text-app-danger';
  }
  return (
    <span
      className="flex items-center gap-2"
      data-testid="data-status"
      data-status={entry?.status ?? 'loading'}
    >
      <span className="font-mono text-app-text">{label}</span>
      <span className={tone}>{detail}</span>
    </span>
  );
}
