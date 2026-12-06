import { TickMarkType } from 'lightweight-charts';

import {
  crosshairTimeOptions,
  numberFormatOptions,
  TICK_MARK_TYPES,
  tickMarkFormatOptions,
  timeZoneOption,
  type PriceFormatterSpec,
  type TimeFormatterSpec,
} from '../../config/formatters.ts';
import { seriesDefinitionName } from '../../config/library.ts';
import { isPlainObject, type PlainObject } from '../../config/paths.ts';
import type { ChartPlan, SeriesPlan } from '../../config/plan.ts';
import { isOverlayScaleId } from '../../config/scales.ts';
import type { BinanceSourceConfig } from '../../config/types.ts';
import { rootSource, seriesDataKind, type SeriesDataKind } from '../../data/seriesData.ts';
import type { Candle } from '../../data/types.ts';
import {
  CHART_ENUM_PATHS,
  PRICE_LINE_ENUM_KEYS,
  PRICE_SCALE_ENUM_PATHS,
  SERIES_ENUM_KEYS,
} from '../../registry/enums.ts';
import type { CodeWriter } from '../lines.ts';
import type { CodegenSettings } from '../settings.ts';
import {
  printNumber,
  printScalar,
  quoteString,
  RawCode,
  writeProperties,
  type ValueContext,
} from './values.ts';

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
   * The formatters the chart options use, as `Intl` formats and functions defined before the
   * chart. Returns whether it wrote anything.
   */
  writeFormatters(writer: CodeWriter): boolean {
    const { price, time } = this.plan.formatters;
    if (price) this.writePriceFormat(writer, price.spec, price.locale);
    if (price && time) writer.line();
    if (time) this.writeTimeFormats(writer, time.spec, time.locale);
    return price !== undefined || time !== undefined;
  }

  private writePriceFormat(
    writer: CodeWriter,
    spec: PriceFormatterSpec,
    locale: string | undefined,
  ): void {
    const tags = [PRICE_TAG];
    const comments: Record<PriceFormatterSpec['preset'], string> = {
      currency: `Prices in ${spec.currency ?? 'USD'}.`,
      compact: 'Prices in short form, such as 95.1K.',
      decimal: 'Prices with thousands separators.',
      percent: 'Prices as percentages.',
    };
    writer.line(`// ${comments[spec.preset]}`, tags);
    writer.line(`const priceFormat = new Intl.NumberFormat(${this.locale(locale)}, {`, tags);
    writer.indented(() => {
      writeProperties(
        writer,
        numberFormatOptions(spec) as PlainObject,
        this.plainContext,
        PRICE_TAG,
      );
    });
    writer.line(`})${this.semi}`, tags);
  }

  private writeTimeFormats(
    writer: CodeWriter,
    spec: TimeFormatterSpec,
    locale: string | undefined,
  ): void {
    const { semi, typescript } = this;
    const tags = [TIME_TAG];
    const zone = timeZoneOption(spec);
    this.used.add('TickMarkType');
    if (typescript) {
      this.usedTypes.add('Time');
      this.usedTypes.add('UTCTimestamp');
    }
    writer.line(
      zone === undefined
        ? "// Dates and times in the viewer's time zone, where the library shows UTC."
        : `// Dates and times in ${zone}, where the library shows UTC.`,
      tags,
    );
    if (zone !== undefined) writer.line(`const timeZone = ${this.str(zone)}${semi}`, tags);
    writer.line(
      `const crosshairTimeFormat = new Intl.DateTimeFormat(${this.locale(locale)}, {`,
      tags,
    );
    writer.indented(() => {
      const options: PlainObject = {
        ...(zone === undefined ? {} : { timeZone: new RawCode('timeZone') }),
        ...crosshairTimeOptions(spec),
      };
      writeProperties(writer, options, this.plainContext, TIME_TAG);
    });
    writer.line(`})${semi}`, tags);

    const recordType = typescript ? ': Record<TickMarkType, Intl.DateTimeFormatOptions>' : '';
    writer.line(`const tickMarkFormats${recordType} = {`, tags);
    writer.indented(() => {
      const formats = tickMarkFormatOptions(spec);
      for (const type of TICK_MARK_TYPES) {
        const key = `[TickMarkType.${TickMarkType[type]}]`;
        const options = formats[type] as PlainObject;
        const printed = Object.entries(options).map(
          ([name, value]) => `${name}: ${printScalar(value, name, this.plainContext)}`,
        );
        const flat = `${key}: { ${printed.join(', ')} },`;
        if (writer.fits(flat)) {
          writer.line(flat, tags);
        } else {
          writer.line(`${key}: {`, tags);
          writer.indented(() => {
            writeProperties(writer, options, this.plainContext, TIME_TAG);
          });
          writer.line('},', tags);
        }
      }
    });
    writer.line(`}${semi}`, tags);

    const toDate = typescript ? 'new Date((time as UTCTimestamp) * 1000)' : 'new Date(time * 1000)';
    writer.line();
    writer.line(
      `function formatCrosshairTime(time${typescript ? ': Time' : ''})${typescript ? ': string' : ''} {`,
      tags,
    );
    writer.indented(() => {
      writer.line(`return crosshairTimeFormat.format(${toDate})${semi}`, tags);
    });
    writer.line('}', tags);
    writer.line();
    const params = typescript
      ? ['time: Time', 'tickMarkType: TickMarkType', 'locale: string']
      : ['time', 'tickMarkType', 'locale'];
    const returns = typescript ? ': string' : '';
    const signature = `function formatTickMark(${params.join(', ')})${returns} {`;
    if (writer.fits(signature)) {
      writer.line(signature, tags);
    } else {
      writer.line('function formatTickMark(', tags);
      writer.indented(() => {
        for (const param of params) writer.line(`${param},`, tags);
      });
      writer.line(`)${returns} {`, tags);
    }
    writer.indented(() => {
      writer.line(`const date = ${toDate}${semi}`, tags);
      if (zone === undefined) {
        const call = `return date.toLocaleString(locale, tickMarkFormats[tickMarkType])${semi}`;
        if (writer.fits(call)) {
          writer.line(call, tags);
        } else {
          writer.line('return date.toLocaleString(', tags);
          writer.indented(() => {
            writer.line('locale,', tags);
            writer.line('tickMarkFormats[tickMarkType],', tags);
          });
          writer.line(`)${semi}`, tags);
        }
      } else {
        writer.line('return date.toLocaleString(locale, {', tags);
        writer.indented(() => {
          writer.line('...tickMarkFormats[tickMarkType],', tags);
          writer.line('timeZone,', tags);
        });
        writer.line(`})${semi}`, tags);
      }
    });
    writer.line('}', tags);
  }

  /** A locale argument: the chart's locale, or `undefined` for the browser's (as the chart). */
  private locale(locale: string | undefined): string {
    return locale === undefined ? 'undefined' : this.str(locale);
  }

  /** Options that the formatters set: functions, printed as code. */
  private chartOptionsWithFormatters(): PlainObject {
    const { price, time } = this.plan.formatters;
    const options = { ...(this.plan.chart as PlainObject) };
    if (!price && !time) return options;
    const group = (key: string) => {
      const current = options[key];
      const copy: PlainObject = isPlainObject(current) ? { ...current } : {};
      options[key] = copy;
      return copy;
    };
    const localization = group('localization');
    if (price) {
      localization.priceFormatter = new RawCode(
        this.typescript ? '(price: number) =>' : '(price) =>',
        { body: 'priceFormat.format(price)' },
      );
    }
    if (time) {
      localization.timeFormatter = new RawCode('formatCrosshairTime');
      group('timeScale').tickMarkFormatter = new RawCode('formatTickMark', { tags: [TIME_TAG] });
    }
    return options;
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
      writeProperties(writer, this.chartOptionsWithFormatters(), chartContext, 'chart');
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
    const watermarkedPanes = new Set<number>();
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

      // So does its text watermark.
      if (pane?.watermark && !watermarkedPanes.has(series.paneIndex)) {
        const tag = [`panes.${pane.id}.watermark`];
        addImport('createTextWatermark');
        writer.line(`createTextWatermark(${name}.getPane(), {`, tag);
        writer.indented(() => {
          writeProperties(writer, pane.watermark as PlainObject, this.plainContext, tag[0] ?? '');
        });
        writer.line(`})${semi}`, tag);
      }
      watermarkedPanes.add(series.paneIndex);

      this.writePriceLines(writer, name, series);
      this.writeMarkers(writer, name, series);
    }
  }

  /** `series.createPriceLine({…})` for each price line. */
  private writePriceLines(writer: CodeWriter, name: string, series: SeriesPlan): void {
    const context: ValueContext = {
      quote: this.quote,
      enumFor: (path) => PRICE_LINE_ENUM_KEYS[path],
      addImport: (item) => this.used.add(item),
    };
    series.priceLines.forEach((line, index) => {
      const prefix = `series.${series.id}.priceLines.${series.priceLineIds[index] ?? String(index)}`;
      writer.line(`${name}.createPriceLine({`, [prefix]);
      writer.indented(() => {
        writeProperties(writer, line, context, prefix);
      });
      writer.line(`})${this.semi}`, [prefix]);
    });
  }

  /** `createSeriesMarkers(series, [...])`, with the plugin's options when they're set. */
  private writeMarkers(writer: CodeWriter, name: string, series: SeriesPlan): void {
    if (series.markers.length === 0) return;
    this.used.add('createSeriesMarkers');
    if (this.typescript) this.usedTypes.add('UTCTimestamp');
    const tag = [`series.${series.id}.markers`];
    const items = () => {
      series.markers.forEach((marker, index) => {
        const markerTag = [
          `series.${series.id}.markers.${series.markerIds[index] ?? String(index)}`,
        ];
        writer.line('{', markerTag);
        writer.indented(() => {
          const time = `${printNumber(marker.time)}${this.typescript ? ' as UTCTimestamp' : ''}`;
          writer.line(`time: ${time}, // ${utcLabel(marker.time)}`, markerTag);
          const { time: _time, ...rest } = marker;
          for (const [key, value] of Object.entries(rest)) {
            writer.line(`${key}: ${printScalar(value, key, this.plainContext)},`, markerTag);
          }
        });
        writer.line('},', markerTag);
      });
    };
    const options = series.markersOptions;
    if (!options) {
      writer.line(`createSeriesMarkers(${name}, [`, tag);
      writer.indented(items);
      writer.line(`])${this.semi}`, tag);
      return;
    }
    const optionsTag = `series.${series.id}.markersOptions`;
    writer.line('createSeriesMarkers(', tag);
    writer.indented(() => {
      writer.line(`${name},`, tag);
      writer.line('[', tag);
      writer.indented(items);
      writer.line('],', tag);
      writer.line('{', [optionsTag]);
      writer.indented(() => {
        writeProperties(writer, options, this.plainContext, optionsTag);
      });
      writer.line('},', [optionsTag]);
    });
    writer.line(`)${this.semi}`, tag);
  }

  /** Prints values that have no enum: strings, numbers and booleans. */
  private get plainContext(): ValueContext {
    return {
      quote: this.quote,
      enumFor: () => undefined,
      addImport: (name) => this.used.add(name),
    };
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

const PRICE_TAG = 'chart.localization.priceFormatter';
/** The time preset sets both the crosshair's time formatter and the tick mark formatter. */
const TIME_TAG = 'chart.localization.timeFormatter';

/** `2025-12-06 07:00 UTC`, for the comment next to a marker's timestamp. */
function utcLabel(time: number): string {
  const iso = new Date(time * 1000).toISOString();
  const seconds = iso.slice(17, 19);
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)}${seconds === '00' ? '' : `:${seconds}`} UTC`;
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
