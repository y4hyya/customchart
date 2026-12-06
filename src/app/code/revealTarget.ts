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
  if (root === 'series') {
    if (field === 'markers' || field === 'markersOptions' || field === 'priceLines') {
      return { section: 'annotations' };
    }
    return series((item) => item.id === id);
  }
  if (root === 'dataSources') {
    // The candle window is in the Data section; volume colors are on the volume series' card.
    if (id !== undefined && config.dataSources[id]?.kind === 'binance') return { section: 'data' };
    return series((item) => item.dataSourceId === id);
  }
  if (root === 'panes' && field === 'priceScales') {
    return series((item) => item.paneId === id && item.options.priceScaleId === scaleId);
  }
  if (root === 'panes' && field === 'watermark') return { section: 'watermark' };
  if (root === 'panes') return { section: 'series' };
  return undefined;
}
