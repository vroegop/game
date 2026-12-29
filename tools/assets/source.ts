import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '../..');
/** Extracted KayKit source. Git-ignored, never shipped. */
export const SOURCE_DIR = path.join(ROOT, '.assets-src');

/** The newest KayKit collection zip in the repo root, or the path given on the command line. */
export function findZip(arg = process.argv[2]): string {
  if (arg) return path.resolve(arg);
  const zips = readdirSync(ROOT)
    .filter((f) => /kaykit.*\.zip$/i.test(f))
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  const newest = zips[0];
  if (!newest) throw new Error(`No KayKit zip in ${ROOT}. Put it there, or pass its path as an argument.`);
  return path.join(ROOT, newest);
}

export function requireSource(): void {
  if (!existsSync(SOURCE_DIR)) throw new Error('No extracted source. Run `npm run assets:extract` first.');
}
