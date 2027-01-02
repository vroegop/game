/**
 * Makes the pictures for the store page from the running game, so they always show what players get:
 *   npm run store:pictures
 * They land in .store/, which git ignores. Sizes are the ones Google Play asks for.
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type Page } from '@playwright/test';
import sharp from 'sharp';
import { createServer } from 'vite';
import type { Game } from '../../src/core/game.ts';
import type * as Plans from '../../src/core/home/housePlan.ts';
import type * as Grid from '../../src/core/rules/grid.ts';
import type { SaveData } from '../../src/core/save/schema.ts';
import { ROOT } from '../assets/source.ts';

const OUT = path.join(ROOT, '.store');
const PORT = 5199;
const PHONE = { width: 360, height: 640 };
const FEATURE = { width: 1024, height: 500 };

interface Shot {
  /** Instead of a phone: the wide banner above the store page, with the name and without buttons. */
  banner?: true;
  /** Changes the save before the game starts. Runs in the page. */
  save: (save: SaveData) => void;
  /** Changes the running game, after Continue. Runs in the page. */
  game?: (game: Game) => void;
  /** Presses buttons, and waits for what has to be in the picture. */
  then?: (page: Page) => Promise<void>;
}

/** Everything after the first evening, so that the game asks nothing of the player. */
const village = (save: SaveData) => {
  const { player } = save;
  player.items.worn = {
    axe: { id: 'axe3' },
    pick: { id: 'pick3' },
    sword: { id: 'sword3' },
    helmet: { id: 'helmet3' },
    plate: { id: 'plate3' },
    gloves: { id: 'gloves3' },
    legs: { id: 'legs3' },
    boots: { id: 'boots3' },
  };
  player.stock.hasChest = true;
  player.stock.chest = { wood: 60, stone: 60, bar: 20 };
  player.stock.gems = 14;
  player.items.worn.rod = { id: 'rod1' };
  for (const skill of Object.keys(player.xp) as (keyof typeof player.xp)[]) player.xp[skill] = 900;
  player.quests.done = [
    ...(['flint', 'tree', 'pick', 'stone', 'room', 'bed', 'chest', 'sleep', 'meet', 'helper'] as const),
    ...(['smelt', 'forge', 'string', 'fish', 'meal'] as const),
  ];
  player.quests.pinned = 'landmarks';
  player.stock.upgrades = { wood: 3, stone: 3 };
  save.home.surprises.next = 'none';
  save.home.helpers = [{ id: 'fern', errand: null, tired: false, choices: [] }];
};

const SHOTS: Record<string, Shot> = {
  '1-home': { save: village },
  '2-build': {
    save: village,
    then: async (page) => {
      await page.getByRole('button', { name: 'Build', exact: true }).tap({ force: true });
      await page.evaluate(() => (window as unknown as { __game: Game }).__game.home.builder.pick('house'));
      await page.waitForTimeout(3000);
    },
  },
  '3-evening': { save: village, game: (g) => void (g.player.energy.left = 25) },
  '4-fishing': {
    save: village,
    game: (g) => {
      const [spot] = g.home.fishing.spots;
      g.home.hero.place({ x: spot!.x + 0.3, z: spot!.z - spot!.half - 0.9 });
    },
    then: async (page) => {
      await page.getByRole('button', { name: /^Cast/ }).tap({ force: true, timeout: 30_000 });
      await page.waitForFunction(
        () => (window as unknown as { __game: Game }).__game.home.fishing.phase === 'wait',
        null,
        { timeout: 30_000 },
      );
      await page.waitForTimeout(4000);
    },
  },
  '5-fighting': {
    save: village,
    game: (g) => {
      g.home.dungeons.open.add('cellar');
      g.home.comeHome('cellar');
      g.events.emit('entranceOpened', { id: 'cellar' });
    },
    then: async (page) => {
      await page.getByRole('button', { name: 'Go down' }).tap({ force: true });
      await page.waitForFunction(() => {
        const { trip } = (window as unknown as { __game: Game }).__game;
        const door = trip?.plan.passages[0]?.in;
        if (door) trip.hero.place({ x: door.x, z: door.z - 4 });
        return !!door;
      });
      await page.waitForFunction(
        () => ((window as unknown as { __game: Game }).__game.trip?.foes.length ?? 0) > 2,
        null,
        { timeout: 90_000 },
      );
      await page.waitForTimeout(2500);
    },
  },
  banner: {
    banner: true,
    save: village,
    game: (g) => {
      g.player.energy.left = 45;
      // Beside the fire, so the name does not cover the houses.
      const camp = g.home.camps.nearest(g.home.hero.position);
      g.home.hero.place(g.home.freeSpot({ x: camp.x + 1.5, z: camp.z - 1 }));
    },
    then: async (page) => {
      await page.addStyleTag({
        content: `.ui { display: none }
          .title { padding: 60px 0 0 48px; align-items: start; justify-content: start; text-align: left;
            background: linear-gradient(90deg, rgb(29 18 56 / 0.6), transparent 60%) }
          .title h1 { font-size: 118px; max-width: 5em }
          .title .title__line { font-size: 30px }`,
      });
      await page.evaluate(() => {
        const title = document.createElement('div');
        title.className = 'title';
        title.innerHTML =
          '<div><h1></h1><p class="title__line">Build a home.<br>Brave the dungeons.</p></div>';
        title.querySelector('h1')!.textContent = document.title;
        document.querySelector('.app')!.append(title);
      });
    },
  },
  '6-from-above': {
    save: village,
    then: async (page) => {
      await page.getByRole('button', { name: 'Look from above' }).tap({ force: true });
      await page.waitForTimeout(4000);
    },
  },
};

