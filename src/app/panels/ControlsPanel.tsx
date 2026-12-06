import { CHART_OPTIONS, optionsBySection } from '../../registry/chart.ts';
import { OptionControl } from '../../ui/controls/OptionControl.tsx';

const SECTIONS = optionsBySection(CHART_OPTIONS);

export function ControlsPanel() {
  return (
    <aside
      aria-label="Chart options"
      className="flex min-h-0 flex-col border-r border-app-border bg-app-panel"
    >
      <div className="flex h-10 shrink-0 items-center border-b border-app-border px-4 text-xs font-medium text-app-muted">
        Options
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
        {SECTIONS.map(([section, options]) => (
          <section key={section} aria-labelledby={`section-${section}`} className="py-2">
            <h2
              id={`section-${section}`}
              className="px-1 pb-1 text-[11px] font-semibold tracking-wide text-app-muted uppercase"
            >
              {section}
            </h2>
            {options.map((meta) => (
              <OptionControl key={meta.path} meta={meta} />
            ))}
          </section>
        ))}
      </div>
    </aside>
  );
}
