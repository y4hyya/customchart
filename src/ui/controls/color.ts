import { colord, type RgbaColor } from 'colord';

// The validation module also registers colord's names plugin, which the helpers below need.
export { isValidColor } from '../../config/validation.ts';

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
