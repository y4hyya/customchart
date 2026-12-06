import { ChevronRight, RotateCcw, Search, X } from 'lucide-react';
import { Accordion } from 'radix-ui';
import { useCallback, useRef, useState, type ReactNode } from 'react';

import { DEFAULT_DATA_WINDOW } from '../../config/initialConfig.ts';
import { getPath } from '../../config/paths.ts';
import { optionsBySection, SECTIONS, type SectionOptions } from '../../registry/index.ts';
import { useServices, useStudio } from '../../state/context.tsx';
import { OptionControl } from '../../ui/controls/OptionControl.tsx';
import { useControlsSync } from '../code/useControlsSync.ts';
import { AnnotationsSection } from './AnnotationsSection.tsx';
import { DataSection } from './DataSection.tsx';
import { PANEL_IDS } from './layout.ts';
import { PresetsSection } from './PresetsSection.tsx';
import {
  annotationCount,
  binanceSources,
  chartModifiedCount,
  customSectionMatches,
  dataModifiedCount,
  isFiltering,
  seriesModifiedCount,
  seriesSectionMatches,
  visibleChartOptions,
  watermarkCount,
} from './optionFilter.ts';
import { SeriesSection } from './SeriesSection.tsx';
import { WatermarkSection } from './WatermarkSection.tsx';

export function ControlsPanel({ hidden = false }: { hidden?: boolean }) {
  const { studio } = useServices();
  const config = useStudio((state) => state.config);
  const [query, setQuery] = useState('');
  const [modifiedOnly, setModifiedOnly] = useState(false);
  const [open, setOpen] = useState<string[]>(['presets', 'series', 'layout']);
  const scroller = useRef<HTMLDivElement>(null);
  const openSection = useCallback((id: string) => {
    setOpen((current) => (current.includes(id) ? current : [...current, id]));
  }, []);
  const clearFilter = useCallback(() => {
    setQuery('');
    setModifiedOnly(false);
  }, []);
  useControlsSync(scroller, { openSection, clearFilter });

  const filter = { query, modifiedOnly };
  const filtering = isFiltering(filter);
  const chartSections = new Map(
    optionsBySection(visibleChartOptions(config.chart, filter)).map((section) => [
      section.id,
      section,
    ]),
  );
  const seriesModified = seriesModifiedCount(config);
  const dataModified = dataModifiedCount(config);
  const annotations = annotationCount(config);
  const watermarks = watermarkCount(config);
  const optionsModified = chartModifiedCount(config.chart) + seriesModified;
  const modifiedCount = optionsModified + dataModified + annotations + watermarks;
  const actions = studio.getState();

  const sections: ReactNode[] = [];
  const shown: string[] = [];
  for (const { id, title } of SECTIONS) {
    let section: ReactNode = null;
    switch (id) {
      case 'presets':
        if (customSectionMatches(id, filter, 0)) {
          section = (
            <Section key={id} id={id} title={title} modified={0}>
              <PresetsSection />
            </Section>
          );
        }
        break;
      case 'data':
        if (customSectionMatches(id, filter, dataModified)) {
          section = (
            <Section
              key={id}
              id={id}
              title={title}
              modified={dataModified}
              onReset={() => {
                for (const [sourceId] of binanceSources(config)) {
                  actions.setDataWindow(sourceId, { ...DEFAULT_DATA_WINDOW, endTime: undefined });
                }
              }}
            >
              <DataSection />
            </Section>
          );
        }
        break;
      case 'series':
        if (seriesSectionMatches(config, filter)) {
          section = (
            <Section
              key={id}
              id={id}
              title={title}
              modified={seriesModified}
              onReset={actions.resetSeriesAndPanes}
            >
              <SeriesSection filter={filter} />
            </Section>
          );
        }
        break;
      case 'annotations':
        if (customSectionMatches(id, filter, annotations)) {
          section = (
            <Section
              key={id}
              id={id}
              title={title}
              modified={annotations}
              resetLabel="Remove all"
              onReset={actions.clearAnnotations}
            >
              <AnnotationsSection />
            </Section>
          );
        }
        break;
      case 'watermark':
        if (customSectionMatches(id, filter, watermarks)) {
          section = (
            <Section
              key={id}
              id={id}
              title={title}
              modified={watermarks}
              resetLabel="Remove all"
              onReset={actions.clearWatermarks}
            >
              <WatermarkSection />
            </Section>
          );
        }
        break;
      default: {
        const options = chartSections.get(id);
        if (options) section = <ChartSection key={id} section={options} />;
      }
    }
    if (section) {
      sections.push(section);
      shown.push(id);
    }
  }

  return (
    <aside
      id={PANEL_IDS.controls}
      hidden={hidden}
      aria-label="Chart options"
      className="flex min-h-0 flex-col border-r border-app-border bg-app-panel"
    >
      <div className="flex shrink-0 flex-col gap-2 border-b border-app-border px-3 py-2.5">
        <div className="flex h-8 items-center gap-2 rounded-md border border-app-border bg-app-subtle px-2 focus-within:border-app-accent">
          <Search className="size-3.5 shrink-0 text-app-muted" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
            placeholder="Search options (e.g. border)"
            aria-label="Search options"
            className="h-full min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-app-muted [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQuery('');
              }}
              className="rounded p-0.5 text-app-muted hover:text-app-text"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          )}
        </div>
        <div className="flex items-center justify-between text-xs">
          <label className="flex cursor-pointer items-center gap-1.5 text-app-muted select-none">
            <input
              type="checkbox"
              checked={modifiedOnly}
              onChange={(event) => {
                setModifiedOnly(event.target.checked);
              }}
              className="accent-app-accent"
            />
            Modified only{modifiedCount > 0 ? ` (${String(modifiedCount)})` : ''}
          </label>
          <button
            type="button"
            disabled={optionsModified === 0}
            title="Every option back to its default. Series, data and annotations stay."
            onClick={() => {
              actions.resetAll();
            }}
            className="flex items-center gap-1 rounded px-1.5 py-0.5 text-app-muted hover:bg-app-subtle hover:text-app-text disabled:opacity-40 disabled:hover:bg-transparent"
          >
            <RotateCcw className="size-3" aria-hidden />
            Reset all
          </button>
        </div>
      </div>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-3 pb-6">
        <Accordion.Root
          type="multiple"
          value={filtering ? shown : open}
          onValueChange={(value) => {
            if (!filtering) setOpen(value);
          }}
        >
          {sections}
        </Accordion.Root>
        {sections.length === 0 && (
          <p className="px-1 py-6 text-center text-[13px] text-app-muted">
            {modifiedOnly && !query ? 'Nothing is modified yet.' : 'No options match your search.'}
          </p>
        )}
      </div>
    </aside>
  );
}

