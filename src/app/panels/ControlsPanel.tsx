import { ChevronRight, RotateCcw, Search, X } from 'lucide-react';
import { Accordion } from 'radix-ui';
import { useCallback, useRef, useState, type ReactNode } from 'react';

import { getPath } from '../../config/paths.ts';
import { optionsBySection, SECTIONS, type SectionOptions } from '../../registry/index.ts';
import { useServices, useStudio } from '../../state/context.tsx';
import { OptionControl } from '../../ui/controls/OptionControl.tsx';
import { useControlsSync } from '../code/useControlsSync.ts';
import {
  chartModifiedCount,
  isFiltering,
  seriesModifiedCount,
  seriesSectionMatches,
  visibleChartOptions,
} from './optionFilter.ts';
import { SeriesSection } from './SeriesSection.tsx';

const SERIES_TITLE = SECTIONS[0].title;

export function ControlsPanel() {
  const { studio } = useServices();
  const config = useStudio((state) => state.config);
  const [query, setQuery] = useState('');
  const [modifiedOnly, setModifiedOnly] = useState(false);
  const [open, setOpen] = useState<string[]>(['series', 'layout']);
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
  const sections = optionsBySection(visibleChartOptions(config.chart, filter));
  const showSeries = seriesSectionMatches(config, filter);
  const seriesModified = seriesModifiedCount(config);
  const modifiedCount = chartModifiedCount(config.chart) + seriesModified;
  const allOpen = [...(showSeries ? ['series'] : []), ...sections.map((section) => section.id)];

  return (
    <aside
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
            disabled={modifiedCount === 0}
            onClick={() => {
              studio.getState().resetAll();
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
          value={filtering ? allOpen : open}
          onValueChange={(value) => {
            if (!filtering) setOpen(value);
          }}
        >
          {showSeries && (
            <Section
              id="series"
              title={SERIES_TITLE}
              modified={seriesModified}
              onReset={() => {
                studio.getState().resetSeriesAndPanes();
              }}
            >
              <SeriesSection filter={filter} />
            </Section>
          )}
          {sections.map((section) => (
            <ChartSection key={section.id} section={section} />
          ))}
        </Accordion.Root>
        {!showSeries && sections.length === 0 && (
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
  onReset: () => void;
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
        {props.modified > 0 && (
          <button
            type="button"
            onClick={props.onReset}
            aria-label={`Reset ${props.title}`}
            className="rounded px-1.5 py-0.5 text-[11.5px] text-app-muted hover:bg-app-subtle hover:text-app-text"
          >
            Reset
          </button>
        )}
      </Accordion.Header>
      <Accordion.Content className="pb-2">{props.children}</Accordion.Content>
    </Accordion.Item>
  );
}
