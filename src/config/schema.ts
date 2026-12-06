import { ColorType } from 'lightweight-charts';
import * as z from 'zod/mini';

import { enumMembers } from '../registry/enums.ts';
import {
  CHART_OPTIONS,
  MARKERS_OPTIONS,
  OVERLAY_SCALE_OPTIONS,
  PRICE_LINE_OPTIONS,
  seriesOptionsFor,
  WATERMARK_LINE_OPTIONS,
  WATERMARK_OPTIONS,
  type OptionMeta,
} from '../registry/index.ts';
import type { ControlSpec } from '../registry/types.ts';
import {
  isPricePosition,
  MARKER_POSITIONS,
  MARKER_SHAPES,
  MARKERS_OPTIONS_DEFAULTS,
  WATERMARK_DEFAULTS,
  WATERMARK_LINE_DEFAULTS,
  type WatermarkConfig,
} from './annotations.ts';
import { CHART_SCALES, MARGINS_RULE, marginsFit } from './constraints.ts';
import type { RuntimeDefaults } from './defaults.ts';
import { normalizePriceFormatter, normalizeTimeFormatter } from './formatters.ts';
import { nextId, uniqueId } from './ids.ts';
import { DEFAULT_DATA_WINDOW } from './initialConfig.ts';
import { LIB_VERSION } from './library.ts';
import { migrate } from './migrations/index.ts';
import { diffAgainst } from './normalize.ts';
import { chartBaseline, normalizeConfig } from './normalizeConfig.ts';
import { isPlainObject, type PlainObject } from './paths.ts';
import { overlayBaseline } from './scales.ts';
import {
  BINANCE_INTERVALS,
  CONFIG_VERSION,
  SERIES_TYPES,
  type BinanceSourceConfig,
  type ChartOptionsPatch,
  type DataSourceConfig,
  type MarkerConfig,
  type PaneConfig,
  type PriceLineConfig,
  type SeriesConfig,
  type StudioConfig,
} from './types.ts';
import {
  ID_PATTERN,
  isFiniteNumber,
  isValidColor,
  isValidLocale,
  isValidTime,
  MAX_TIME,
} from './validation.ts';

/**
 * Reading configs that come from outside the app: share links, config files and the session the
 * browser saved. The structure is checked with zod, option values with the registry (the same
 * checks the controls make), then the config is normalized like any edit. Parts the app can't use
 * are left out with a warning each; only input that isn't a customchart config at all is refused.
 */

export type ImportResult =
  { ok: true; config: StudioConfig; warnings: string[] } | { ok: false; error: string };

/** Never throws: a config the checks can't read is refused, not allowed to crash the app. */
export function importConfig(input: unknown, defaults: RuntimeDefaults): ImportResult {
  try {
    return readConfig(input, defaults);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { ok: false, error: `It couldn't be read (${reason}).` };
  }
}

const TOP_LEVEL_KEYS = new Set([
  'version',
  'libVersion',
  'chartKind',
  'chart',
  'panes',
  'series',
  'dataSources',
]);

function readConfig(input: unknown, defaults: RuntimeDefaults): ImportResult {
  if (!isPlainObject(input)) return { ok: false, error: "It isn't a customchart config." };
  const migrated = migrate(input);
  if (!migrated.ok) return migrated;
  const raw = migrated.config;
  if (raw.chartKind !== undefined && raw.chartKind !== 'time') {
    return { ok: false, error: "It's for a kind of chart this version can't show." };
  }
  const warnings: string[] = [];
  for (const key of Object.keys(raw)) {
    if (!TOP_LEVEL_KEYS.has(key)) {
      warnings.push(`"${key}" isn't part of a customchart config, so it was left out.`);
    }
  }
  const dataSources = readSources(raw.dataSources, warnings);
  const chart = readChart(raw.chart, defaults, warnings);
  const panes = readPanes(raw.panes, overlayBaseline(defaults, chart), warnings);
  const series = readSeries(raw.series, dataSources, defaults, warnings);
  const config: StudioConfig = {
    version: CONFIG_VERSION,
    libVersion: LIB_VERSION,
    chartKind: 'time',
    chart,
    panes,
    series,
    dataSources,
  };
  return { ok: true, config: normalizeConfig(defaults, config), warnings };
}

// Structure.

const idSchema = z.string().check(z.regex(ID_PATTERN));
const colorSchema = z.string().check(z.refine(isValidColor));

// Fields that have a sensible default are checked one by one, so a bad one costs only itself.
const binanceSchema = z.object({
  kind: z.literal('binance'),
  symbol: z.optional(z.unknown()),
  interval: z.optional(z.unknown()),
  limit: z.optional(z.unknown()),
  endTime: z.optional(z.unknown()),
});

