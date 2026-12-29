import { expect, test, type Page } from '@playwright/test';

interface Debug {
  hero: { x: number; y: number };
  drawCalls: number;
}
const debug = (page: Page) => page.evaluate(() => (window as unknown as { __debug: Debug }).__debug);

test.beforeEach(async ({ page }) => {
  // The low setting keeps software rendering on CI fast enough. It does not change the logic.
  await page.addInitScript(() => {
    const key = 'CapacitorStorage.save';
    if (localStorage.getItem(key)) return;
    const settings = { music: true, sound: true, haptics: true, quality: 'low' };
    const data = { settings, camp: { sparks: 0, bestCombo: 0 } };
    localStorage.setItem(key, JSON.stringify({ version: 1, savedAt: 0, data }));
  });
  await page.goto('/?debug');
  await expect(page.getByRole('status', { name: 'Loading' })).toHaveCount(0, { timeout: 30_000 });
});

test('play, cast, walk, and keep progress after a reload', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  await page.getByRole('button', { name: 'Play' }).tap();
  await expect(page.getByLabel('0 sparks')).toBeVisible();
  // Let the camera settle before tapping things in the world.
  await page.waitForTimeout(2500);

  const before = (await debug(page)).hero;
  await page.touchscreen.tap(before.x, before.y);
  await expect(page.getByLabel('1 sparks')).toBeVisible();

  await page.touchscreen.tap(before.x + 20, before.y + 130);
  await expect.poll(async () => (await debug(page)).hero.y).toBeGreaterThan(before.y + 40);
  await expect(page.getByLabel('1 sparks')).toBeVisible();

  await page.waitForTimeout(1000);
  await page.reload();
  await page.getByRole('button', { name: 'Play' }).tap({ timeout: 30_000 });
  await expect(page.getByLabel('1 sparks')).toBeVisible();
  expect(errors).toEqual([]);
});

test('settings open, stick, and close with the back key', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings' }).tap();
  const music = page.getByRole('switch', { name: 'Music' });
  await expect(music).toHaveAttribute('aria-checked', 'true');
  await music.tap();
  await expect(music).toHaveAttribute('aria-checked', 'false');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
});

test('the scene stays within its draw call budget', async ({ page }) => {
  await expect.poll(async () => (await debug(page)).drawCalls, { timeout: 15_000 }).toBeGreaterThan(5);
  expect((await debug(page)).drawCalls).toBeLessThan(80);
});
