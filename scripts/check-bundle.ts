/**
 * Fails when the JavaScript loaded on first paint exceeds the budget from the spec
 * (250 KB gzipped). Lazy chunks (dynamic imports) are excluded on purpose.
 *
 * Usage: npm run build && npm run check-bundle
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const BUDGET_BYTES = 250 * 1024;
const DIST = 'dist';

interface ManifestChunk {
  file: string;
  isEntry?: boolean;
  imports?: string[];
  css?: string[];
}

const manifest = JSON.parse(readFileSync(join(DIST, '.vite', 'manifest.json'), 'utf8')) as Record<
  string,
  ManifestChunk
>;

const entryKeys = Object.keys(manifest).filter((key) => manifest[key]?.isEntry === true);
const seen = new Set<string>();

function collect(key: string): void {
  if (seen.has(key)) return;
  seen.add(key);
  for (const imported of manifest[key]?.imports ?? []) collect(imported);
}
entryKeys.forEach(collect);

let total = 0;
const rows: [string, number][] = [];
for (const key of seen) {
  const chunk = manifest[key];
  if (!chunk?.file.endsWith('.js')) continue;
  const size = gzipSync(readFileSync(join(DIST, chunk.file))).length;
  total += size;
  rows.push([chunk.file, size]);
}

const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;
for (const [file, size] of rows.sort((a, b) => b[1] - a[1])) {
  console.log(`${kb(size).padStart(10)}  ${file}`);
}
console.log(`${kb(total).padStart(10)}  initial JS total (gzip), budget ${kb(BUDGET_BYTES)}`);

if (total > BUDGET_BYTES) {
  console.error(`Initial JS is over budget by ${kb(total - BUDGET_BYTES)}.`);
  process.exit(1);
}
