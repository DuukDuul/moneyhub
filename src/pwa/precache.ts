import { createHash } from 'node:crypto';

// Files that must never be precached (the SW itself, source maps).
const EXCLUDED = (f: string) => f === 'sw.js' || f.endsWith('.map');

/** Sorted, de-duplicated, relative (no leading "./" or "/") list of files to precache. */
export function precacheList(files: readonly string[]): string[] {
  const clean = files
    .map((f) => f.replace(/\\/g, '/').replace(/^\.?\//, ''))
    .filter((f) => f !== '' && !EXCLUDED(f));
  return [...new Set(clean)].sort();
}

/** Version string that changes whenever any file name or content changes. */
export function cacheVersion(entries: readonly { file: string; content: Uint8Array | string }[]): string {
  const h = createHash('sha256');
  for (const e of [...entries].sort((a, b) => a.file.localeCompare(b.file))) {
    h.update(e.file);
    h.update('\0');
    h.update(e.content);
    h.update('\0');
  }
  return h.digest('hex').slice(0, 12);
}

/** Fills the SW template placeholders. */
export function renderSw(template: string, files: readonly string[], version: string): string {
  if (!template.includes('__PRECACHE__') || !template.includes('__VERSION__')) {
    throw new Error('SW template is missing placeholders');
  }
  return template
    .replace('__PRECACHE__', () => JSON.stringify(precacheList(files)))
    .replace('__VERSION__', () => JSON.stringify(version));
}
