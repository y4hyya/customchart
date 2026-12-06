import { seriesDefinitionName } from '../../config/library.ts';
import type { PlainObject } from '../../config/paths.ts';
import type { ChartPlan, SeriesPlan } from '../../config/plan.ts';
import type { BinanceSourceConfig, PaneConfig } from '../../config/types.ts';
import { rootSource } from '../../data/seriesData.ts';
import { CHART_ENUM_PATHS, SERIES_ENUM_KEYS } from '../../registry/enums.ts';
import { CodeWriter, type CodeLine } from '../lines.ts';
import type { CodegenSettings } from '../settings.ts';
import { quoteString, writeProperties, type ValueContext } from './values.ts';

/** The JavaScript that builds the chart, minus the line that gets the library's names. */
export interface ChartScript {
  /** Names used from lightweight-charts, in a stable order. */
  imports: string[];
  body: CodeLine[];
}

/**
 * @param baseIndent how far the script will be indented in its file (6 inside an HTML <script>),
 *   so line widths are measured the way Prettier measures them.
 */
export function buildChartScript(
  plan: ChartPlan,
  settings: CodegenSettings,
  baseIndent = 0,
): ChartScript {
  const used = new Set<string>(['createChart']);
  const quote = settings.quotes === 'single' ? "'" : '"';
  const semi = settings.semicolons ? ';' : '';
  const str = (value: string) => quoteString(value, quote);
  const writer = new CodeWriter(baseIndent);

  const chartContext: ValueContext = {
    quote,
    enumFor: (path) => CHART_ENUM_PATHS[path],
    use: (name) => used.add(name),
  };

  // Chart
  const sizing: PlainObject =
    settings.sizing.mode === 'autoSize'
      ? { autoSize: true }
      : { width: settings.sizing.width, height: settings.sizing.height };
  writer.line(`const chart = createChart(document.getElementById(${str('chart')}), {`);
  writer.indented(() => {
    writeProperties(writer, sizing, chartContext, 'codegen');
    writeProperties(writer, plan.chart, chartContext, 'chart');
  });
  writer.line(`})${semi}`);

  // Series
  const names = seriesVariableNames(plan.series);
  for (const series of plan.series) {
    writer.line();
    const definition = seriesDefinitionName(series.type);
    used.add(definition);
    const seriesContext: ValueContext = {
      quote,
      enumFor: (path) => SERIES_ENUM_KEYS[path],
      use: (name) => used.add(name),
    };
    const name = names.get(series.id) ?? 'series';
    const options = series.options as PlainObject;
    const hasOptions = Object.keys(options).length > 0;
    const prefix = `series.${series.id}.options`;
    if (series.paneIndex === 0 && !hasOptions) {
      writer.line(`const ${name} = chart.addSeries(${definition})${semi}`, [`series.${series.id}`]);
    } else if (series.paneIndex === 0) {
      writer.line(`const ${name} = chart.addSeries(${definition}, {`, [`series.${series.id}`]);
      writer.indented(() => {
        writeProperties(writer, options, seriesContext, prefix);
      });
      writer.line(`})${semi}`);
    } else if (!hasOptions) {
      writer.line(
        `const ${name} = chart.addSeries(${definition}, {}, ${String(series.paneIndex)})${semi}`,
        [`series.${series.id}`],
      );
    } else {
      writer.line(`const ${name} = chart.addSeries(`, [`series.${series.id}`]);
      writer.indented(() => {
        writer.line(`${definition},`);
        writer.line('{');
        writer.indented(() => {
          writeProperties(writer, options, seriesContext, prefix);
        });
        writer.line('},');
        writer.line(`${String(series.paneIndex)},`, [`series.${series.id}.paneId`]);
      });
      writer.line(`)${semi}`);
    }
  }

  // Panes
  writePaneSettings(writer, plan.panes, semi);

  // Data
  const source = firstBinanceSource(plan);
  if (source) {
    writer.line();
    writeLoadCandles(writer, source, str, semi);
    writer.line();
    writer.line('loadCandles().then((candles) => {');
    writer.indented(() => {
      for (const series of plan.series) {
        const name = names.get(series.id) ?? 'series';
        const isOhlc = series.type === 'Candlestick' || series.type === 'Bar';
        const data = isOhlc ? 'candles' : 'candles.map(toLineData)';
        writer.line(`${name}.setData(${data})${semi}`, [`series.${series.id}.data`]);
      }
    });
    writer.line(`})${semi}`);
    if (plan.series.some((s) => s.type !== 'Candlestick' && s.type !== 'Bar')) {
      writer.line();
      writer.line('// Line-style series plot the close price.');
      writer.line('function toLineData(candle) {');
      writer.indented(() => {
        writer.line(`return { time: candle.time, value: candle.close }${semi}`);
      });
      writer.line('}');
    }
  }

  return { imports: orderImports(used), body: writer.toLines() };
}

