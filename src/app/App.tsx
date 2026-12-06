import { useRef } from 'react';

import { LIB_VERSION } from '../config/library.ts';
import type { ChartController } from '../preview/ChartController.ts';
import { APP_NAME, REPO_URL } from './brand.ts';
import { CodePanel } from './panels/CodePanel.tsx';
import { ControlsPanel } from './panels/ControlsPanel.tsx';
import { PreviewPanel } from './panels/PreviewPanel.tsx';
import { useTestHook } from './useTestHook.ts';

export function App() {
  const controllerRef = useRef<ChartController | null>(null);
  useTestHook(controllerRef);

  return (
    <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_auto] bg-app-bg text-app-text">
      <header className="flex h-12 items-center justify-between border-b border-app-border bg-app-panel px-4">
        <div className="flex items-baseline gap-3">
          <h1 className="text-[15px] font-semibold tracking-tight">{APP_NAME}</h1>
          <p className="hidden text-xs text-app-muted sm:block">
            Design a Lightweight Charts™ chart, copy the code.
          </p>
        </div>
        <a
          href={REPO_URL}
          target="_blank"
          rel="noreferrer"
          className="rounded px-2 py-1 text-xs font-medium text-app-muted hover:bg-app-subtle hover:text-app-text"
        >
          GitHub
        </a>
      </header>
      <main className="grid min-h-0 grid-cols-[340px_minmax(0,1fr)_minmax(0,1fr)]">
        <ControlsPanel />
        <PreviewPanel controllerRef={controllerRef} />
        <CodePanel />
      </main>
      <footer className="flex h-7 items-center justify-between gap-4 border-t border-app-border bg-app-panel px-4 text-[11px] text-app-muted">
        <span>
          Lightweight Charts™ <span className="font-mono">v{LIB_VERSION}</span>
        </span>
        <span>Independent project, not affiliated with or endorsed by TradingView.</span>
      </footer>
    </div>
  );
}
