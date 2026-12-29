/**
 * Renders matching source models to one image, to pick assets by eye:
 *   npm run assets:sheet -- "Skeletons.*characters" sheet.png [Rig_Medium_General.glb/Idle_A]
 */
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import type { SheetOptions } from './sheet-page.ts';
import { requireSource, ROOT, SOURCE_DIR } from './source.ts';

const [filter = 'Adventurers.*Characters', out = 'sheet.png', pose] = process.argv.slice(2);
requireSource();
const pattern = new RegExp(filter, 'i');
const files = readdirSync(SOURCE_DIR + path.sep, { recursive: true, encoding: 'utf8' })
  .map((f) => f.replaceAll('\\', '/'))
  .filter((f) => /\.(glb|gltf)$/.test(f) && pattern.test(f) && !/\/Rig_/.test(f))
  .sort()
  .slice(0, 120);
if (!files.length) throw new Error(`No model matches ${filter}`);

const server = await createServer({
  root: ROOT,
  configFile: false,
  logLevel: 'error',
  server: { port: 5199, fs: { strict: false } },
});
await server.listen();
const browser = await chromium.launch();
try {
  const url = (f: string) => encodeURI(`/.assets-src/${f}`);
  const [rigFile, clip] = pose?.split('/') ?? [];
  const size = rigFile?.includes('Large') ? 'Rig_Large' : 'Rig_Medium';
  const options: SheetOptions = {
    urls: files.map(url),
    labels: files.map((f) => path.basename(f).replace(/(\.gltf)?\.(glb|gltf)$/, '')),
    columns: Math.min(10, Math.ceil(Math.sqrt(files.length * 1.6))),
    cell: 170,
    rigUrl: rigFile && url(`KayKit Character Animations 1.1/Animations/gltf/${size}/${rigFile}`),
    clip,
  };
  const rows = Math.ceil(files.length / options.columns);
  const page = await browser.newPage({
    viewport: { width: options.columns * options.cell, height: rows * options.cell },
  });
  page.on('pageerror', (e) => console.error(e.message));
  await page.goto('http://localhost:5199/tools/assets/sheet.html');
  await page.waitForFunction(() => 'renderSheet' in window);
  await page.evaluate(
    (o) => (window as unknown as { renderSheet(o: SheetOptions): Promise<void> }).renderSheet(o),
    options,
  );
  await page.screenshot({ path: out });
  console.log(`${files.length} models -> ${out}`);
} finally {
  await browser.close();
  await server.close();
}
