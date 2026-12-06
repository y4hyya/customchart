import { useEffect, type RefObject } from 'react';

import { tagAndParents } from '../../state/codeTags.ts';
import { useServices, useUi } from '../../state/context.tsx';
import { revealTarget } from './revealTarget.ts';

/** Frames to wait for opened sections and cards to render before settling for a parent row. */
const SETTLE_FRAMES = 3;
const GIVE_UP_FRAMES = 30;
const FLASH_MS = 1400;

/** The row for a tag, or for the closest tag that contains it. */
function findControl(root: HTMLElement, tag: string, exactOnly: boolean): HTMLElement | null {
  const candidates = exactOnly ? [tag] : tagAndParents(tag);
  for (const candidate of candidates) {
    const element = root.querySelector<HTMLElement>(`[data-code-tag="${CSS.escape(candidate)}"]`);
    if (element) return element;
  }
  return null;
}

/**
 * The controls side of hover sync: hovering a row tells the code panel which option it is, a
 * hovered code line highlights its row here, and a clicked code line opens the section (and
 * series card) of its control, scrolls to it and flashes it.
 */
export function useControlsSync(
  rootRef: RefObject<HTMLElement | null>,
  actions: { openSection: (id: string) => void; clearFilter: () => void },
): void {
  const { studio, ui } = useServices();
  const reveal = useUi((state) => state.reveal);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onOver = (event: Event) => {
      const row = (event.target as Element).closest<HTMLElement>('[data-code-tag]');
      const tag = row?.dataset.codeTag;
      const { hover, setHover } = ui.getState();
      if (tag) setHover({ tags: [tag], from: 'controls' });
      else if (hover?.from === 'controls') setHover(null);
    };
    const onLeave = () => {
      const { hover, setHover } = ui.getState();
      if (hover?.from === 'controls') setHover(null);
    };
    root.addEventListener('mouseover', onOver);
    root.addEventListener('mouseleave', onLeave);

    let marked: HTMLElement[] = [];
    const unsubscribe = ui.subscribe((state, previous) => {
      if (state.hover === previous.hover) return;
      for (const element of marked) element.removeAttribute('data-code-hover');
      marked = [];
      if (state.hover?.from !== 'code') return;
      for (const tag of state.hover.tags) {
        const element = findControl(root, tag, false);
        if (element) {
          element.setAttribute('data-code-hover', '');
          marked.push(element);
        }
      }
    });
    return () => {
      root.removeEventListener('mouseover', onOver);
      root.removeEventListener('mouseleave', onLeave);
      unsubscribe();
      for (const element of marked) element.removeAttribute('data-code-hover');
    };
  }, [rootRef, ui]);

  const { openSection, clearFilter } = actions;
  useEffect(() => {
    const root = rootRef.current;
    if (!reveal || !root) return;
    const target = revealTarget(studio.getState().config, reveal.tag);
    if (!target) {
      ui.getState().revealDone(reveal.id);
      return;
    }
    clearFilter();
    openSection(target.section);
    if (target.seriesId) ui.getState().setExpandedSeries(target.seriesId);

    let frame = 0;
    let request = requestAnimationFrame(function find() {
      frame += 1;
      const element = findControl(root, reveal.tag, frame < SETTLE_FRAMES);
      if (element) {
        element.scrollIntoView({ block: 'center', behavior: 'smooth' });
        const color = getComputedStyle(element).getPropertyValue('--code-flash').trim();
        element.animate([{ backgroundColor: color }, { backgroundColor: 'transparent' }], {
          duration: FLASH_MS,
          easing: 'ease-out',
        });
        ui.getState().revealDone(reveal.id);
      } else if (frame >= GIVE_UP_FRAMES) {
        ui.getState().revealDone(reveal.id);
      } else {
        request = requestAnimationFrame(find);
      }
    });
    return () => {
      cancelAnimationFrame(request);
    };
  }, [reveal, rootRef, studio, ui, openSection, clearFilter]);
}
