import { createContext, useContext, type ReactNode } from 'react';
import { useStore } from 'zustand';

import type { RuntimeDefaults } from '../config/defaults.ts';
import type { CodegenState, CodegenStore } from './codegenStore.ts';
import type { DataState, DataStore } from './dataStore.ts';
import type { SavedState, SavedStore } from './savedStore.ts';
import type { KeyValueStorage } from './storage.ts';
import type { StudioState, StudioStore } from './studioStore.ts';
import type { UiState, UiStore } from './uiStore.ts';

export interface AppServices {
  defaults: RuntimeDefaults;
  studio: StudioStore;
  data: DataStore;
  codegen: CodegenStore;
  ui: UiStore;
  saved: SavedStore;
  /** The browser storage the app writes to, or undefined where it's blocked. */
  storage: KeyValueStorage | undefined;
}

const ServicesContext = createContext<AppServices | null>(null);

export function ServicesProvider({
  services,
  children,
}: {
  services: AppServices;
  children: ReactNode;
}) {
  return <ServicesContext value={services}>{children}</ServicesContext>;
}

export function useServices(): AppServices {
  const services = useContext(ServicesContext);
  if (!services) throw new Error('useServices() must be used inside <ServicesProvider>');
  return services;
}

export function useStudio<T>(selector: (state: StudioState) => T): T {
  return useStore(useServices().studio, selector);
}

export function useData<T>(selector: (state: DataState) => T): T {
  return useStore(useServices().data, selector);
}

export function useCodegen<T>(selector: (state: CodegenState) => T): T {
  return useStore(useServices().codegen, selector);
}

export function useUi<T>(selector: (state: UiState) => T): T {
  return useStore(useServices().ui, selector);
}

export function useSaved<T>(selector: (state: SavedState) => T): T {
  return useStore(useServices().saved, selector);
}
