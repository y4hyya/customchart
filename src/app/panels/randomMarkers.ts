import type { Candle } from '../../data/types.ts';
import type { MarkerFields } from '../../state/studioStore.ts';

/** The library's default candle colors: buys green, sells red. */
const BUY = { position: 'belowBar', shape: 'arrowUp', color: '#26a69a', text: 'Buy' } as const;
const SELL = { position: 'aboveBar', shape: 'arrowDown', color: '#ef5350', text: 'Sell' } as const;

/**
 * Markers at `count` random candles without one yet: a buy below each rising candle, a sell above
 * each falling one.
 */
export function randomMarkers(
  candles: readonly Candle[],
  count: number,
  taken: ReadonlySet<number>,
  random: () => number = Math.random,
): MarkerFields[] {
  const pool = candles.filter((candle) => !taken.has(candle.time));
  const picked: Candle[] = [];
  while (picked.length < count && pool.length > 0) {
    const index = Math.min(Math.floor(random() * pool.length), pool.length - 1);
    picked.push(...pool.splice(index, 1));
  }
  return picked.map((candle) => ({
    time: candle.time,
    ...(candle.close >= candle.open ? BUY : SELL),
  }));
}
