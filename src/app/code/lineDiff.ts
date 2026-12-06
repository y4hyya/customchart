/** Above this many line pairs, the diff gives up on finding moved lines and flags them all. */
const MAX_CELLS = 1_000_000;

/**
 * The indices of the lines in `next` that are new or changed compared to `previous`: the lines
 * outside a longest common subsequence of the two, after trimming the common start and end.
 */
export function changedLines(previous: readonly string[], next: readonly string[]): number[] {
  let start = 0;
  while (start < previous.length && start < next.length && previous[start] === next[start]) {
    start += 1;
  }
  let endPrevious = previous.length;
  let endNext = next.length;
  while (
    endPrevious > start &&
    endNext > start &&
    previous[endPrevious - 1] === next[endNext - 1]
  ) {
    endPrevious -= 1;
    endNext -= 1;
  }
  const a = previous.slice(start, endPrevious);
  const b = next.slice(start, endNext);
  const all = b.map((_, index) => start + index);
  if (a.length === 0 || b.length === 0 || a.length * b.length > MAX_CELLS) return all;

  // lengths[i][j]: the LCS length of a[i..] and b[j..].
  const width = b.length + 1;
  const lengths = new Uint32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      lengths[i * width + j] =
        a[i] === b[j]
          ? (lengths[(i + 1) * width + j + 1] ?? 0) + 1
          : Math.max(lengths[(i + 1) * width + j] ?? 0, lengths[i * width + j + 1] ?? 0);
    }
  }
  const changed: number[] = [];
  let i = 0;
  let j = 0;
  while (j < b.length) {
    if (i < a.length && a[i] === b[j]) {
      i += 1;
      j += 1;
    } else if (
      i < a.length &&
      (lengths[(i + 1) * width + j] ?? 0) >= (lengths[i * width + j + 1] ?? 0)
    ) {
      i += 1;
    } else {
      changed.push(start + j);
      j += 1;
    }
  }
  return changed;
}
