/**
 * Draws the models made in code that no picture in the interface shows, in the light of the game:
 *   npm run assets:craft -- "flower|tree" craft.png
 * It also prints how many triangles each has.
 */
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { ROOT } from '../assets/source.ts';
import type { CraftOptions } from './craft-page.ts';

const [filter = '.', out = 'craft.png', columns = '8', cell = '200'] = process.argv.slice(2);
const PORT = 5197;

const server = await createServer({
  root: ROOT,
  configFile: false,
  logLevel: 'error',
  server: { port: PORT },
});
await server.listen();
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    deviceScaleFactor: 2,
    viewport: { width: Number(columns) * Number(cell), height: 800 },
  });
  page.on('pageerror', (e) => console.error(e.message));
  await page.goto(`http://localhost:${PORT}/tools/craft/craft.html`);
  await page.waitForFunction(() => 'renderCraft' in window);
  const options: CraftOptions = { filter, columns: Number(columns), cell: Number(cell) };
  const report = await page.evaluate(
    (o) => (window as unknown as { renderCraft(o: CraftOptions): Promise<string[]> }).renderCraft(o),
    options,
  );
  console.log(report.join('\n'));
  await page.locator('body').screenshot({ path: out });
} finally {
  await browser.close();
  await server.close();
}
