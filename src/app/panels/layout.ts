import type { PanelVisibility } from '../../state/uiStore.ts';

/** The side panels' element ids, which their show/hide buttons control. */
export const PANEL_IDS: Record<keyof PanelVisibility, string> = {
  controls: 'options-panel',
  code: 'code-panel',
};

/** The main grid's columns for the panels on screen, as whole class names so Tailwind finds them. */
export function mainColumns({ controls, code }: PanelVisibility): string {
  if (controls && code) return 'grid-cols-[340px_minmax(0,1fr)_minmax(0,1fr)]';
  if (controls) return 'grid-cols-[340px_minmax(0,1fr)]';
  if (code) return 'grid-cols-[minmax(0,1fr)_minmax(0,1fr)]';
  return 'grid-cols-[minmax(0,1fr)]';
}
