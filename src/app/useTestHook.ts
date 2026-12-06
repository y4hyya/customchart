import { useEffect, type RefObject } from 'react';

import { generate } from '../codegen/index.ts';
import { planFor } from '../config/plan.ts';
import type { ChartController } from '../preview/ChartController.ts';
import { useServices } from '../state/context.tsx';
import './testHook.ts';

/** Installs `window.__customchart` for the e2e tests. Does nothing for real visitors. */
export function useTestHook(controllerRef: RefObject<ChartController | null>): void {
  const { studio } = useServices();
  useEffect(() => {
    if (window.__CUSTOMCHART_E2E__ !== true) return;
    window.__customchart = {
      loadConfig: (config) => {
        studio.getState().loadConfig(config);
      },
      getConfig: () => studio.getState().config,
      getCode: (target) => generate(studio.getState().config, target).files[0]?.content ?? '',
      isReady: () => controllerRef.current?.isShowing(planFor(studio.getState().config)) ?? false,
      snapshot: () => controllerRef.current?.snapshot() ?? null,
    };
    return () => {
      delete window.__customchart;
    };
  }, [studio, controllerRef]);
}
