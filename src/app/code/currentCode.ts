import { useMemo } from 'react';

import {
  generate,
  type CandlesFor,
  type CodegenTarget,
  type GeneratedFile,
  type GenerateOptions,
} from '../../codegen/index.ts';
import type { CodegenSettings } from '../../codegen/settings.ts';
import { sourceKey } from '../../data/binance.ts';
import { useCodegen, useData, useStudio, type AppServices } from '../../state/context.tsx';
import type { DataState } from '../../state/dataStore.ts';

/** The loaded candles of a window, to embed them. */
export function candlesFrom(entries: DataState['entries']): CandlesFor {
  return (source) => {
    const entry = entries[sourceKey(source)];
    return entry?.status === 'ready' ? entry.result.candles : undefined;
  };
}

/** What the code panel generates with right now: its settings and, to embed, the candles. */
export function currentCodegen(services: AppServices): {
  settings: CodegenSettings;
  options: GenerateOptions;
} {
  const { settings } = services.codegen.getState();
  const options: GenerateOptions =
    settings.dataMode === 'inline'
      ? { candlesFor: candlesFrom(services.data.getState().entries) }
      : {};
  return { settings, options };
}

export interface CurrentCode {
  target: CodegenTarget;
  settings: CodegenSettings;
  options: GenerateOptions;
  file: GeneratedFile | undefined;
}

/** The code panel's file, regenerated when the config, the tab, the settings or the data change. */
export function useCurrentCode(): CurrentCode {
  const config = useStudio((state) => state.config);
  const target = useCodegen((state) => state.target);
  const settings = useCodegen((state) => state.settings);
  // Only embedding depends on the data, so only then do data changes regenerate the code.
  const entries = useData((state) => (settings.dataMode === 'inline' ? state.entries : null));
  const options = useMemo<GenerateOptions>(
    () => (entries ? { candlesFor: candlesFrom(entries) } : {}),
    [entries],
  );
  const file = useMemo(
    () => generate(config, target, settings, options).files[0],
    [config, target, settings, options],
  );
  return { target, settings, options, file };
}