/** Two houses around the fire, the player's own and one for Fern. Runs in the page. */
async function settle(game: string): Promise<void> {
  const g = (window as unknown as Record<string, Game>)[game]!;
  const load = <T>(file: string) => import(/* @vite-ignore */ file) as Promise<T>;
  const { partsOf } = await load<typeof Plans>('/src/core/home/housePlan.ts');
  const { snap } = await load<typeof Grid>('/src/core/rules/grid.ts');
  const { home } = g;
  for (const near of [
    { x: -6, z: -6 },
    { x: 6, z: -6 },
  ]) {
    const at = home.plan.findSpot(near);
    if (!at) continue;
    for (const part of partsOf(at)) home.pieces.add(part);
    home.build('bed', snap('thing', at.x - 1, at.z - 1, 0));
  }
  // The rest of a camp, wherever the ground around the fire is free.
  const camp = home.camps.nearest(home.hero.position);
  const around = [];
  for (let x = -7; x <= 7; x += 2)
    for (let z = -7; z <= 7; z += 2) around.push({ x: camp.x + x, z: camp.z + z });
  around.sort((a, b) => Math.hypot(a.x - camp.x, a.z - camp.z) - Math.hypot(b.x - camp.x, b.z - camp.z));
  for (const id of ['chest', 'light', 'anvil', 'furnace', 'logs', 'barrel', 'light', 'grindstone'] as const) {
    const spot = around
      .filter(({ x, z }) => Math.hypot(x - camp.x, z - camp.z) > 2.5)
      .map(({ x, z }) => snap('thing', x, z, 0))
      .find((at) => !home.problemWith(id, at));
    if (spot) home.build(id, spot);
  }
  // Between the fire and the house, but not so close to the furnace or the chest that their menu opens.
  const menus = home.pieces.list.filter((piece) => piece.id === 'furnace' || piece.id === 'chest');
  const quiet = around
    .sort((a, b) => Math.hypot(a.x - camp.x - 5, a.z - camp.z) - Math.hypot(b.x - camp.x - 5, b.z - camp.z))
    .find((at) => menus.every((piece) => Math.hypot(piece.x - at.x, piece.z - at.z) > 4));
  home.hero.place(home.freeSpot(quiet ?? { x: camp.x + 1.5, z: camp.z - 1 }));
}

async function open(browser: Browser, size: typeof PHONE, scale: number, shot: Shot): Promise<Page> {
  const context = await browser.newContext({
    viewport: size,
    deviceScaleFactor: scale,
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => console.error(e.message));
  await page.goto(`http://localhost:${PORT}/privacy.html`);
  // As text, because the change to the save is a function from this file.
  await page.evaluate(`(async () => {
    const { defaultSave, SAVE_VERSION } = await import('/src/core/save/schema.ts');
    const data = defaultSave();
    data.settings.quality = 'high';
    (${shot.save.toString()})(data);
    const save = { version: SAVE_VERSION, savedAt: Date.now(), data };
    localStorage.setItem('CapacitorStorage.save', JSON.stringify(save));
  })()`);
  await page.goto(`http://localhost:${PORT}/?debug`);
  await page.getByRole('button', { name: 'Continue' }).tap({ timeout: 90_000 });
  await page.evaluate(settle, '__game');
  if (shot.game) await page.evaluate(`(${shot.game.toString()})(window.__game)`);
  // The numbers of ?debug, and arrows to things outside the picture.
  await page.addStyleTag({ content: '.debug, .edge { display: none }' });
  await shot.then?.(page);
  await page.waitForTimeout(4000);
  return page;
}

const server = await createServer({ root: ROOT, logLevel: 'error', server: { port: PORT } });
await server.listen();
const browser = await chromium.launch();
mkdirSync(OUT, { recursive: true });
const only = process.argv[2];
try {
  await sharp(path.join(ROOT, 'public/icon.svg'), { density: 576 })
    .resize(512)
    // Google cuts the corners itself.
    .flatten({ background: '#3a2566' })
    .png()
    .toFile(path.join(OUT, 'icon-512.png'));
  const names = Object.keys(SHOTS).filter((name) => !only || name.includes(only));
  const queue = [...names];
  // Two at a time: there is no graphics card, so more would only wait for each other.
  const work = async () => {
    for (let name = queue.shift(); name; name = queue.shift()) {
      const shot = SHOTS[name]!;
      try {
        const page = await (shot.banner ? open(browser, FEATURE, 1, shot) : open(browser, PHONE, 3, shot));
        const file = path.join(OUT, shot.banner ? 'banner-1024x500.png' : `phone-${name}.png`);
        // Google wants no transparency.
        await sharp(await page.screenshot())
          .removeAlpha()
          .toFile(file);
        await page.context().close();
        console.log(name);
      } catch (e) {
        process.exitCode = 1;
        console.error(name, e);
      }
    }
  };
  await Promise.all([work(), work()]);
} finally {
  await browser.close();
  await server.close();
}
