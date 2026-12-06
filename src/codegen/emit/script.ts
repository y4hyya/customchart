import { seriesDefinitionName } from '../../config/library.ts';
import type { PlainObject } from '../../config/paths.ts';
import type { ChartPlan, SeriesPlan } from '../../config/plan.ts';
import { isOverlayScaleId } from '../../config/scales.ts';
import type { BinanceSourceConfig } from '../../config/types.ts';
import { rootSource, seriesDataKind, type SeriesDataKind } from '../../data/seriesData.ts';
import type { Candle } from '../../data/types.ts';
import {
  CHART_ENUM_PATHS,
  PRICE_SCALE_ENUM_PATHS,
  SERIES_ENUM_KEYS,
} from '../../registry/enums.ts';
import type { CodeWriter } from '../lines.ts';
import type { CodegenSettings } from '../settings.ts';
import { printNumber, quoteString, writeProperties, type ValueContext } from './values.ts';

/** Gives the generator the candles of a data window, when they are loaded. */
export type CandlesFor = (source: BinanceSourceConfig) => readonly Candle[] | undefined;

export interface EmitterOptions {
  /** Adds type annotations and type imports. */
  typescript: boolean;
  /** Needed to embed the candles (`dataMode: 'inline'`). Without them, the code fetches. */
  candlesFor?: CandlesFor;
}

interface VolumeMapper {
  name: string;
  kind: Extract<SeriesDataKind, { kind: 'volume' }>;
  /** The data sources that use this mapper: their color options are on its color line. */
  sourceIds: string[];
}

interface DataMappers {
  /** The mapping function each series' data goes through; none for OHLC series. */
  forSeries: Map<string, string>;
  /** `toLineData`, when a series plots the close. */
  line?: string;
  /** One volume mapping per pair of colors. */
  volume: VolumeMapper[];
}

/**
 * Writes the parts of the chart code that every JavaScript target shares: the chart, its series
 * and panes, setting the data, loading the candles and mapping them. Each target puts the parts
 * together in its own frame (an HTML page, a module, a React component) with one CodeWriter, so
 * line widths are measured at their final indentation.
 */
export class ChartEmitter {
  readonly typescript: boolean;
  readonly semi: string;
  /** The Binance window the code loads (v1 has one; every series reads from it). */
  readonly source: BinanceSourceConfig | undefined;
  /** The candles to embed, when the settings ask for that and they are loaded. */
  readonly embedded: readonly Candle[] | undefined;
  private readonly plan: ChartPlan;
  /**
   * The series pane by pane, in config order within each pane (the order that decides drawing).
   * The library only creates the pane right after the last one, so a series for pane 2 that came
   * before any series of pane 1 would land in pane 1.
   */
  private readonly series: SeriesPlan[];
  private readonly settings: CodegenSettings;
  private readonly quote: "'" | '"';
  private readonly names: Map<string, string>;
  private readonly mappers: DataMappers;
  private readonly used = new Set<string>(['createChart']);
  private readonly usedTypes = new Set<string>();

  constructor(plan: ChartPlan, settings: CodegenSettings, options: EmitterOptions) {
    this.plan = plan;
    this.settings = settings;
    this.typescript = options.typescript;
    this.quote = settings.quotes === 'single' ? "'" : '"';
    this.semi = settings.semicolons ? ';' : '';
    this.series = [...plan.series].sort((a, b) => a.paneIndex - b.paneIndex);
    this.names = seriesVariableNames(this.series, plan);
    this.mappers = dataMappers(this.series, plan);
    this.source = firstBinanceSource(plan);
    this.embedded =
      settings.dataMode === 'inline' && this.source ? options.candlesFor?.(this.source) : undefined;
  }

  /** Whether any series shows data (a chart without series has nothing to load). */
  get hasData(): boolean {
    return this.source !== undefined;
  }

  str(value: string): string {
    return quoteString(value, this.quote);
  }

  /** Names used from lightweight-charts: createChart, series definitions, factories, enums. */
  imports(): string[] {
    const rank = (name: string) => {
      if (name === 'createChart') return 0;
      if (name.endsWith('Series')) return 1;
      if (name.startsWith('create')) return 2;
      return 3;
    };
    return [...this.used].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  }

  /** Type-only names used from lightweight-charts (TypeScript targets). */
  typeImports(): string[] {
    return [...this.usedTypes].sort((a, b) => a.localeCompare(b));
  }

