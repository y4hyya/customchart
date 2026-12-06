import { BookOpen, RotateCcw } from 'lucide-react';
import { Tooltip } from 'radix-ui';
import type { ReactNode } from 'react';

import type { OptionMeta } from '../../registry/types.ts';

/** An indented row under an option (background colors, price format details, series fields). */
export function SubRow(props: {
  id: string;
  label: string;
  modified: boolean;
  children: ReactNode;
  /** The tag of the code lines that show this value (see src/state/codeTags.ts). */
  codeTag?: string;
  /** Shown as a reset button when set and the value is modified. */
  onReset?: () => void;
}) {
  return (
    <div className="flex h-9 items-center gap-1.5 pl-3" data-code-tag={props.codeTag}>
      <span
        aria-hidden
        className={`size-1.5 shrink-0 rounded-full ${props.modified ? 'bg-app-accent' : ''}`}
      />
      <label htmlFor={props.id} className="min-w-0 flex-1 truncate text-[12.5px] text-app-muted">
        {props.label}
      </label>
      <div className="flex w-[148px] shrink-0 justify-end">{props.children}</div>
      {props.onReset ? (
        <ResetButton label={props.label} modified={props.modified} onReset={props.onReset} />
      ) : (
        <span className="w-[22px] shrink-0" />
      )}
    </div>
  );
}

export function ResetButton(props: { label: string; modified: boolean; onReset: () => void }) {
  return (
    <button
      type="button"
      onClick={props.onReset}
      disabled={!props.modified}
      aria-label={`Reset ${props.label}`}
      title="Reset to default"
      className="shrink-0 rounded p-1 text-app-muted hover:bg-app-subtle hover:text-app-text disabled:invisible"
    >
      <RotateCcw className="size-3.5" aria-hidden />
    </button>
  );
}

export interface OptionRowProps {
  meta: OptionMeta;
  /** The option's full path, for `data-option-path`. */
  path: string;
  /** The tag of the code lines that show the option (see src/state/codeTags.ts). */
  codeTag: string;
  labelFor?: string;
  describedBy?: string;
  modified: boolean;
  defaultText: string;
  onReset: () => void;
  children: ReactNode;
  below?: ReactNode;
}

export function OptionRow({
  meta,
  path,
  codeTag,
  labelFor,
  describedBy,
  modified,
  defaultText,
  onReset,
  children,
  below,
}: OptionRowProps) {
  const [control, ...rest] = Array.isArray(children) ? (children as ReactNode[]) : [children];
  return (
    <div className="group/row" data-option-path={path}>
      <div className="flex h-9 items-center gap-1.5" data-code-tag={codeTag}>
        <span
          aria-hidden
          title={modified ? 'Modified' : undefined}
          className={`size-1.5 shrink-0 rounded-full ${modified ? 'bg-app-accent' : ''}`}
        />
        {/* The docs link shows on hover over the end of the label slot, so it takes no width. */}
        <div className="relative flex min-w-0 flex-1 items-center">
          <Tooltip.Root>
            <Tooltip.Trigger asChild>
              <label htmlFor={labelFor} className="truncate text-[13px]">
                {meta.label}
              </label>
            </Tooltip.Trigger>
            <Tooltip.Portal>
              <Tooltip.Content
                side="right"
                align="start"
                sideOffset={12}
                collisionPadding={8}
                className="z-50 max-w-72 rounded-md border border-app-border bg-app-panel px-3 py-2 text-xs leading-relaxed text-app-text shadow-lg"
              >
                <p className="whitespace-pre-line">{meta.description}</p>
                <p className="mt-1.5 text-app-muted">
                  Default: <code className="font-mono text-app-text">{defaultText}</code>
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-app-muted">{meta.path}</p>
              </Tooltip.Content>
            </Tooltip.Portal>
          </Tooltip.Root>
          <a
            href={meta.docsUrl}
            target="_blank"
            rel="noreferrer"
            aria-label={`${meta.label}: API docs`}
            title="Open the API docs"
            className="absolute right-0 rounded bg-app-panel p-0.5 text-app-muted opacity-0 transition-opacity group-hover/row:opacity-100 hover:text-app-text focus-visible:opacity-100"
          >
            <BookOpen className="size-3" aria-hidden />
          </a>
        </div>
        <div className="flex w-[148px] shrink-0 justify-end">{control}</div>
        <ResetButton
          label={`${meta.group ? `${meta.group} ` : ''}${meta.label}`}
          modified={modified}
          onReset={onReset}
        />
      </div>
      {describedBy && (
        <span id={describedBy} className="sr-only">
          {meta.description}
        </span>
      )}
      {rest}
      {below}
    </div>
  );
}
