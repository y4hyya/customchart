import { createContext, useContext, type ReactNode } from 'react';
import { useStore } from 'zustand';

import type { RuntimeDefaults } from '../config/defaults.ts';
import type { DataState, DataStore } from './dataStore.ts';
import type { StudioState, StudioStore } from './studioStore.ts';

export interface AppServices {
  defaults: RuntimeDefaults;
  studio: StudioStore;
  data: DataStore;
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
