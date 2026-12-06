export interface CodegenSettings {
  /** 'fetch': the code loads candles from Binance itself. 'inline': embeds the loaded candles. */
  dataMode: 'fetch' | 'inline';
  sizing: { mode: 'autoSize' } | { mode: 'fixed'; width: number; height: number };
  semicolons: boolean;
  quotes: 'single' | 'double';
}

export const DEFAULT_CODEGEN_SETTINGS: CodegenSettings = {
  dataMode: 'fetch',
  sizing: { mode: 'autoSize' },
  semicolons: true,
  quotes: 'single',
};