  /**
   * `const chart = createChart(…)`, then each series with its overlay scale and pane size. Without
   * series and without `keepChart`, nothing uses `chart`, so the call isn't assigned (an unused
   * variable fails `noUnusedLocals`).
   */
  writeChart(writer: CodeWriter, container: string, keepChart = false): void {
    const { plan, semi } = this;
    const addImport = (name: string) => this.used.add(name);
    const chartContext: ValueContext = {
      quote: this.quote,
      enumFor: (path) => CHART_ENUM_PATHS[path],
      addImport,
    };
    const sizing: PlainObject =
      this.settings.sizing.mode === 'autoSize'
        ? { autoSize: true }
        : { width: this.settings.sizing.width, height: this.settings.sizing.height };
    const assign = keepChart || this.series.length > 0 ? 'const chart = ' : '';
    writer.line(`${assign}createChart(${container}, {`);
    writer.indented(() => {
      writeProperties(writer, sizing, chartContext, 'codegen');
      writeProperties(writer, plan.chart, chartContext, 'chart');
    });
    writer.line(`})${semi}`);

    const seriesContext: ValueContext = {
      quote: this.quote,
      enumFor: (path) => SERIES_ENUM_KEYS[path],
      addImport,
    };
    const scaleContext: ValueContext = {
      quote: this.quote,
      enumFor: (path) => PRICE_SCALE_ENUM_PATHS[path],
      addImport,
    };
    const configuredScales = new Set<string>();
    const sizedPanes = new Set<number>();
    for (const series of this.series) {
      writer.line();
      const definition = seriesDefinitionName(series.type);
      addImport(definition);
      const name = this.seriesName(series.id);
      const options = series.options as PlainObject;
      const hasOptions = Object.keys(options).length > 0;
      const prefix = `series.${series.id}.options`;
      const tag = [`series.${series.id}`];
      if (series.paneIndex === 0 && !hasOptions) {
        writer.line(`const ${name} = chart.addSeries(${definition})${semi}`, tag);
      } else if (series.paneIndex === 0) {
        writer.line(`const ${name} = chart.addSeries(${definition}, {`, tag);
        writer.indented(() => {
          writeProperties(writer, options, seriesContext, prefix);
        });
        writer.line(`})${semi}`, tag);
      } else if (!hasOptions) {
        const pane = String(series.paneIndex);
        writer.line(`const ${name} = chart.addSeries(${definition}, {}, ${pane})${semi}`, [
          ...tag,
          `series.${series.id}.paneId`,
        ]);
      } else {
        writer.line(`const ${name} = chart.addSeries(`, tag);
        writer.indented(() => {
          writer.line(`${definition},`, tag);
          writer.line('{');
          writer.indented(() => {
            writeProperties(writer, options, seriesContext, prefix);
          });
          writer.line('},');
          writer.line(`${String(series.paneIndex)},`, [`series.${series.id}.paneId`]);
        });
        writer.line(`)${semi}`, tag);
      }

      // An overlay scale's own settings go on right after the series that creates it.
      const scaleId = series.options.priceScaleId;
      const pane = plan.panes[series.paneIndex];
      const override = isOverlayScaleId(scaleId) ? pane?.priceScales?.[scaleId] : undefined;
      const scaleKey = `${String(series.paneIndex)}/${scaleId ?? ''}`;
      if (pane && scaleId && override && !configuredScales.has(scaleKey)) {
        configuredScales.add(scaleKey);
        const scalePrefix = `panes.${pane.id}.priceScales.${scaleId}`;
        writer.line(`${name}.priceScale().applyOptions({`, [scalePrefix]);
        writer.indented(() => {
          writeProperties(writer, override, scaleContext, scalePrefix);
        });
        writer.line(`})${semi}`, [scalePrefix]);
      }

      // A pane's size goes on with its first series. getPane() is never undefined, unlike
      // chart.panes()[index] under noUncheckedIndexedAccess.
      if (pane?.stretchFactor !== undefined && !sizedPanes.has(series.paneIndex)) {
        writer.line(
          `${name}.getPane().setStretchFactor(${printNumber(pane.stretchFactor)})${semi}`,
          [`panes.${pane.id}.stretchFactor`],
        );
      }
      sizedPanes.add(series.paneIndex);
    }
  }

