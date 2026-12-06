import { isPlainObject, type PlainObject } from '../../config/paths.ts';
import type { ChartPlan, SeriesPlan } from '../../config/plan.ts';
import { isOverlayScaleId } from '../../config/scales.ts';
import { CodeWriter, type CodeLine } from '../lines.ts';

/**
 * Just the options, for people who already have their own setup: the chart options, then each
 * series with its type, pane index (when not the main pane), options, overlay scale options,
 * price lines and markers, then the panes (height, watermark) and the formatter presets (as data:
 * JSON can't hold functions). Enums are their numeric values, as JSON has no names for them.
 * Printed like `JSON.stringify(value, null, 2)`, with each line tagged by the options it shows.
 */
export function generateJson(plan: ChartPlan): CodeLine[] {
  const writer = new CodeWriter();
  const entries: [string, unknown, string][] = [['chart', plan.chart, 'chart']];
  const configured = new Set<string>();
  // Pane by pane, like the code targets: adding them in this order puts each in its pane.
  const ordered = [...plan.series].sort((a, b) => a.paneIndex - b.paneIndex);
  const series = ordered.map((item) => {
    const result: PlainObject = { type: item.type };
    if (item.paneIndex > 0) result.pane = item.paneIndex;
    result.options = item.options;
    const scaleId = item.options.priceScaleId;
    const pane = plan.panes[item.paneIndex];
    const override = isOverlayScaleId(scaleId) ? pane?.priceScales?.[scaleId] : undefined;
    const key = `${String(item.paneIndex)}/${scaleId ?? ''}`;
    if (pane && scaleId && override && !configured.has(key)) {
      configured.add(key);
      result.priceScale = override;
    }
    if (item.priceLines.length > 0) result.priceLines = item.priceLines;
    if (item.markers.length > 0) {
      result.markers = item.markers;
      if (item.markersOptions) result.markersOptions = item.markersOptions;
    }
    return result;
  });
  entries.push(['series', series, 'series']);
  if (plan.panes.some((pane) => pane.stretchFactor !== undefined || pane.watermark)) {
    const panes = plan.panes.map((pane) => ({
      ...(pane.stretchFactor === undefined ? {} : { stretchFactor: pane.stretchFactor }),
      ...(pane.watermark ? { watermark: pane.watermark } : {}),
    }));
    entries.push(['panes', panes, 'panes']);
  }
  const { price, time } = plan.formatters;
  if (price || time) {
    const formatters = {
      ...(price ? { price: price.spec } : {}),
      ...(time ? { time: time.spec } : {}),
    };
    entries.push(['formatters', formatters, 'formatters']);
  }

  writer.line('{');
  writer.indented(() => {
    for (const [index, [key, value, tag]] of entries.entries()) {
      writeEntry(writer, key, value, tagFor(plan, ordered, tag), index === entries.length - 1);
    }
  });
  writer.line('}');
  return writer.toLines();
}

/** Maps a JSON path (e.g. `series.1.options.color`) to the tag the rest of the app uses. */
type Tagger = (path: readonly (string | number)[]) => string[];

function tagFor(plan: ChartPlan, ordered: readonly SeriesPlan[], root: string): Tagger {
  return (path) => {
    if (root === 'chart') return [['chart', ...path].join('.')];
    const [index, field, ...rest] = path;
    if (root === 'formatters') {
      if (index === undefined) return [];
      return [
        index === 'price'
          ? 'chart.localization.priceFormatter'
          : 'chart.localization.timeFormatter',
      ];
    }
    if (root === 'panes') {
      const pane = plan.panes[Number(index)];
      if (!pane || field === undefined) return [];
      return [['panes', pane.id, field, ...rest].join('.')];
    }
    const series = ordered[Number(index)];
    if (!series) return [];
    if (field === 'options') return [['series', series.id, 'options', ...rest].join('.')];
    if (field === 'pane') return [`series.${series.id}.paneId`];
    if (field === 'priceLines' || field === 'markers') {
      const [item, ...keys] = rest;
      if (item === undefined) return [`series.${series.id}.${field}`];
      const ids = field === 'priceLines' ? series.priceLineIds : series.markerIds;
      const id = ids[Number(item)] ?? String(item);
      return [['series', series.id, field, id, ...(field === 'priceLines' ? keys : [])].join('.')];
    }
    if (field === 'markersOptions') {
      return [['series', series.id, 'markersOptions', ...rest].join('.')];
    }
    if (field === 'priceScale') {
      const pane = plan.panes[series.paneIndex];
      const scale = series.options.priceScaleId ?? '';
      return pane ? [['panes', pane.id, 'priceScales', scale, ...rest].join('.')] : [];
    }
    return [`series.${series.id}`];
  };
}

function writeEntry(
  writer: CodeWriter,
  key: string | undefined,
  value: unknown,
  tag: Tagger,
  last: boolean,
  path: readonly (string | number)[] = [],
): void {
  const prefix = key === undefined ? '' : `${JSON.stringify(key)}: `;
  const comma = last ? '' : ',';
  const tags = tag(path);
  if (Array.isArray(value) || isPlainObject(value)) {
    const items: [string | undefined, unknown][] = Array.isArray(value)
      ? value.map((item) => [undefined, item])
      : Object.entries(value).filter(([, item]) => item !== undefined);
    const [open, close] = Array.isArray(value) ? ['[', ']'] : ['{', '}'];
    if (items.length === 0) {
      writer.line(`${prefix}${open}${close}${comma}`, tags);
      return;
    }
    writer.line(`${prefix}${open}`, tags);
    writer.indented(() => {
      for (const [index, [childKey, item]] of items.entries()) {
        writeEntry(writer, childKey, item, tag, index === items.length - 1, [
          ...path,
          childKey ?? index,
        ]);
      }
    });
    writer.line(`${close}${comma}`, tags);
    return;
  }
  writer.line(`${prefix}${JSON.stringify(value)}${comma}`, tags);
}
