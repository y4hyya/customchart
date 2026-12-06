import { colord, extend } from 'colord';
import namesPlugin from 'colord/plugins/names';

extend([namesPlugin]);

/**
 * Value checks the controls and config imports share, so a config file or share link can hold
 * exactly what the controls accept.
 */

/** Any CSS color colord understands: hex (3/4/6/8 digits), rgb(), rgba(), hsl(), hsla(), names. */
export function isValidColor(value: string): boolean {
  return value.trim() !== '' && colord(value.trim()).isValid();
}

/** A language tag `Intl` accepts, such as `'en-US'`. */
export function isValidLocale(value: string): boolean {
  try {
    return Intl.getCanonicalLocales(value).length > 0;
  } catch {
    return false;
  }
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** The times (UTC seconds) a `datetime-local` input can show: years 0000 to 9999. */
export const MIN_TIME = -62_167_219_200;
export const MAX_TIME = 253_402_300_799;

export function isValidTime(value: unknown): value is number {
  return isFiniteNumber(value) && value >= MIN_TIME && value <= MAX_TIME;
}

/** Ids end up in code tags and element attributes, which split on dots and spaces. */
export const ID_PATTERN = /^[\w-]{1,64}$/;