/** createChart first, then series definitions, other factories, enums. */
function orderImports(used: ReadonlySet<string>): string[] {
  const rank = (name: string) => {
    if (name === 'createChart') return 0;
    if (name.endsWith('Series')) return 1;
    if (name.startsWith('create')) return 2;
    return 3;
  };
  return [...used].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

function seriesVariableNames(series: readonly SeriesPlan[]): Map<string, string> {
  const counts = new Map<string, number>();
  const names = new Map<string, string>();
  for (const item of series) {
    const base = `${item.type.charAt(0).toLowerCase()}${item.type.slice(1)}Series`;
    const count = (counts.get(base) ?? 0) + 1;
    counts.set(base, count);
    names.set(item.id, count === 1 ? base : `${base}${String(count)}`);
  }
  return names;
}

function writePaneSettings(writer: CodeWriter, panes: readonly PaneConfig[], semi: string): void {
  const stretched = panes
    .map((pane, index) => ({ pane, index }))
    .filter(({ pane }) => pane.stretchFactor !== undefined);
  if (stretched.length === 0) return;
  writer.line();
  for (const { pane, index } of stretched) {
    writer.line(
      `chart.panes()[${String(index)}].setStretchFactor(${String(pane.stretchFactor)})${semi}`,
      [`panes.${pane.id}.stretchFactor`],
    );
  }
}

/** v1 has one raw data source (BTCUSDT from Binance); every series reads from it. */
function firstBinanceSource(plan: ChartPlan): BinanceSourceConfig | undefined {
  for (const series of plan.series) {
    const source = rootSource(plan.dataSources, series.dataSourceId);
    if (source) return source;
  }
  return undefined;
}

function writeLoadCandles(
  writer: CodeWriter,
  source: BinanceSourceConfig,
  str: (value: string) => string,
  semi: string,
): void {
  const tag = (field: string) => [`dataSources.${field}`];
  writer.line('// BTCUSDT candles from Binance. Replace this function to chart your own data.');
  writer.line('async function loadCandles() {');
  writer.indented(() => {
    writer.line('const params = new URLSearchParams({');
    writer.indented(() => {
      writer.line(`symbol: ${str(source.symbol)},`, tag('symbol'));
      writer.line(`interval: ${str(source.interval)},`, tag('interval'));
      writer.line(`limit: ${str(String(source.limit))},`, tag('limit'));
      if (source.endTime !== undefined) {
        writer.line(`endTime: ${str(String(source.endTime))},`, tag('endTime'));
      }
    });
    writer.line(`})${semi}`);
    writer.line(`const url = \`https://data-api.binance.vision/api/v3/klines?\${params}\`${semi}`);
    writer.line(`const response = await fetch(url)${semi}`);
    writer.line(`const klines = await response.json()${semi}`);
    writer.line('return klines.map((kline) => ({');
    writer.indented(() => {
      writer.line('time: Math.floor(kline[0] / 1000),');
      writer.line('open: Number(kline[1]),');
      writer.line('high: Number(kline[2]),');
      writer.line('low: Number(kline[3]),');
      writer.line('close: Number(kline[4]),');
      writer.line('volume: Number(kline[5]),');
    });
    writer.line(`}))${semi}`);
  });
  writer.line('}');
}
