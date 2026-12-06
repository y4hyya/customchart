import type { OptionScope } from './scopes.ts';

/**
 * Code lines are tagged with the options they show (see src/codegen): `chart.<path>`,
 * `series.<id>.options.<path>`, `panes.<id>.priceScales.<scale>.<path>`, the annotations
 * (`series.<id>.markers.<markerId>`, `series.<id>.markersOptions.<key>`,
 * `series.<id>.priceLines.<lineId>.<key>`, `panes.<id>.watermark.<path>`), the data window
 * (`dataSources.<id>.<field>`), and a few others such as `series.<id>` for the lines that create a
 * series. Controls carry the same tags, so hovering either side can find the other.
 */
export function optionTag(scope: OptionScope, path: string): string {
  switch (scope.kind) {
    case 'chart':
      return `chart.${path}`;
    case 'series':
      return `series.${scope.seriesId}.options.${path}`;
    case 'priceScale':
      return `panes.${scope.paneId}.priceScales.${scope.scaleId}.${path}`;
    case 'priceLine':
      return `series.${scope.seriesId}.priceLines.${scope.lineId}.${path}`;
    case 'markers':
      return `series.${scope.seriesId}.markersOptions.${path}`;
    case 'watermark':
      return `panes.${scope.paneId}.watermark.${path}`;
    case 'watermarkLine':
      return `panes.${scope.paneId}.watermark.lines.${String(scope.index)}.${path}`;
  }
}

/** Whether a line tagged `lineTag` shows the option tagged `tag`, or part of it. */
export function lineShows(lineTag: string, tag: string): boolean {
  return lineTag === tag || lineTag.startsWith(`${tag}.`);
}

/** `tag`, then each tag that contains it: `a.b.c`, `a.b`, `a`. */
export function tagAndParents(tag: string): string[] {
  const parts = tag.split('.');
  return parts.map((_, index) => parts.slice(0, parts.length - index).join('.'));
}