const derivedSchema = z.object({
  kind: z.literal('derived'),
  from: z.string(),
  transform: z.enum(['closeToLine', 'volumeHistogram']),
  upColor: z.optional(colorSchema),
  downColor: z.optional(colorSchema),
});

const sourceSchema = z.discriminatedUnion('kind', [binanceSchema, derivedSchema]);

const paneSchema = z.object({
  id: idSchema,
  stretchFactor: z.optional(z.unknown()),
  priceScales: z.optional(z.unknown()),
  watermark: z.optional(z.unknown()),
});

const seriesSchema = z.object({
  id: idSchema,
  type: z.enum(SERIES_TYPES),
  paneId: z.optional(z.string()),
  dataSourceId: z.string(),
  options: z.optional(z.unknown()),
  markers: z.optional(z.unknown()),
  markersOptions: z.optional(z.unknown()),
  priceLines: z.optional(z.unknown()),
});

const markerSchema = z.object({
  id: z.optional(z.string()),
  time: z.number().check(z.refine(isValidTime)),
  position: z.enum(MARKER_POSITIONS),
  shape: z.enum(MARKER_SHAPES),
  color: colorSchema,
  text: z.optional(z.string()),
  size: z.optional(z.number().check(z.positive())),
  price: z.optional(z.number()),
});

/** "its type", from the first problem zod found, for the warnings. */
function field(error: { issues: readonly { path: readonly PropertyKey[] }[] }): string {
  const path = error.issues[0]?.path.map(String).join('.') ?? '';
  return path === '' ? 'it' : `its ${path}`;
}

function readSources(value: unknown, warnings: string[]): Record<string, DataSourceConfig> {
  const sources: Record<string, DataSourceConfig> = {};
  if (value !== undefined && !isPlainObject(value)) {
    warnings.push("The data sources aren't an object, so the default one is used.");
  }
  for (const [id, item] of Object.entries(isPlainObject(value) ? value : {})) {
    const parsed = sourceSchema.safeParse(item);
    if (!ID_PATTERN.test(id) || !parsed.success) {
      const why = parsed.success ? 'its id' : field(parsed.error);
      warnings.push(`Data source "${id}" was left out: ${why} isn't valid.`);
      continue;
    }
    const source = parsed.data;
    if (source.kind === 'binance') {
      sources[id] = readBinanceSource(source, `Data source "${id}"`, warnings);
    } else {
      const { upColor, downColor } = source;
      sources[id] = {
        kind: 'derived',
        from: source.from,
        transform: source.transform,
        ...(upColor === undefined ? {} : { upColor }),
        ...(downColor === undefined ? {} : { downColor }),
      };
    }
  }
  const kept: Record<string, DataSourceConfig> = {};
  for (const [id, source] of Object.entries(sources)) {
    if (source.kind === 'binance' || leadsToCandles(sources, id)) kept[id] = source;
    else warnings.push(`Data source "${id}" was left out: it doesn't read from Binance candles.`);
  }
  if (!Object.values(kept).some((source) => source.kind === 'binance')) {
    kept[uniqueId('btcusdt', Object.keys(kept))] = {
      kind: 'binance',
      symbol: 'BTCUSDT',
      ...DEFAULT_DATA_WINDOW,
    };
  }
  return kept;
}

function readBinanceSource(
  source: z.infer<typeof binanceSchema>,
  where: string,
  warnings: string[],
): BinanceSourceConfig {
  const { symbol, interval, limit, endTime } = source;
  if (symbol !== undefined && symbol !== 'BTCUSDT') {
    warnings.push(`${where} shows BTCUSDT instead of ${preview(symbol)}: no other symbol yet.`);
  }
  const knownInterval = BINANCE_INTERVALS.find((item) => item === interval);
  if (interval !== undefined && !knownInterval) {
    warnings.push(`${where}: the interval ${preview(interval)} isn't one Binance has, so it's 1h.`);
  }
  if (limit !== undefined && !isFiniteNumber(limit)) {
    warnings.push(`${where}: the number of candles ${preview(limit)} isn't valid, so it's 500.`);
  }
  const pinned = isFiniteNumber(endTime) && endTime > 0 && endTime <= MAX_TIME * 1000;
  if (endTime !== undefined && !pinned) {
    warnings.push(
      `${where}: the end time ${preview(endTime)} isn't valid, so it shows the latest candles.`,
    );
  }
  return {
    kind: 'binance',
    symbol: 'BTCUSDT',
    interval: knownInterval ?? DEFAULT_DATA_WINDOW.interval,
    limit: isFiniteNumber(limit) ? limit : DEFAULT_DATA_WINDOW.limit,
    ...(pinned ? { endTime } : {}),
  };
}

