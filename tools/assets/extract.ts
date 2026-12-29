/**
 * Extracts what the pipeline needs (glTF, textures, licenses) from the KayKit zip into .assets-src/.
 * FBX, OBJ and Blender sources are skipped: they hold the same models and triple the size.
 */
import { createWriteStream } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import yauzl from 'yauzl';
import { findZip, SOURCE_DIR } from './source.ts';

const WANTED = /\.(glb|gltf|bin|png|jpe?g|txt|pdf)$/i;
const SKIP_DIR = /\/(fbx|fbx\(unity\)|obj|source)\//i;

const zipPath = findZip();
console.log(`Extracting ${path.basename(zipPath)}`);

const openZip = promisify<string, yauzl.Options, yauzl.ZipFile>(yauzl.open);
const zip = await openZip(zipPath, { lazyEntries: true });
const openEntry = promisify(zip.openReadStream.bind(zip)) as (
  e: yauzl.Entry,
) => Promise<NodeJS.ReadableStream>;

await rm(SOURCE_DIR, { recursive: true, force: true });
let count = 0;

async function extract(entry: yauzl.Entry): Promise<void> {
  if (!WANTED.test(entry.fileName) || SKIP_DIR.test(entry.fileName)) return;
  // The zip has one top-level folder with the version in its name. Dropping it keeps manifest paths stable.
  const relative = entry.fileName.split('/').slice(1).join('/');
  const target = path.resolve(SOURCE_DIR, relative);
  if (!target.startsWith(SOURCE_DIR + path.sep)) throw new Error(`Unsafe path in zip: ${entry.fileName}`);
  await mkdir(path.dirname(target), { recursive: true });
  await pipeline(await openEntry(entry), createWriteStream(target));
  count += 1;
}

await new Promise<void>((resolve, reject) => {
  zip.on('error', reject);
  zip.on('end', resolve);
  zip.on('entry', (entry: yauzl.Entry) => {
    extract(entry).then(() => zip.readEntry(), reject);
  });
  zip.readEntry();
});
console.log(`Extracted ${count} files to ${path.relative(process.cwd(), SOURCE_DIR)}/`);
