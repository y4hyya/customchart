import { createStore } from 'zustand/vanilla';

import type { CodegenTarget } from '../codegen/index.ts';
import { DEFAULT_CODEGEN_SETTINGS, type CodegenSettings } from '../codegen/settings.ts';

/** The code panel's choices. Not part of the chart config, so not in undo or share links. */
export interface CodegenState {
  target: CodegenTarget;
  settings: CodegenSettings;
  setTarget: (target: CodegenTarget) => void;
  setSettings: (patch: Partial<CodegenSettings>) => void;
}

export function createCodegenStore() {
  return createStore<CodegenState>()((set) => ({
    target: 'html',
    settings: DEFAULT_CODEGEN_SETTINGS,
    setTarget(target) {
      set({ target });
    },
    setSettings(patch) {
      set((state) => ({ settings: { ...state.settings, ...patch } }));
    },
  }));
}

export type CodegenStore = ReturnType<typeof createCodegenStore>;
