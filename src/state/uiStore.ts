import { createStore } from 'zustand/vanilla';

/** The option tags under the pointer, in the controls or in the code (for hover sync). */
export interface Hover {
  tags: readonly string[];
  from: 'controls' | 'code';
}

export interface UiState {
  /** The series card that is open in the controls (one at a time). */
  expandedSeries: string | null;
  hover: Hover | null;
  /** A request to scroll to the control of a code tag; `id` tells repeated requests apart. */
  reveal: { tag: string; id: number } | null;
  setExpandedSeries: (id: string | null) => void;
  setHover: (hover: Hover | null) => void;
  revealControl: (tag: string) => void;
  /** Clears the request once its control is shown (or can't be). */
  revealDone: (id: number) => void;
}

export function createUiStore() {
  let nextId = 1;
  return createStore<UiState>()((set, get) => ({
    expandedSeries: null,
    hover: null,
    reveal: null,
    setExpandedSeries(id) {
      set({ expandedSeries: id });
    },
    setHover(hover) {
      const current = get().hover;
      const same =
        current === hover ||
        (current !== null &&
          hover !== null &&
          current.from === hover.from &&
          current.tags.length === hover.tags.length &&
          current.tags.every((tag, index) => tag === hover.tags[index]));
      if (!same) set({ hover });
    },
    revealControl(tag) {
      set({ reveal: { tag, id: nextId++ } });
    },
    revealDone(id) {
      if (get().reveal?.id === id) set({ reveal: null });
    },
  }));
}

export type UiStore = ReturnType<typeof createUiStore>;