  /** One `series.setData(…)` per series, from the candles in the variable `candles`. */
  writeSetData(writer: CodeWriter, candles: string): void {
    for (const series of this.series) {
      const name = this.seriesName(series.id);
      const mapper = this.mappers.forSeries.get(series.id);
      const data = mapper ? `${candles}.map(${mapper})` : candles;
      const tag = [`series.${series.id}.data`];
      const call = `${name}.setData(${data})${this.semi}`;
      if (writer.fits(call)) {
        writer.line(call, tag);
      } else {
        writer.line(`${name}.setData(`, tag);
        writer.indented(() => {
          writer.line(`${data},`, tag);
        });
        writer.line(`)${this.semi}`, tag);
      }
    }
  }

  /** TypeScript: the shape of one candle, as `loadCandles()` returns it. */
  writeCandleType(writer: CodeWriter, exported: boolean): void {
    this.usedTypes.add('UTCTimestamp');
    writer.line(`${exported ? 'export ' : ''}interface Candle {`);
    writer.indented(() => {
      // Prettier ends interface members like statements: with or without semicolons.
      writer.line(`time: UTCTimestamp${this.semi}`);
      for (const field of ['open', 'high', 'low', 'close', 'volume']) {
        writer.line(`${field}: number${this.semi}`);
      }
    });
    writer.line('}');
  }

  /** `async function loadCandles()`: fetches the window from Binance, or returns embedded candles. */
  writeLoadCandles(writer: CodeWriter, exported: boolean): void {
    const { source, semi } = this;
    if (!source) return;
    const signature = `${exported ? 'export ' : ''}async function loadCandles()${
      this.typescript ? ': Promise<Candle[]>' : ''
    } {`;
    const tag = (field: string) => [`dataSources.${this.sourceId(source)}.${field}`];

    if (this.embedded) {
      writer.line(
        `// Embedded BTCUSDT ${source.interval} candles. Replace this function with your own data.`,
        tag('interval'),
      );
      writer.line(signature);
      writer.indented(() => {
        const type = this.typescript ? ': [number, number, number, number, number, number][]' : '';
        const rows = (this.embedded ?? []).map((candle) => [
          candle.time,
          candle.open,
          candle.high,
          candle.low,
          candle.close,
          candle.volume,
        ]);
        // Prettier always breaks a list of two or more rows; one row stays on the line if it fits.
        const flat = `const klines${type} = [${rows.map((row) => `[${row.map(printNumber).join(', ')}]`).join('')}]${semi}`;
        if (rows.length <= 1 && writer.fits(flat)) {
          writer.line(flat);
        } else {
          writer.line(`const klines${type} = [`);
          writer.indented(() => {
            for (const row of rows) writeNumberRow(writer, row);
          });
          writer.line(`]${semi}`);
        }
        writer.line('return klines.map(([time, open, high, low, close, volume]) => ({');
        writer.indented(() => {
          writer.line(this.typescript ? 'time: time as UTCTimestamp,' : 'time,');
          for (const field of ['open', 'high', 'low', 'close', 'volume']) {
            writer.line(`${field},`);
          }
        });
        writer.line(`}))${semi}`);
      });
      writer.line('}');
      return;
    }

    writer.line('// BTCUSDT candles from Binance. Replace this function to chart your own data.');
    writer.line(signature);
    writer.indented(() => {
      writer.line('const params = new URLSearchParams({');
      writer.indented(() => {
        writer.line(`symbol: ${this.str(source.symbol)},`, tag('symbol'));
        writer.line(`interval: ${this.str(source.interval)},`, tag('interval'));
        writer.line(`limit: ${this.str(String(source.limit))},`, tag('limit'));
        if (source.endTime !== undefined) {
          writer.line(`endTime: ${this.str(String(source.endTime))},`, tag('endTime'));
        }
      });
      writer.line(`})${semi}`);
      writer.line(
        `const url = \`https://data-api.binance.vision/api/v3/klines?\${params}\`${semi}`,
      );
      writer.line(`const response = await fetch(url)${semi}`);
      if (this.typescript) {
        writer.line('type Kline = [');
        writer.indented(() => {
          writer.line('openTime: number,');
          for (const field of ['open', 'high', 'low', 'close', 'volume']) {
            writer.line(`${field}: string,`);
          }
        });
        writer.line(`]${semi}`);
        writer.line(`const klines = (await response.json()) as Kline[]${semi}`);
      } else {
        writer.line(`const klines = await response.json()${semi}`);
      }
      writer.line('return klines.map((kline) => ({');
      writer.indented(() => {
        const time = 'Math.floor(kline[0] / 1000)';
        writer.line(`time: ${this.typescript ? `${time} as UTCTimestamp` : time},`);
        for (const [index, field] of ['open', 'high', 'low', 'close', 'volume'].entries()) {
          writer.line(`${field}: Number(kline[${String(index + 1)}]),`);
        }
      });
      writer.line(`}))${semi}`);
    });
    writer.line('}');
  }

