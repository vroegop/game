/**
 * Draws the pictures in the interface from the game's own models, so both always match:
 *   npm run assets:pictures
 * Run it after a change to a model, or to PICTURE_IDS in src/assets/pictures.ts.
 */
import { mkdirSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { createServer } from 'vite';
import { ROOT } from '../assets/source.ts';

const OUT = path.join(ROOT, 'src/assets/pictures');
/** Drawn large and made smaller, for smooth edges. The largest use is 116 CSS pixels. */
const DRAWN = 512;
const SAVED = 192;

const server = await createServer({
  root: ROOT,
  configFile: false,
  logLevel: 'error',
  server: { port: 5198 },
});
await server.listen();
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error(e.message));
  await page.goto('http://localhost:5198/tools/pictures/pictures.html');
  await page.waitForFunction(() => 'renderPictures' in window);
  const pictures = await page.evaluate(
    (size) =>
      (window as unknown as { renderPictures(n: number): Promise<Record<string, string>> }).renderPictures(
        size,
      ),
    DRAWN,
  );
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  let bytes = 0;
  for (const [id, url] of Object.entries(pictures)) {
    const file = path.join(OUT, `${id}.webp`);
    const png = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
    await sharp(png).resize(SAVED).webp({ quality: 82, alphaQuality: 90 }).toFile(file);
    bytes += statSync(file).size;
  }
  console.log(`${Object.keys(pictures).length} pictures, ${Math.round(bytes / 1024)} KB`);
} finally {
  await browser.close();
  await server.close();
}
