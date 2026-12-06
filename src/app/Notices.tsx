import { CircleAlert, CircleCheck, CircleX, Info, X } from 'lucide-react';
import { useEffect } from 'react';

import { useServices, useUi } from '../state/context.tsx';
import type { Notice } from '../state/uiStore.ts';

/** Lines of details shown before "N more". */
const SHOWN_DETAILS = 4;

const ICONS = {
  success: CircleCheck,
  info: Info,
  warning: CircleAlert,
  error: CircleX,
} as const;

const TONES = {
  success: 'text-emerald-600 dark:text-emerald-400',
  info: 'text-app-muted',
  warning: 'text-amber-600 dark:text-amber-400',
  error: 'text-app-danger',
} as const;

/** Messages in the bottom corner: imports, shared links, saved charts. */
export function Notices() {
  const notices = useUi((state) => state.notices);
  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      role="region"
      className="pointer-events-none fixed right-4 bottom-10 z-50 flex w-[380px] max-w-[calc(100vw-2rem)] flex-col gap-2"
    >
      {notices.map((notice) => (
        <NoticeCard key={notice.id} notice={notice} />
      ))}
    </div>
  );
}

function NoticeCard({ notice }: { notice: Notice }) {
  const { ui } = useServices();
  const { id, timeout } = notice;
  useEffect(() => {
    if (timeout === undefined) return;
    const timer = setTimeout(() => {
      ui.getState().dismiss(id);
    }, timeout);
    return () => {
      clearTimeout(timer);
    };
  }, [id, timeout, ui]);

  const Icon = ICONS[notice.tone];
  const details = notice.details ?? [];
  const shown = details.slice(0, SHOWN_DETAILS);
  const rest = details.slice(SHOWN_DETAILS);
  return (
    <div
      data-testid="notice"
      data-tone={notice.tone}
      className="pointer-events-auto rounded-md border border-app-border bg-app-panel p-3 text-[13px] text-app-text shadow-lg"
    >
      <div className="flex items-start gap-2">
        <Icon className={`mt-px size-4 shrink-0 ${TONES[notice.tone]}`} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-medium">{notice.title}</p>
          {shown.length > 0 && <DetailList lines={shown} />}
          {rest.length > 0 && (
            <details className="mt-1 text-[12px] text-app-muted">
              <summary className="cursor-pointer select-none hover:text-app-text">
                {rest.length} more
              </summary>
              <DetailList lines={rest} />
            </details>
          )}
          {notice.action && (
            <button
              type="button"
              onClick={() => {
                notice.action?.run();
                ui.getState().dismiss(id);
              }}
              className="mt-1.5 text-[12.5px] font-medium text-app-accent hover:underline"
            >
              {notice.action.label}
            </button>
          )}
        </div>
        <button
          type="button"
          aria-label="Dismiss"
          onClick={() => {
            ui.getState().dismiss(id);
          }}
          className="-m-1 rounded p-1 text-app-muted hover:bg-app-subtle hover:text-app-text"
        >
          <X className="size-3.5" aria-hidden />
        </button>
      </div>
    </div>
  );
}

function DetailList({ lines }: { lines: readonly string[] }) {
  return (
    <ul className="mt-1 flex flex-col gap-0.5 text-[12px] leading-snug text-app-muted">
      {lines.map((line, index) => (
        // Lines can repeat (two markers left out for the same reason), so the index is the key.
        <li key={index} className="break-words">
          {line}
        </li>
      ))}
    </ul>
  );
}
