import LZString from 'lz-string';

import type { BinanceSourceConfig, StudioConfig } from './types.ts';

/**
 * Share links carry the whole config in the URL hash, compressed with lz-string: `#c=…`. The
 * hash never reaches a server, and the config holds no candles (only the data window), so links
 * stay short and the recipient's browser loads the candles itself.
 */

const PREFIX = '#c=';

/** Some apps and servers cut longer links. */
export const MAX_LINK_LENGTH = 8000;

export function shareHash(config: StudioConfig): string {
  return PREFIX + LZString.compressToEncodedURIComponent(JSON.stringify(config));
}

export type SharedHash =
  { kind: 'none' } | { kind: 'config'; value: unknown } | { kind: 'invalid'; error: string };

/** What a URL hash holds: nothing for us, a config (still to be checked), or a broken link. */
export function readShareHash(hash: string): SharedHash {
  if (!hash.startsWith(PREFIX)) return { kind: 'none' };
  let payload = hash.slice(PREFIX.length);
  // Some apps percent-encode the `$` and `+` of the compressed text.
  if (payload.includes('%')) {
    try {
      payload = decodeURIComponent(payload);
    } catch {
      return { kind: 'invalid', error: 'The link is damaged.' };
    }
  }
  let text: string | null;
  try {
    // Typed as string, but returns null or '' for text it can't decompress.
    text = LZString.decompressFromEncodedURIComponent(payload);
  } catch {
    text = null;
  }
  if (!text) return { kind: 'invalid', error: 'The link is incomplete or damaged.' };
  try {
    return { kind: 'config', value: JSON.parse(text) as unknown };
  } catch {
    return { kind: 'invalid', error: 'The link is incomplete or damaged.' };
  }
}

/**
 * The config a link shares. Pinned, every Binance window ends where `endTimeFor` says (the last
 * candle on screen), so the recipient sees the same candles and markers stay in place; windows the
 * user pinned keep their end. Not pinned, every window follows the latest candles.
 */
export function configForLink(
  config: StudioConfig,
  pin: boolean,
  endTimeFor: (source: BinanceSourceConfig) => number | undefined,
): StudioConfig {
  const dataSources: StudioConfig['dataSources'] = {};
  for (const [id, source] of Object.entries(config.dataSources)) {
    if (source.kind !== 'binance') {
      dataSources[id] = source;
      continue;
    }
    const { endTime, ...latest } = source;
    const end = pin ? (endTime ?? endTimeFor(source)) : undefined;
    dataSources[id] = end === undefined ? latest : { ...latest, endTime: end };
  }
  return { ...config, dataSources };
}