/** Derived sources must end at a Binance source, without going round in a loop. */
function leadsToCandles(sources: Record<string, DataSourceConfig>, id: string): boolean {
  const seen = new Set([id]);
  let current = sources[id];
  while (current?.kind === 'derived') {
    if (seen.has(current.from)) return false;
    seen.add(current.from);
    current = sources[current.from];
  }
  return current?.kind === 'binance';
}

function readChart(
  value: unknown,
  defaults: RuntimeDefaults,
  warnings: string[],
): ChartOptionsPatch {
  const chart = cleanOptions(value, chartBaseline(defaults), CHART_OPTIONS, 'Chart', warnings);
  for (const scale of CHART_SCALES) {
    const options = chart[scale];
    if (!isPlainObject(options) || !isPlainObject(options.scaleMargins)) continue;
    const margins = { ...defaults.chart[scale].scaleMargins, ...options.scaleMargins };
    if (marginsFit(margins)) continue;
    warnings.push(`Chart option ${scale}.scaleMargins was left out: ${MARGINS_RULE}.`);
    const { scaleMargins: _dropped, ...rest } = options;
    chart[scale] = rest;
  }
  return chart;
}

function readPanes(
  value: unknown,
  overlay: ReturnType<typeof overlayBaseline>,
  warnings: string[],
): PaneConfig[] {
  if (value !== undefined && !Array.isArray(value)) {
    warnings.push("The panes aren't a list, so the chart has one pane.");
  }
  const panes: PaneConfig[] = [];
  (Array.isArray(value) ? (value as unknown[]) : []).forEach((item, index) => {
    const where = `Pane ${String(index + 1)}`;
    const parsed = paneSchema.safeParse(item);
    if (!parsed.success) {
      warnings.push(`${where} was left out: ${field(parsed.error)} isn't valid.`);
      return;
    }
    const { id, stretchFactor, priceScales, watermark } = parsed.data;
    if (panes.some((pane) => pane.id === id)) {
      warnings.push(`${where} was left out: another pane has the id "${id}".`);
      return;
    }
    const pane: PaneConfig = { id };
    if (isFiniteNumber(stretchFactor) && stretchFactor > 0) pane.stretchFactor = stretchFactor;
    else if (stretchFactor !== undefined) {
      warnings.push(
        `${where}: its height ${preview(stretchFactor)} isn't valid, so it has the default.`,
      );
    }
    if (priceScales !== undefined && !isPlainObject(priceScales)) {
      warnings.push(`${where}: its price scales aren't an object, so they were left out.`);
    }
    const scales: NonNullable<PaneConfig['priceScales']> = {};
    for (const [scaleId, options] of Object.entries(
      isPlainObject(priceScales) ? priceScales : {},
    )) {
      const scaleWhere = `${where}, scale "${scaleId}"`;
      if (!ID_PATTERN.test(scaleId)) {
        warnings.push(`${scaleWhere} was left out: its id isn't valid.`);
        continue;
      }
      const cleaned = cleanOptions(options, overlay, OVERLAY_SCALE_OPTIONS, scaleWhere, warnings);
      if (isPlainObject(cleaned.scaleMargins)) {
        const margins = { ...overlay.scaleMargins, ...cleaned.scaleMargins };
        if (!marginsFit(margins)) {
          warnings.push(`${scaleWhere} option scaleMargins was left out: ${MARGINS_RULE}.`);
          delete cleaned.scaleMargins;
        }
      }
      scales[scaleId] = cleaned;
    }
    if (Object.keys(scales).length > 0) pane.priceScales = scales;
    const mark = readWatermark(watermark, `The watermark of pane ${String(index + 1)}`, warnings);
    if (mark) pane.watermark = mark;
    panes.push(pane);
  });
  return panes.length > 0 ? panes : [{ id: 'main' }];
}

function readWatermark(
  value: unknown,
  where: string,
  warnings: string[],
): WatermarkConfig | undefined {
  if (value === undefined) return undefined;
  if (!isPlainObject(value)) {
    warnings.push(`${where} was left out: it isn't an object.`);
    return undefined;
  }
  const { lines, ...rest } = value;
  const options = cleanOptions(rest, WATERMARK_DEFAULTS, WATERMARK_OPTIONS, where, warnings);
  if (lines !== undefined && !Array.isArray(lines)) {
    warnings.push(`${where}: its lines aren't a list, so they were left out.`);
  }
  const kept: PlainObject[] = [];
  (Array.isArray(lines) ? (lines as unknown[]) : []).forEach((line, index) => {
    const lineWhere = `${where}, line ${String(index + 1)}`;
    if (!isPlainObject(line)) {
      warnings.push(`${lineWhere} was left out: it isn't an object.`);
      return;
    }
    kept.push(
      cleanOptions(line, WATERMARK_LINE_DEFAULTS, WATERMARK_LINE_OPTIONS, lineWhere, warnings),
    );
  });
  return { ...options, lines: kept };
}

