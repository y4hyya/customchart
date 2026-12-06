import { useEffect, useRef, type RefObject } from 'react';

import type { RuntimeDefaults } from '../config/defaults.ts';
import type { ChartPlan } from '../config/plan.ts';
import { ChartController, type SeriesDataMap } from './ChartController.ts';

interface PreviewProps {
  plan: ChartPlan;
  data: SeriesDataMap;
  defaults: RuntimeDefaults;
  /** Holds the controller while the preview is mounted (PNG export, test hook). */
  controllerRef: RefObject<ChartController | null>;
}

/** A thin React wrapper. All chart logic lives in ChartController. */
export function Preview({ plan, data, defaults, controllerRef }: PreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const controller = new ChartController(defaults);
    controller.mount(container);
    controllerRef.current = controller;
    return () => {
      controller.destroy();
      controllerRef.current = null;
    };
  }, [defaults, controllerRef]);

  // Bursts of changes (dragging a color picker) become one chart update per frame.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      controllerRef.current?.apply(plan, data);
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [plan, data, controllerRef]);

  return <div ref={containerRef} className="absolute inset-0" data-testid="preview-chart" />;
}
