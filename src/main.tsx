import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './app/App.tsx';
import { readRuntimeDefaults } from './config/defaults.ts';
import { createInitialConfig } from './config/initialConfig.ts';
import { createCodegenStore } from './state/codegenStore.ts';
import { ServicesProvider, type AppServices } from './state/context.tsx';
import { createDataStore } from './state/dataStore.ts';
import { createStudioStore } from './state/studioStore.ts';
import { createUiStore } from './state/uiStore.ts';
import './index.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Missing #root element');
}

// Read once from a hidden chart, so "default" always means the installed library's default.
const defaults = readRuntimeDefaults();
const services: AppServices = {
  defaults,
  studio: createStudioStore(defaults, createInitialConfig()),
  data: createDataStore(),
  codegen: createCodegenStore(),
  ui: createUiStore(),
};

createRoot(rootElement).render(
  <StrictMode>
    <ServicesProvider services={services}>
      <App />
    </ServicesProvider>
  </StrictMode>,
);