function readSeries(
  value: unknown,
  sources: Record<string, DataSourceConfig>,
  defaults: RuntimeDefaults,
  warnings: string[],
): SeriesConfig[] {
  if (value !== undefined && !Array.isArray(value)) {
    warnings.push("The series aren't a list, so the chart has none.");
  }
  const result: SeriesConfig[] = [];
  (Array.isArray(value) ? (value as unknown[]) : []).forEach((item, index) => {
    const parsed = seriesSchema.safeParse(item);
    if (!parsed.success) {
      warnings.push(
        `Series ${String(index + 1)} was left out: ${field(parsed.error)} isn't valid.`,
      );
      return;
    }
    const { id, type, paneId, dataSourceId } = parsed.data;
    const where = `Series "${id}"`;
    if (result.some((series) => series.id === id)) {
      warnings.push(`${where} was left out: another series has the same id.`);
      return;
    }
    if (!(dataSourceId in sources)) {
      warnings.push(`${where} was left out: its data source "${dataSourceId}" is missing.`);
      return;
    }
    const options = cleanOptions(
      parsed.data.options,
      defaults.series[type],
      seriesOptionsFor(type),
      where,
      warnings,
      { priceScaleId: (scaleId) => typeof scaleId === 'string' && ID_PATTERN.test(scaleId) },
    );
    const markersOptions = cleanOptions(
      parsed.data.markersOptions,
      MARKERS_OPTIONS_DEFAULTS,
      MARKERS_OPTIONS,
      `${where} markers`,
      warnings,
    );
    result.push({
      id,
      type,
      // A pane id that doesn't exist puts the series in the first pane (see normalizeConfig).
      paneId: paneId ?? '',
      dataSourceId,
      options,
      markers: readMarkers(
        list(parsed.data.markers, `${where}: its markers`, warnings),
        where,
        warnings,
      ),
      ...(Object.keys(markersOptions).length > 0 ? { markersOptions } : {}),
      priceLines: readPriceLines(
        list(parsed.data.priceLines, `${where}: its price lines`, warnings),
        where,
        defaults,
        warnings,
      ),
    });
  });
  return result;
}

/** The items of a list; anything else is left out with a warning. */
function list(value: unknown, what: string, warnings: string[]): readonly unknown[] {
  if (value === undefined) return [];
  if (Array.isArray(value)) return value as unknown[];
  warnings.push(`${what} aren't a list, so they were left out.`);
  return [];
}

function readMarkers(items: readonly unknown[], where: string, warnings: string[]): MarkerConfig[] {
  const markers: MarkerConfig[] = [];
  const ids = new Set<string>();
  items.forEach((item, index) => {
    const label = `${where}, marker ${String(index + 1)}`;
    const parsed = markerSchema.safeParse(item);
    if (!parsed.success) {
      warnings.push(`${label} was left out: ${field(parsed.error)} isn't valid.`);
      return;
    }
    const { id, price, ...fields } = parsed.data;
    if (isPricePosition(fields.position) && price === undefined) {
      warnings.push(`${label} was left out: its position needs a price.`);
      return;
    }
    const markerId =
      id !== undefined && ID_PATTERN.test(id) && !ids.has(id) ? id : nextId('m', ids);
    ids.add(markerId);
    markers.push({
      ...fields,
      ...(price === undefined ? {} : { price }),
      id: markerId,
    } as MarkerConfig);
  });
  return markers;
}

function readPriceLines(
  items: readonly unknown[],
  where: string,
  defaults: RuntimeDefaults,
  warnings: string[],
): PriceLineConfig[] {
  const lines: PriceLineConfig[] = [];
  const ids = new Set<string>();
  items.forEach((item, index) => {
    const label = `${where}, price line ${String(index + 1)}`;
    if (!isPlainObject(item) || !isFiniteNumber(item.price)) {
      warnings.push(`${label} was left out: it has no price.`);
      return;
    }
    const { id, price, ...rest } = item;
    const options = cleanOptions(rest, defaults.priceLine, PRICE_LINE_OPTIONS, label, warnings);
    const lineId =
      typeof id === 'string' && ID_PATTERN.test(id) && !ids.has(id) ? id : nextId('line', ids);
    ids.add(lineId);
    lines.push({ ...options, id: lineId, price: item.price });
  });
  return lines;
}

