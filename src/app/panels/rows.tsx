import type { ReactNode } from 'react';

import { ResetButton } from '../../ui/controls/OptionRow.tsx';

/** A label and a control, aligned with the option rows. */
export function FieldRow(props: {
  id: string;
  label: string;
  modified?: boolean;
  /** The tag of the code lines that show this field (see src/state/codeTags.ts). */
  codeTag?: string;
  /** Shown as a reset button, enabled while the field is modified. */
  onReset?: () => void;
  /** A wider control (date and time inputs). */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex h-9 items-center gap-1.5" data-code-tag={props.codeTag}>
      <span
        aria-hidden
        className={`size-1.5 shrink-0 rounded-full ${props.modified ? 'bg-app-accent' : ''}`}
      />
      <label htmlFor={props.id} className="min-w-0 flex-1 truncate text-[13px]">
        {props.label}
      </label>
      <div className={`flex shrink-0 justify-end ${props.wide ? 'w-[184px]' : 'w-[148px]'}`}>
        {props.children}
      </div>
      {props.onReset ? (
        <ResetButton
          label={props.label}
          modified={props.modified === true}
          onReset={props.onReset}
        />
      ) : (
        <span className="w-[22px] shrink-0" />
      )}
    </div>
  );
}

export function GroupHeading({ children }: { children: ReactNode }) {
  return (
    <h4 className="pt-2 pb-0.5 pl-3 text-[11px] font-medium tracking-wide text-app-muted uppercase">
      {children}
    </h4>
  );
}

/** A small icon button with an accessible name, for list actions. */
export function IconButton(props: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={props.label}
      title={props.label}
      disabled={props.disabled}
      onClick={props.onClick}
      className="shrink-0 rounded p-1 text-app-muted hover:bg-app-subtle hover:text-app-text disabled:opacity-40 disabled:hover:bg-transparent"
    >
      {props.children}
    </button>
  );
}

/** A short explanation under a group of rows, optionally with one action. */
export function Note(props: {
  children: ReactNode;
  tone?: 'muted' | 'warning';
  action?: { label: string; onClick: () => void };
}) {
  const tone = props.tone === 'warning' ? 'text-amber-700 dark:text-amber-400' : 'text-app-muted';
  return (
    <p className={`py-1 pr-1 pl-3 text-[11.5px] leading-snug ${tone}`}>
      {props.children}
      {props.action && (
        <>
          {' '}
          <button
            type="button"
            onClick={props.action.onClick}
            className="font-medium text-app-accent underline-offset-2 hover:underline"
          >
            {props.action.label}
          </button>
        </>
      )}
    </p>
  );
}