  /** The functions that map candles to line and volume data (each after a blank line). */
  writeMappers(writer: CodeWriter): void {
    const { semi, mappers } = this;
    const candleParam = this.typescript ? 'candle: Candle' : 'candle';
    const returns = (type: string) => {
      if (!this.typescript) return '';
      this.usedTypes.add(type);
      this.usedTypes.add('UTCTimestamp');
      return `: ${type}<UTCTimestamp>`;
    };
    if (mappers.line) {
      writer.line();
      writer.line('// Series without OHLC bars plot the close price.');
      writer.line(`function ${mappers.line}(${candleParam})${returns('LineData')} {`);
      writer.indented(() => {
        writer.line(`return { time: candle.time, value: candle.close }${semi}`);
      });
      writer.line('}');
    }
    for (const [index, volume] of mappers.volume.entries()) {
      const tags = volume.sourceIds.flatMap((id) => [
        `dataSources.${id}.upColor`,
        `dataSources.${id}.downColor`,
      ]);
      writer.line();
      if (index === 0) writer.line("// Volume bars take the color of their candle's direction.");
      writer.line(`function ${volume.name}(${candleParam})${returns('HistogramData')} {`);
      writer.indented(() => {
        writer.line(`const up = candle.close >= candle.open${semi}`);
        writer.line('return {');
        writer.indented(() => {
          writer.line('time: candle.time,');
          writer.line('value: candle.volume,');
          const up = this.str(volume.kind.upColor);
          const down = this.str(volume.kind.downColor);
          const line = `color: up ? ${up} : ${down},`;
          if (writer.fits(line)) {
            writer.line(line, tags);
          } else {
            writer.line('color: up', tags);
            writer.indented(() => {
              writer.line(`? ${up}`, tags);
              writer.line(`: ${down},`, tags);
            });
          }
        });
        writer.line(`}${semi}`);
      });
      writer.line('}');
    }
  }

  private seriesName(id: string): string {
    return this.names.get(id) ?? 'series';
  }

  private sourceId(source: BinanceSourceConfig): string {
    const entry = Object.entries(this.plan.dataSources).find(([, item]) => item === source);
    return entry?.[0] ?? 'source';
  }
}

/** Prettier prints a number array on one line if it fits, else fills lines with as many as fit. */
function writeNumberRow(writer: CodeWriter, values: readonly number[]): void {
  const items = values.map(printNumber);
  const flat = `[${items.join(', ')}],`;
  if (writer.fits(flat)) {
    writer.line(flat);
    return;
  }
  writer.line('[');
  writer.indented(() => {
    let line = '';
    for (const item of items) {
      const next = line === '' ? `${item},` : `${line} ${item},`;
      if (line !== '' && !writer.fits(next)) {
        writer.line(line);
        line = `${item},`;
      } else {
        line = next;
      }
    }
    writer.line(line);
  });
  writer.line('],');
}

function seriesVariableNames(series: readonly SeriesPlan[], plan: ChartPlan): Map<string, string> {
  const counts = new Map<string, number>();
  const names = new Map<string, string>();
  for (const item of series) {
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

function dataMappers(series: readonly SeriesPlan[], plan: ChartPlan): DataMappers {
  const mappers: DataMappers = { forSeries: new Map(), volume: [] };
  for (const item of series) {
    const kind = seriesDataKind(item, plan.dataSources);
    if (kind.kind === 'close') {
      mappers.line = 'toLineData';
      mappers.forSeries.set(item.id, mappers.line);
    } else if (kind.kind === 'volume') {
      let volume = mappers.volume.find(
        (mapper) =>
          mapper.kind.upColor === kind.upColor && mapper.kind.downColor === kind.downColor,
      );
      if (!volume) {
        const index = mappers.volume.length + 1;
        const name = index === 1 ? 'toVolumeData' : `toVolumeData${String(index)}`;
        volume = { name, kind, sourceIds: [] };
        mappers.volume.push(volume);
      }
      if (!volume.sourceIds.includes(item.dataSourceId)) {
        volume.sourceIds.push(item.dataSourceId);
      }
      mappers.forSeries.set(item.id, volume.name);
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
