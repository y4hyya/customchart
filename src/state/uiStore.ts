import { createStore } from 'zustand/vanilla';

/** The option tags under the pointer, in the controls or in the code (for hover sync). */
export interface Hover {
  tags: readonly string[];
  from: 'controls' | 'code';
}

/** A message in the corner: what happened, and what was left out of an import. */
export interface NoticeInput {
  tone: 'success' | 'info' | 'warning' | 'error';
  title: string;
  /** One line each, such as the parts of a config that were left out. */
  details?: readonly string[];
  action?: { label: string; run: () => void };
  /** Closes by itself after this many milliseconds. */
  timeout?: number;
}

export interface Notice extends NoticeInput {
  id: number;
}

/** Which side panels are on screen. The preview always is: with both hidden, only the chart shows. */
export interface PanelVisibility {
  controls: boolean;
  code: boolean;
}

export const ALL_PANELS: PanelVisibility = { controls: true, code: true };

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
  notices: readonly Notice[];
  notify: (notice: NoticeInput) => number;
  dismiss: (id: number) => void;
  panels: PanelVisibility;
  setPanel: (panel: keyof PanelVisibility, shown: boolean) => void;
}

/** At most this many notices show at once; older ones make room. */
const MAX_NOTICES = 4;

export function createUiStore(
  initialNotices: readonly NoticeInput[] = [],
  initialPanels: PanelVisibility = ALL_PANELS,
) {
  let nextId = 1;
  return createStore<UiState>()((set, get) => ({
    expandedSeries: null,
    hover: null,
    reveal: null,
    notices: initialNotices.map((notice) => ({ ...notice, id: nextId++ })),
    panels: initialPanels,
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
      // A clicked code line asks for its control, so hidden options come back to show it.
      get().setPanel('controls', true);
    },
    revealDone(id) {
      if (get().reveal?.id === id) set({ reveal: null });
    },
    notify(notice) {
      const id = nextId++;
      set({ notices: [...get().notices, { ...notice, id }].slice(-MAX_NOTICES) });
      return id;
    },
    dismiss(id) {
      set({ notices: get().notices.filter((notice) => notice.id !== id) });
    },
    setPanel(panel, shown) {
      const { panels } = get();
      if (panels[panel] !== shown) set({ panels: { ...panels, [panel]: shown } });
    },
  }));
}

export type UiStore = ReturnType<typeof createUiStore>;
