/** Candle times (UTC seconds) as the panels show and edit them. */

/** "Dec 6, 2026, 14:00 UTC". */
export function utcDateLabel(time: number): string {
  const text = new Date(time * 1000).toLocaleString('en-US', {
    timeZone: 'UTC',
    dateStyle: 'medium',
    timeStyle: 'short',
    hourCycle: 'h23',
  });
  return `${text} UTC`;
}

/** "Dec 6, 14:00": short enough for a list row. */
export function utcShortLabel(time: number): string {
  return new Date(time * 1000).toLocaleString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
}

/** The value of a `datetime-local` input that shows the time in UTC. */
export function toUtcInputValue(time: number): string {
  return new Date(time * 1000).toISOString().slice(0, 16);
}

/** The time a `datetime-local` input holds, read as UTC; undefined while it's incomplete. */
export function fromUtcInputValue(value: string): number | undefined {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return undefined;
  const ms = Date.parse(`${value}:00Z`);
  return Number.isFinite(ms) ? ms / 1000 : undefined;
}
