import { seriesDefinitionName } from '../../config/library.ts';
import type { PlainObject } from '../../config/paths.ts';
import type { ChartPlan } from '../../config/plan.ts';
import { isOverlayScaleId } from '../../config/scales.ts';
import type { BinanceSourceConfig, PaneConfig } from '../../config/types.ts';
import { rootSource, seriesDataKind, type SeriesDataKind } from '../../data/seriesData.ts';
import {
  CHART_ENUM_PATHS,
  PRICE_SCALE_ENUM_PATHS,
  SERIES_ENUM_KEYS,
} from '../../registry/enums.ts';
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
  const names = seriesVariableNames(plan);
  const scaleContext: ValueContext = {
    quote,
    enumFor: (path) => PRICE_SCALE_ENUM_PATHS[path],
    use: (name) => used.add(name),
  };
  const configuredScales = new Set<string>();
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

    // An overlay scale's own settings go on right after the series that creates it.
    const scaleId = series.options.priceScaleId;
    const pane = plan.panes[series.paneIndex];
    const override = isOverlayScaleId(scaleId) ? pane?.priceScales?.[scaleId] : undefined;
    const scaleKey = `${String(series.paneIndex)}/${scaleId ?? ''}`;
    if (pane && scaleId && override && !configuredScales.has(scaleKey)) {
      configuredScales.add(scaleKey);
      writer.line(`${name}.priceScale().applyOptions({`);
      writer.indented(() => {
        writeProperties(writer, override, scaleContext, `panes.${pane.id}.priceScales.${scaleId}`);
      });
      writer.line(`})${semi}`);
    }
  }

  // Panes
  writePaneSettings(writer, plan.panes, semi);

  // Data
  const source = firstBinanceSource(plan);
  if (source) {
    writer.line();
    writeLoadCandles(writer, source, str, semi);
    const mappers = dataMappers(plan);
    writer.line();
    writer.line('loadCandles().then((candles) => {');
    writer.indented(() => {
      for (const series of plan.series) {
        const name = names.get(series.id) ?? 'series';
        const mapper = mappers.forSeries.get(series.id);
        const data = mapper ? `candles.map(${mapper})` : 'candles';
        const tag = [`series.${series.id}.data`];
        const call = `${name}.setData(${data})${semi}`;
        if (writer.fits(call)) {
          writer.line(call, tag);
        } else {
          writer.line(`${name}.setData(`, tag);
          writer.indented(() => {
            writer.line(`${data},`, tag);
          });
          writer.line(`)${semi}`, tag);
        }
      }
    });
    writer.line(`})${semi}`);
    if (mappers.line) {
      writer.line();
      writer.line('// Series without OHLC bars plot the close price.');
      writer.line(`function ${mappers.line}(candle) {`);
      writer.indented(() => {
        writer.line(`return { time: candle.time, value: candle.close }${semi}`);
      });
      writer.line('}');
    }
    for (const [index, volume] of mappers.volume.entries()) {
      writer.line();
      if (index === 0) writer.line("// Volume bars take the color of their candle's direction.");
      writer.line(`function ${volume.name}(candle) {`, volume.paths);
      writer.indented(() => {
        writer.line(`const up = candle.close >= candle.open${semi}`);
        writer.line('return {');
        writer.indented(() => {
          writer.line('time: candle.time,');
          writer.line('value: candle.volume,');
          const up = str(volume.kind.upColor);
          const down = str(volume.kind.downColor);
          const line = `color: up ? ${up} : ${down},`;
          if (writer.fits(line)) {
            writer.line(line, volume.paths);
          } else {
            writer.line('color: up', volume.paths);
            writer.indented(() => {
              writer.line(`? ${up}`, volume.paths);
              writer.line(`: ${down},`, volume.paths);
            });
          }
        });
        writer.line(`}${semi}`);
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

function seriesVariableNames(plan: ChartPlan): Map<string, string> {
  const counts = new Map<string, number>();
  const names = new Map<string, string>();
  for (const item of plan.series) {
    const base =
      seriesDataKind(item, plan.dataSources).kind === 'volume'
        ? 'volumeSeries'
        : `${item.type.charAt(0).toLowerCase()}${item.type.slice(1)}Series`;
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

interface DataMappers {
  /** The mapping function each series' data goes through; none for OHLC series. */
  forSeries: Map<string, string>;
  /** `toLineData`, when a series plots the close. */
  line?: string;
  /** One volume mapping per pair of colors. */
  volume: { name: string; kind: Extract<SeriesDataKind, { kind: 'volume' }>; paths: string[] }[];
}

function dataMappers(plan: ChartPlan): DataMappers {
  const mappers: DataMappers = { forSeries: new Map(), volume: [] };
  for (const series of plan.series) {
    const kind = seriesDataKind(series, plan.dataSources);
    if (kind.kind === 'close') {
      mappers.line = 'toLineData';
      mappers.forSeries.set(series.id, mappers.line);
    } else if (kind.kind === 'volume') {
      let volume = mappers.volume.find(
        (item) => item.kind.upColor === kind.upColor && item.kind.downColor === kind.downColor,
      );
      if (!volume) {
        const index = mappers.volume.length + 1;
        const name = index === 1 ? 'toVolumeData' : `toVolumeData${String(index)}`;
        volume = { name, kind, paths: [] };
        mappers.volume.push(volume);
      }
      const sourcePath = `dataSources.${series.dataSourceId}`;
      if (!volume.paths.includes(sourcePath)) volume.paths.push(sourcePath);
      mappers.forSeries.set(series.id, volume.name);
    }
  }
  return mappers;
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
