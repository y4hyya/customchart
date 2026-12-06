import { Redo2, Undo2 } from 'lucide-react';
import { Tooltip } from 'radix-ui';
import { useRef } from 'react';
import { useStore } from 'zustand';

import { LIB_VERSION } from '../config/library.ts';
import type { ChartController } from '../preview/ChartController.ts';
import { useServices, useUi } from '../state/context.tsx';
import { APP_NAME, REPO_URL } from './brand.ts';
import { CodePanel } from './panels/CodePanel.tsx';
import { ControlsPanel } from './panels/ControlsPanel.tsx';
import { mainColumns } from './panels/layout.ts';
import { PreviewPanel } from './panels/PreviewPanel.tsx';
import { Notices } from './Notices.tsx';
import { ShareButton } from './SharePopover.tsx';
import { useShareLinks } from './useShareLinks.ts';
import { useTestHook } from './useTestHook.ts';
import { useUndoShortcuts } from './useUndoShortcuts.ts';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? '⌘' : 'Ctrl+';

export function App() {
  const { studio } = useServices();
  const controllerRef = useRef<ChartController | null>(null);
  useTestHook(controllerRef);
  useUndoShortcuts(studio);
  useShareLinks();
  const canUndo = useStore(studio.temporal, (state) => state.pastStates.length > 0);
  const canRedo = useStore(studio.temporal, (state) => state.futureStates.length > 0);
  const panels = useUi((state) => state.panels);

  return (
    <Tooltip.Provider delayDuration={350}>
      <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_auto] bg-app-bg text-app-text">
        <header className="flex h-12 items-center justify-between border-b border-app-border bg-app-panel px-4">
          <div className="flex items-baseline gap-3">
            <h1 className="text-[15px] font-semibold tracking-tight">{APP_NAME}</h1>
            <p className="hidden text-xs text-app-muted sm:block">
              Design a Lightweight Charts™ chart, copy the code.
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!canUndo}
              onClick={() => {
                studio.temporal.getState().undo();
              }}
              aria-label="Undo"
              title={`Undo (${MOD}Z)`}
              className="rounded p-1.5 text-app-muted hover:bg-app-subtle hover:text-app-text disabled:opacity-35 disabled:hover:bg-transparent"
            >
              <Undo2 className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={() => {
                studio.temporal.getState().redo();
              }}
              aria-label="Redo"
              title={`Redo (${MOD}⇧Z)`}
              className="rounded p-1.5 text-app-muted hover:bg-app-subtle hover:text-app-text disabled:opacity-35 disabled:hover:bg-transparent"
            >
              <Redo2 className="size-4" aria-hidden />
            </button>
            <span className="mx-2 h-4 w-px bg-app-border" aria-hidden />
            <ShareButton />
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="rounded px-2 py-1 text-xs font-medium text-app-muted hover:bg-app-subtle hover:text-app-text"
            >
              GitHub
            </a>
          </div>
        </header>
        {/* Hidden panels stay mounted, so their open sections, scroll and code tab survive. */}
        <main className={`grid min-h-0 ${mainColumns(panels)}`}>
          <ControlsPanel hidden={!panels.controls} />
          <PreviewPanel controllerRef={controllerRef} />
          <CodePanel hidden={!panels.code} />
        </main>
        <footer className="flex h-7 items-center justify-between gap-4 border-t border-app-border bg-app-panel px-4 text-[11px] text-app-muted">
          <span>
            Lightweight Charts™ <span className="font-mono">v{LIB_VERSION}</span>
          </span>
          <span>Independent project, not affiliated with or endorsed by TradingView.</span>
        </footer>
        <Notices />
      </div>
    </Tooltip.Provider>
  );
}
