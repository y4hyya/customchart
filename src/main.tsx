import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './app/App.tsx';
import { startup } from './app/startup.ts';
import { readRuntimeDefaults } from './config/defaults.ts';
import { createCodegenStore } from './state/codegenStore.ts';
import { ServicesProvider, type AppServices } from './state/context.tsx';
import { createDataStore } from './state/dataStore.ts';
import { persistState, readCodePrefs, readPanels } from './state/persistence.ts';
import { createSavedStore } from './state/savedStore.ts';
import { browserStorage } from './state/storage.ts';
import { createStudioStore } from './state/studioStore.ts';
import { createUiStore } from './state/uiStore.ts';
import './index.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Missing #root element');
}

// Read once from a hidden chart, so "default" always means the installed library's default.
const defaults = readRuntimeDefaults();
const storage = browserStorage();
const saved = createSavedStore(storage);
const start = startup(defaults, window.location.hash, storage, saved);
if (start.clearHash) {
  // The chart now lives in the session: a reload restores it with the edits made since.
  history.replaceState(history.state, '', window.location.pathname + window.location.search);
}

const services: AppServices = {
  defaults,
  studio: createStudioStore(defaults, start.config),
  data: createDataStore(),
  codegen: createCodegenStore(readCodePrefs(storage)),
  ui: createUiStore(start.notices, readPanels(storage)),
  saved,
  storage,
};

persistState(services, storage, () => {
  services.ui.getState().notify({
    tone: 'warning',
    title: "This browser didn't keep your chart",
    details: ['Its storage is full or turned off. Save a config file to keep your work.'],
  });
});

createRoot(rootElement).render(
  <StrictMode>
    <ServicesProvider services={services}>
      <App />
    </ServicesProvider>
  </StrictMode>,
);
