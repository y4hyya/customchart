import type { StudioConfig } from '../../config/types.ts';
import { CHART_OPTIONS, type SectionId } from '../../registry/index.ts';

export interface RevealTarget {
  /** The controls section to open. */
  section: SectionId;
  /** The series card to open, when the control is inside one. */
  seriesId?: string;
}

/** Where the control for a code tag lives (see src/state/codeTags.ts for the tags). */
export function revealTarget(config: StudioConfig, tag: string): RevealTarget | undefined {
  const [root, id, field, scaleId] = tag.split('.');
  if (root === 'chart') {
    const path = tag.slice('chart.'.length);
    const meta = CHART_OPTIONS.find(
      (option) => path === option.path || path.startsWith(`${option.path}.`),
    );
    return meta ? { section: meta.section } : undefined;
  }
  const series = (find: (item: StudioConfig['series'][number]) => boolean) => {
    const found = config.series.find(find);
    return found
      ? { section: 'series' as const, seriesId: found.id }
      : { section: 'series' as const };
  };
  if (root === 'series') return series((item) => item.id === id);
  if (root === 'dataSources') return series((item) => item.dataSourceId === id);
  if (root === 'panes' && field === 'priceScales') {
    return series((item) => item.paneId === id && item.options.priceScaleId === scaleId);
  }
  if (root === 'panes') return { section: 'series' };
  return undefined;
}