function ChartSection({ section }: { section: SectionOptions }) {
  const { studio } = useServices();
  const chart = useStudio((state) => state.config.chart);
  const modified = section.options.filter((option) => getPath(chart, option.path) !== undefined);
  return (
    <Section
      id={section.id}
      title={section.title}
      modified={modified.length}
      onReset={() => {
        studio.getState().resetChartOptions(modified.map((option) => option.path));
      }}
    >
      {section.options.map((option, index) => {
        const previous = section.options[index - 1];
        const startsGroup = option.group !== undefined && option.group !== previous?.group;
        return (
          <div key={option.path}>
            {startsGroup && (
              <h3 className="pt-2 pb-0.5 pl-3 text-[11px] font-medium tracking-wide text-app-muted uppercase">
                {option.group}
              </h3>
            )}
            <OptionControl meta={option} />
          </div>
        );
      })}
    </Section>
  );
}

function Section(props: {
  id: string;
  title: string;
  modified: number;
  /** Sections without one have nothing to reset (Presets). */
  onReset?: () => void;
  /** The reset button's text, for sections whose reset removes things. */
  resetLabel?: string;
  children: ReactNode;
}) {
  return (
    <Accordion.Item value={props.id} className="border-b border-app-border last:border-b-0">
      <Accordion.Header className="flex items-center gap-1">
        <Accordion.Trigger className="group flex h-10 flex-1 items-center gap-1.5 text-left text-[13px] font-semibold">
          <ChevronRight
            className="size-3.5 text-app-muted transition-transform group-data-[state=open]:rotate-90"
            aria-hidden
          />
          {props.title}
          {props.modified > 0 && (
            <span className="rounded-full bg-app-accent/15 px-1.5 text-[10.5px] font-medium text-app-accent">
              {props.modified}
            </span>
          )}
        </Accordion.Trigger>
        {props.modified > 0 && props.onReset && (
          <button
            type="button"
            onClick={props.onReset}
            aria-label={`${props.resetLabel ?? 'Reset'} ${props.title}`}
            className="rounded px-1.5 py-0.5 text-[11.5px] text-app-muted hover:bg-app-subtle hover:text-app-text"
          >
            {props.resetLabel ?? 'Reset'}
          </button>
        )}
      </Accordion.Header>
      <Accordion.Content className="pb-2">{props.children}</Accordion.Content>
    </Accordion.Item>
  );
}
