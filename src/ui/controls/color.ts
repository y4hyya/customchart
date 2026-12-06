import { colord, extend, type RgbaColor } from 'colord';
import namesPlugin from 'colord/plugins/names';

extend([namesPlugin]);

/** Any CSS color colord understands: hex (3/4/6/8 digits), rgb(), rgba(), hsl(), hsla(), names. */
export function isValidColor(value: string): boolean {
  return value.trim() !== '' && colord(value.trim()).isValid();
}

export function toRgba(value: string): RgbaColor {
  return colord(value).toRgb();
}

/**
 * Formats a picked color the way the user wrote the current one, so a value typed as `rgba()`
 * stays `rgba()` and hex stays hex. Named colors become hex, since names can't carry every color.
 */
export function formatLike(previous: string, color: RgbaColor): string {
  const next = colord(color);
  const format = previous.trim().toLowerCase();
  if (format.startsWith('rgb')) return next.toRgbString();
  if (format.startsWith('hsl')) return next.toHslString();
  return next.toHex();
}

/** `#rrggbb` (alpha dropped), for places that need an opaque preview color. */
export function toOpaqueHex(value: string): string {
  return colord(value).alpha(1).toHex();
}
