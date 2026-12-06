let context: CanvasRenderingContext2D | null | undefined;

/** Any CSS color the browser understands: hex (3/4/6/8 digits), rgb(), rgba(), hsl(), names. */
export function isValidColor(value: string): boolean {
  return value.trim() !== '' && CSS.supports('color', value);
}

/**
 * `#rrggbb` for the native color input, which accepts nothing else. Alpha is dropped. The canvas
 * normalizes any CSS color for us, so no color library is needed for this.
 */
export function toHexColor(color: string): string {
  context ??= document.createElement('canvas').getContext('2d');
  if (!context) return '#000000';
  context.fillStyle = '#000000';
  context.fillStyle = color;
  const normalized = context.fillStyle;
  if (typeof normalized !== 'string') return '#000000';
  if (normalized.startsWith('#')) return normalized;
  const channels = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(normalized)?.slice(1, 4) ?? [];
  if (channels.length !== 3) return '#000000';
  return `#${channels.map((channel) => Number(channel).toString(16).padStart(2, '0')).join('')}`;
}