// Option values.

type Check = (value: unknown) => boolean;

interface OptionRules {
  /** The check for each option path. */
  checks: ReadonlyMap<string, Check>;
  /** Paths of the objects that hold options, such as `layout` or `grid.vertLines`. */
  groups: ReadonlySet<string>;
}

const rulesCache = new WeakMap<readonly OptionMeta[], OptionRules>();

function rulesFor(metas: readonly OptionMeta[]): OptionRules {
  let rules = rulesCache.get(metas);
  if (!rules) {
    const checks = new Map<string, Check>();
    const groups = new Set<string>();
    for (const meta of metas) {
      checks.set(meta.path, (value) => isValidValue(meta.control, value));
      const parts = meta.path.split('.');
      for (let length = 1; length < parts.length; length += 1) {
        groups.add(parts.slice(0, length).join('.'));
      }
    }
    rules = { checks, groups };
    rulesCache.set(metas, rules);
  }
  return rules;
}

/**
 * The options of `value` that differ from `baseline`, keeping only those the registry knows and
 * whose values its controls could have set. Each one left out adds a warning.
 */
function cleanOptions(
  value: unknown,
  baseline: unknown,
  metas: readonly OptionMeta[],
  where: string,
  warnings: string[],
  extra: Readonly<Record<string, Check>> = {},
): PlainObject {
  if (value === undefined) return {};
  if (!isPlainObject(value)) {
    warnings.push(`${where}: the options aren't an object, so they were left out.`);
    return {};
  }
  const changed = diffAgainst(baseline, value);
  const rules = rulesFor(metas);
  const visit = (source: PlainObject, prefix: string): PlainObject => {
    const target: PlainObject = {};
    for (const [key, item] of Object.entries(source)) {
      const path = prefix === '' ? key : `${prefix}.${key}`;
      const check = rules.checks.get(path) ?? extra[path];
      if (check) {
        if (check(item)) target[key] = item;
        else warnings.push(`${where} option ${path} was left out: ${preview(item)} isn't valid.`);
      } else if (rules.groups.has(path)) {
        if (isPlainObject(item)) {
          const child = visit(item, path);
          if (Object.keys(child).length > 0) target[key] = child;
        } else {
          warnings.push(`${where} option ${path} was left out: ${preview(item)} isn't valid.`);
        }
      } else {
        warnings.push(`${where} option ${path} was left out: customchart doesn't set it.`);
      }
    }
    return target;
  };
  return isPlainObject(changed) ? visit(changed, '') : {};
}

function preview(value: unknown): string {
  const text = JSON.stringify(value) as string | undefined;
  if (text === undefined) return String(value);
  return text.length > 40 ? `${text.slice(0, 39)}…` : text;
}

const PRICE_FORMAT_TYPES: readonly unknown[] = ['price', 'volume', 'percent'];
const BACKGROUND_TYPES: readonly unknown[] = [ColorType.Solid, ColorType.VerticalGradient];

/** Whether a control of this kind could have set the value. */
export function isValidValue(control: ControlSpec, value: unknown): boolean {
  switch (control.kind) {
    case 'color':
      return typeof value === 'string' && isValidColor(value);
    case 'toggle':
      return typeof value === 'boolean';
    case 'enum':
      return enumMembers(control.enum).some((member) => member.value === value);
    case 'select':
      return control.options.some((option) => option === value);
    case 'number':
      return isFiniteNumber(value);
    case 'text':
      return typeof value === 'string' && (control.validate !== 'locale' || isValidLocale(value));
    case 'background':
      return everyField(value, {
        type: (type) => BACKGROUND_TYPES.includes(type),
        color: isColor,
        topColor: isColor,
        bottomColor: isColor,
      });
    case 'priceFormat':
      return everyField(value, {
        type: (type) => PRICE_FORMAT_TYPES.includes(type),
        precision: isFiniteNumber,
        minMove: isFiniteNumber,
      });
    case 'priceFormatter':
      return normalizePriceFormatter(value) !== undefined;
    case 'timeFormatter':
      return normalizeTimeFormatter(value) !== undefined;
  }
}

function isColor(value: unknown): boolean {
  return typeof value === 'string' && isValidColor(value);
}

/** An object whose every key has a check, and passes it. */
function everyField(value: unknown, checks: Readonly<Record<string, Check>>): boolean {
  return (
    isPlainObject(value) &&
    Object.entries(value).every(([key, item]) => checks[key]?.(item) === true)
  );
}
