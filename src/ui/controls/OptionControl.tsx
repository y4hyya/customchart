import { BookOpen, RotateCcw } from 'lucide-react';
import { useId } from 'react';

import { getPath } from '../../config/paths.ts';
import type { OptionMeta } from '../../registry/chart.ts';
import { enumMemberName } from '../../registry/enums.ts';
import { useServices, useStudio } from '../../state/context.tsx';
import { ColorControl } from './ColorControl.tsx';
import { EnumControl } from './EnumControl.tsx';

/** One chart option: label, docs link, modified dot, the control itself and a reset button. */
export function OptionControl({ meta }: { meta: OptionMeta }) {
  const { defaults, studio } = useServices();
  const value = useStudio((state) => getPath(state.config.chart, meta.path));
  const defaultValue = getPath(defaults.chart, meta.path);
  const modified = value !== undefined;
  const current = value ?? defaultValue;
  const id = useId();
  const { setChartOption, resetChartOption } = studio.getState();
  const onChange = (next: unknown) => {
    setChartOption(meta.path, next);
  };

  return (
    <div className="group/row flex h-9 items-center gap-1.5" data-option-path={meta.path}>
      <span
        aria-hidden
        title={modified ? 'Modified' : undefined}
        className={`size-1.5 shrink-0 rounded-full ${modified ? 'bg-app-accent' : ''}`}
      />
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <label
          htmlFor={id}
          title={`${meta.description}\nDefault: ${formatDefault(meta, defaultValue)}\n${meta.path}`}
          className="truncate text-[13px]"
        >
          {meta.label}
        </label>
        <a
          href={meta.docsUrl}
          target="_blank"
          rel="noreferrer"
          aria-label={`${meta.label}: API docs`}
          title="Open the API docs"
          className="shrink-0 rounded p-0.5 text-app-muted opacity-0 transition-opacity group-hover/row:opacity-100 hover:text-app-text focus-visible:opacity-100"
        >
          <BookOpen className="size-3" aria-hidden />
        </a>
      </div>
      <div className="w-[148px] shrink-0">
        {meta.control.kind === 'color' ? (
          <ColorControl id={id} label={meta.label} value={String(current)} onChange={onChange} />
        ) : (
          <EnumControl id={id} enumRef={meta.control.enum} value={current} onChange={onChange} />
        )}
      </div>
      <button
        type="button"
        onClick={() => {
          resetChartOption(meta.path);
        }}
        disabled={!modified}
        aria-label={`Reset ${meta.label}`}
        title="Reset to default"
        className="shrink-0 rounded p-1 text-app-muted hover:bg-app-subtle hover:text-app-text disabled:invisible"
      >
        <RotateCcw className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}

function formatDefault(meta: OptionMeta, value: unknown): string {
  if (meta.control.kind === 'enum') {
    const name = enumMemberName(meta.control.enum, value);
    if (name) return `${meta.control.enum}.${name}`;
  }
  return typeof value === 'string' ? `'${value}'` : String(value);
}
