import { expect, test, type Locator, type Page } from '@playwright/test';
import type { DebugInfo } from '../src/app/debug';
import {
  ENTRY_IDS,
  folkInfo,
  DUNGEONS,
  GREAT_FIRES,
  REPAIRS,
  VILLAGE,
  VILLAGE_STEPS,
  type DungeonId,
  type FolkId,
} from '../src/core/data';
import { newHelper } from '../src/core/home/helpers';
import type { Game } from '../src/core/game';
import { CAMP } from '../src/core/home/island';
import { LANDMARK_SPOTS } from '../src/core/home/layout';
import { JETTY, mooringOf } from '../src/core/home/sea';
import { snap } from '../src/core/rules/grid';
import { defaultSave, SAVE_VERSION, type SaveData } from '../src/core/save/schema';

interface DebugWindow {
  __debug: DebugInfo;
  __game: Game;
}
const debug = (page: Page) => page.evaluate(() => (window as unknown as DebugWindow).__debug);
/** Asks the running game something. The function runs in the page. */
const ask = <T>(page: Page, question: (game: Game) => T) =>
  page.evaluate<T>(`(${question.toString()})(window.__game)`);

/** After the first night there is more to build. */
const FIRST_DAY = ['flint', 'tree', 'pick', 'stone', 'room', 'bed', 'chest', 'sleep'] as const;

const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
});
test.afterEach(() => expect(errors).toEqual([]));

const loaded = (page: Page) =>
  expect(page.getByRole('status', { name: 'Loading' })).toHaveCount(0, { timeout: 40_000 });

/** Opens the game with a save, and presses Continue. */
async function start(page: Page, change: (save: SaveData) => void, minutesAgo = 0): Promise<void> {
  const data = defaultSave();
  // The low setting keeps software rendering on CI fast enough. It does not change the rules.
  data.settings.quality = 'low';
  change(data);
  // Most tests are about players who have seen the first chapters.
  data.player.quests.free ??= true;
  const save = JSON.stringify({ version: SAVE_VERSION, savedAt: Date.now() - minutesAgo * 60_000, data });
  await page.addInitScript((text) => {
    if (!localStorage.getItem('CapacitorStorage.save')) localStorage.setItem('CapacitorStorage.save', text);
  }, save);
  await page.goto('/?debug');
  await loaded(page);
  await page.getByRole('button', { name: 'Continue' }).tap();
}

/** Presses, slides and holds, like a thumb. A thumb may also rest before it slides. */
async function drag(
  page: Page,
  from: [number, number],
  to: [number, number],
  { restMs = 0, holdMs = 0 } = {},
): Promise<void> {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.waitForTimeout(restMs);
  await page.mouse.move(...to, { steps: 5 });
  await page.waitForTimeout(holdMs);
  await page.mouse.up();
}

test('a new player walks with the thumb, and comes back to the same game', async ({ page }) => {
  await page.goto('/?debug');
  await loaded(page);
  await page.getByRole('button', { name: 'Play' }).tap();
  // The story of the isle, which a tap ends.
  await expect(page.getByText('The Great Fire went out, and everyone left.')).toBeVisible();
  await page.getByRole('button', { name: 'Skip' }).tap();
  await expect(page.getByText('Drag to walk')).toBeVisible();
  const before = await ask(page, (g) => ({ ...g.home.hero.position }));

  await drag(page, [180, 560], [180, 660], { holdMs: 900 });
  await expect(page.getByText('Drag to walk')).toHaveCount(0);
  const after = await ask(page, (g) => ({ ...g.home.hero.position }));
  // Down on the page is south-east on the island.
  expect(after.x + after.z).toBeGreaterThan(before.x + before.z + 1);

  await ask(page, (g) => g.player.stock.pick('wood'));
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).tap({ timeout: 40_000 });
  await page.getByRole('button', { name: /^Backpack/ }).tap();
  await expect(page.getByRole('button', { name: 'Wood, 1', exact: true })).toBeVisible();
});

test('builds a wall where the finger puts it', async ({ page }) => {
  await start(page, ({ player }) => {
    player.stock = { ...player.stock, hasChest: true, chest: { wood: 10 } };
  });
  await page.getByRole('button', { name: 'Build', exact: true }).tap();
  await page.locator('[data-piece="wall"]').tap();
  const spot = () => ask(page, (g) => g.home.builder.spot.key);
  const first = await spot();
  await page.waitForTimeout(800);
  await drag(page, [200, 200], [260, 330], { restMs: 600 });
  expect(await spot()).not.toBe(first);

  // Find open ground near the campfire, whatever grows here.
  await ask(page, (g) => {
    const { builder } = g.home;
    for (let i = 0; i < 6 && (i === 0 || builder.problem); i++) builder.tap({ x: -3 + 2 * i, z: 0 });
  });
  await page.getByRole('button', { name: 'Place' }).tap();
  await expect.poll(() => ask(page, (g) => g.home.pieces.list.length)).toBe(1);
  expect(await ask(page, (g) => g.player.stock.count('wood'))).toBe(8);

  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Build', exact: true })).toBeVisible();
});

test('builds the first house from one plan, with wood that the player brings', async ({ page }) => {
  await start(page, ({ player }) => {
    player.quests = { counts: {}, done: ['flint', 'tree', 'pick', 'stone'], pinned: 'room' };
    player.stock = { ...player.stock, pack: { wood: 10 } };
  });
  await page.getByRole('button', { name: 'Build', exact: true }).tap({ force: true });
  await expect(page.locator('[data-piece="house"]')).toHaveAttribute('aria-pressed', 'true');
  // On the first day only a house shows.
  await expect(page.locator('[data-piece]')).toHaveCount(4);
  await expect(page.getByRole('button', { name: 'Everything to build' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Build here' }).tap();
  const beside = () =>
    ask(page, (g) => {
      const { x, z } = g.home.plan.at!;
      g.home.hero.place(g.home.freeSpot({ x, z: z + 3 }));
    });
  await beside();
  await expect.poll(() => ask(page, (g) => g.home.pieces.list.length), { timeout: 20_000 }).toBe(5);
  await ask(page, (g) => void (g.player.stock.pack.wood = 6));
  await expect(page.getByRole('button', { name: /^Current quest: Put your bed inside/ })).toBeVisible({
    timeout: 20_000,
  });
});

test('keeps saying what to do, and names the wood for the copper bars', async ({ page }) => {
  await start(page, ({ player, home }) => {
    player.quests.done = ['flint', 'tree', 'pick', 'stone', 'room', 'bed', 'chest', 'sleep'];
    player.quests.pinned = 'smelt';
    player.stock = { ...player.stock, hasChest: true, chest: { ore: 15 } };
    const furnace = { queue: [], left: 0, out: [] };
    home.pieces = [{ id: 'furnace', ...snap('thing', 1, 1, 0), furnace }];
  });
  const step = page.locator('.next-step');
  await expect(step).toHaveText('Get 5 wood');
  // Longer than the arrow of later quests stays.
  await page.waitForTimeout(10_000);
  await expect(page.getByText('Smelt five copper bars')).toBeInViewport();
  await expect(step).toBeInViewport();
  await ask(page, (g) => void (g.player.stock.chest.wood = 5));
  await ask(page, (g) => g.events.emit('changed', undefined));
  await expect(step).toHaveText('Bring it to the furnace');
});

test('makes the anvil better, so that it saves bars', async ({ page }) => {
  await start(page, ({ player, home }) => {
    player.items.worn = { axe: { id: 'axe2' }, pick: { id: 'pick2' } };
    player.quests = { counts: {}, done: [...FIRST_DAY, 'smelt', 'forge'], pinned: 'betteranvil' };
    player.stock = { ...player.stock, hasChest: true, chest: { stone: 15, bar: 20 } };
    home.pieces = [
      { id: 'chest', ...snap('thing', 5, 3, 0) },
      { id: 'anvil', ...snap('thing', 1, 1, 0) },
    ];
    home.hero = { x: 1, z: 2.6, aboard: false };
  });
  await page.getByRole('button', { name: 'Forge', exact: true }).tap({ force: true });
  const sheet = page.getByRole('dialog', { name: 'Anvil' });
  await sheet.getByRole('button', { name: /^Better anvil: saves 5% of your bars/ }).tap();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByText('Saves 5% of your bars')).toBeVisible();
  await page.getByRole('button', { name: 'Forge', exact: true }).tap({ force: true });
  await expect(sheet.getByText('Saves 10%, now 5%')).toBeVisible();
});

test('names what is missing when something costs too much', async ({ page }) => {
  await start(page, ({ player, home }) => {
    player.quests = { counts: {}, done: [...FIRST_DAY, 'smelt', 'forge'], pinned: 'betteranvil' };
    player.stock = { ...player.stock, hasChest: true, chest: { wood: 8, bar: 1, stone: 6 } };
    home.pieces = [
      { id: 'chest', ...snap('thing', 5, 3, 0) },
      { id: 'anvil', ...snap('thing', 1, 1, 0) },
    ];
    home.hero = { x: 1, z: 2.6, aboard: false };
  });
  await page.getByRole('button', { name: 'Forge', exact: true }).tap({ force: true });
  const sheet = page.getByRole('dialog', { name: 'Anvil' });
  await sheet.getByRole('tab', { name: 'Magic' }).tap();
  // Playwright waits for a button that is switched off, but a thumb does not.
  await sheet.getByRole('button', { name: /^(Make|Forge) Staff/ }).tap({ force: true });
  const card = page.locator('.price-card');
  await expect(card).toContainText('1 more copper bar');
  await expect(card).toContainText('1 of 2');
  await expect(card).toContainText('Wood');
  // The back button closes the card first.
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
  await expect(sheet).toBeVisible();
});

test('shows where a campfire lets the player build, and what comes first', async ({ page }) => {
  await start(page, ({ player }) => {
    player.quests.done = [...FIRST_DAY];
    player.stock = { ...player.stock, hasChest: true, chest: { wood: 20, stone: 20 } };
  });
  await page.getByRole('button', { name: 'Build', exact: true }).tap({ force: true });
  await page.getByRole('button', { name: 'Everything to build' }).tap();
  const menu = page.getByRole('dialog', { name: 'Build' });
  await menu.getByRole('tab', { name: 'Furniture' }).tap();
  await expect(menu.locator('[data-piece="armchair"]')).toBeInViewport();
  await expect(menu.locator('[data-piece="wall"]')).toHaveCount(0);
  await menu.getByRole('tab', { name: 'Kitchen' }).tap();
  // Escape is the back button of Android, and closes only the menu.
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await page.getByRole('button', { name: 'Everything to build' }).tap();
  await menu.getByRole('tab', { name: 'Furniture' }).tap();
  await menu.getByRole('tab', { name: 'Kitchen' }).tap();
  await menu.locator('[data-piece="barrel"]').tap();
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'First a house with your bed here' })).toBeDisabled();
  await page.keyboard.press('Escape');

  // Far from every fire, a new campfire is the first choice.
  await ask(page, (g) => g.home.hero.place(g.home.freeSpot({ x: 40, z: 0 })));
  await page.getByRole('button', { name: 'Build', exact: true }).tap({ force: true });
  await expect(page.locator('[data-piece="campfire"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-piece="wall"]').tap();
  await expect(page.getByRole('button', { name: 'Too far from a campfire' })).toBeDisabled();
});

test('an old save has the styles that its skills earned, and a wall changes with one tap', async ({
  page,
}) => {
  await start(page, ({ player, home }) => {
    player.quests.done = [...FIRST_DAY];
    player.stock = { ...player.stock, hasChest: true, chest: { stone: 10 } };
    // Mining level 10: enough for stone, not for gold.
    player.xp.mining = 1100;
    home.pieces = [{ id: 'wall', ...snap('edge', -3, 0, 0) }];
  });
  await page.getByRole('button', { name: 'Build', exact: true }).tap({ force: true });
  // What is open, and what opens next.
  await expect(page.getByRole('radio', { name: /^Oak wall.*woodcutting level 10/ })).toBeVisible();
  await expect(page.getByRole('radio', { name: /^Golden wall/ })).toHaveCount(0);
  await page.getByRole('radio', { name: /^Stone wall/ }).tap();
  await expect(page.getByText('Enough for 3')).toBeVisible();
  await ask(page, (g) => g.home.builder.tap({ x: -3, z: 0 }));
  await page.getByRole('button', { name: 'Place' }).tap();
  await expect.poll(() => ask(page, (g) => g.home.pieces.list.map((p) => p.id))).toEqual(['wallStone']);
  expect(await ask(page, (g) => g.player.stock.count('wood'))).toBe(2);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: /^Backpack/ }).tap();
  await page.getByRole('tab', { name: 'Skills' }).tap();
  await expect(page.getByText('Level 15 opens: Geodes in large deposits')).toBeVisible();
  await page.getByRole('button', { name: /^Mining/ }).tap();
  await expect(page.getByLabel('Stone house, open')).toBeVisible();
});

test('picks up what stands there, and builds another one like it', async ({ page }) => {
  await start(page, ({ player, home }) => {
    player.quests.done = [...FIRST_DAY];
    player.stock = { ...player.stock, hasChest: true, chest: { wood: 10 } };
    home.pieces = [{ id: 'wall', ...snap('edge', -3, 0, 0) }];
  });
  await page.getByRole('button', { name: 'Build', exact: true }).tap({ force: true });
  await ask(page, (g) => g.home.builder.tap({ x: -3, z: 0 }));
  await expect(page.getByRole('button', { name: 'Take back' })).toBeVisible();
  await page.getByRole('button', { name: 'Build another' }).tap();
  await page.getByRole('button', { name: 'Place' }).tap();
  await expect.poll(() => ask(page, (g) => g.home.pieces.list.map((p) => p.id))).toEqual(['wall', 'wall']);
});

/** Puts the hero in front of the way down. */
const standBefore = (page: Page, id: DungeonId) =>
  page.evaluate(
    ([x, z]) => (window as unknown as DebugWindow).__game.home.hero.place({ x: x + 3.2, z: z + 3.2 }),
    DUNGEONS[id].at,
  );

test('clears the rubble, goes down into a dungeon, and comes home up the stairs', async ({ page }) => {
  await start(page, ({ player }) => {
    player.items.worn = { axe: { id: 'axe1' }, pick: { id: 'pick1' } };
  });
  await standBefore(page, 'cellar');
  // The button breathes, which counts as moving.
  await page.getByRole('button', { name: 'Clear the rubble' }).tap({ force: true });
  // Nobody has to wait for Rattle, and gems make it faster.
  await expect.poll(() => ask(page, (g) => g.home.dungeons.rubbleOf('cellar'))).toBeLessThan(1);
  await ask(page, (g) => g.player.stock.addGems(6));
  await page.getByRole('button', { name: 'Hurry it up' }).tap({ force: true });
  const sheet = page.getByRole('dialog', { name: 'The Rattling Cellar' });
  await expect(sheet.getByText('Rattle clears the rubble')).toBeVisible();
  await sheet.getByRole('button', { name: /^Finish now for/ }).tap();
  await sheet.getByRole('button', { name: 'Go down' }).tap();
  await expect(page.getByRole('img', { name: '5 of 5 hearts' })).toBeVisible({ timeout: 20_000 });
  await loaded(page);

  await page.getByRole('button', { name: 'Strike' }).tap();
  await expect.poll(() => ask(page, (g) => g.trip!.hero.busy)).toBe(true);
  expect((await debug(page)).drawCalls).toBeLessThan(80);

  // Going up takes a second tap, because it ends the trip.
  await ask(page, (g) => (g.trip!.gemCount = 4));
  await page.getByRole('button', { name: 'Go up', exact: true }).tap();
  await page.getByRole('button', { name: 'Go up now' }).tap();
  await expect(page.getByRole('heading', { name: 'Safely home' })).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Back to the light' }).tap();
  await expect(page.getByRole('button', { name: /^Current quest/ })).toBeVisible({ timeout: 20_000 });
  expect(await ask(page, (g) => g.player.stock.gems)).toBeGreaterThanOrEqual(4);
});

/** Straight down the stairs. */
async function goDown(page: Page): Promise<void> {
  await ask(page, (g) => g.home.dungeons.clear('cellar'));
  await standBefore(page, 'cellar');
  await ask(page, (g) => g.events.emit('entranceOpened', { id: 'cellar' }));
  await page
    .getByRole('dialog', { name: 'The Rattling Cellar' })
    .getByRole('button', { name: 'Go down' })
    .tap();
  await expect(page.getByRole('button', { name: 'Strike' })).toBeVisible({ timeout: 20_000 });
  await loaded(page);
}
/** Puts the hero behind the door of a room, as if every one before it is beaten. */
const enterRoom = (page: Page, room: number) =>
  page.evaluate((n) => {
    const trip = (window as unknown as DebugWindow).__game.trip!;
    // Counted in rooms with skeletons, because the first ones only have a puzzle.
    const fights = trip.plan.rooms.flatMap(({ kind }, i) =>
      kind === 'room' || kind === 'throne' ? [i] : [],
    );
    const at = fights[n - 1]!;
    trip.done.add(trip.plan.passages.find(({ to }) => to === at)!.from);
    trip.safe = 1e6;
    const { x0, x1, z0, z1 } = trip.plan.rooms[at]!;
    trip.hero.place({ x: (x0 + x1) / 2, z: (z0 + z1) / 2 });
  }, room);

test('takes the bow in a fight, and shoots an arrow', async ({ page }) => {
  await start(page, ({ player }) => {
    player.items.worn = { axe: { id: 'axe4' }, sword: { id: 'sword4' }, bow: { id: 'bow2' } };
    player.stock.pack = { arrow: 12 };
  });
  await goDown(page);
  await page.getByRole('button', { name: 'Take your bow' }).tap();
  await expect.poll(() => ask(page, (g) => g.trip!.weapon)).toBe('bow');
  await enterRoom(page, 1);
  // Without anybody in sight no arrow is wasted.
  await expect.poll(() => ask(page, (g) => g.trip!.target !== null), { timeout: 20_000 }).toBe(true);
  await page.getByRole('button', { name: 'Strike' }).tap();
  await expect.poll(() => ask(page, (g) => g.trip!.shotsLeft())).toBe(11);
});

test('chooses a spell before a room, and casts it with a rune', async ({ page }) => {
  await start(page, ({ player }) => {
    player.items.worn = { axe: { id: 'axe4' }, sword: { id: 'sword4' }, staff: { id: 'staff2' } };
    player.stock.pack = { rune: 12 };
    player.xp.magic = 1e6;
  });
  await goDown(page);
  await page.getByRole('button', { name: 'Take your staff' }).tap();
  await page.getByRole('radio', { name: 'Ice' }).tap();
  await expect.poll(() => ask(page, (g) => g.trip!.spell)).toBe('ice');
  await enterRoom(page, 1);
  await expect.poll(() => ask(page, (g) => g.trip!.target !== null), { timeout: 20_000 }).toBe(true);
  await page.getByRole('button', { name: 'Strike' }).tap();
  await expect.poll(() => ask(page, (g) => g.trip!.shotsLeft())).toBe(11);
  await expect(page.getByRole('radio', { name: 'Ice' })).toHaveCount(0);
});

test('tells what helpers did in the meantime, and settings stick', async ({ page }) => {
  const report = page.getByRole('dialog', { name: 'Welcome back' });
  await start(
    page,
    ({ player, home }) => {
      player.stock = { ...player.stock, hasChest: true };
      const errand = { way: 'woods', goods: { wood: 12 }, left: 50 } as const;
      home.helpers = [{ ...newHelper('fern'), errand, tired: true }];
      home.pieces = [{ id: 'chest', ...snap('thing', 1, 1, 0) }];
    },
    60,
  );
  await expect(report).toContainText('Fern is back');
  await report.getByRole('button', { name: 'Good' }).tap();
  await expect(report).toHaveCount(0);

  await page.getByRole('button', { name: /^Backpack/ }).tap();
  await page.getByRole('tab', { name: 'Settings' }).tap();
  const vibration = page.getByRole('switch', { name: 'Vibration' });
  await expect(vibration).toHaveAttribute('aria-checked', 'true');
  await vibration.tap();
  await expect(vibration).toHaveAttribute('aria-checked', 'false');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Settings' })).toHaveCount(0);
  expect((await debug(page)).drawCalls).toBeLessThan(80);
});

test('sends a helper out with one tap, and takes what they bring with another', async ({ page }) => {
  await start(page, ({ player, home }) => {
    player.stock = { ...player.stock, hasChest: true };
    player.quests = { ...player.quests, counts: { stone: 1 } };
    home.helpers = [newHelper('fern')];
    home.pieces = [{ id: 'chest', ...snap('thing', 1, 1, 0) }];
  });
  const visit = () =>
    ask(page, ({ home }) => {
      const { x, z } = home.helpers[0]!.body.position;
      home.hero.place({ x: x + 1, z: z + 0.6 });
    });
  await expect.poll(() => ask(page, (g) => g.home.helpers[0]!.choices.length)).toBe(3);
  await visit();
  const menu = page.getByRole('region', { name: 'Fern' });
  await expect(menu.getByRole('button', { name: /^The / })).toHaveCount(3);
  await menu.getByRole('button', { name: /^The woods/ }).tap();
  await expect(menu).toHaveCount(0);
  await page.getByRole('button', { name: 'Helpers' }).tap();
  const sheet = page.getByRole('dialog', { name: 'Helpers' });
  await expect(sheet.getByRole('status').first()).toContainText('woods');
  await page.keyboard.press('Escape');

  await ask(page, (g) => void (g.home.helpers[0]!.errand!.left = 0.1));
  await expect.poll(() => ask(page, (g) => !g.home.helpers[0]!.body.hidden)).toBe(true);
  await visit();
  await menu.getByRole('button', { name: /Take/ }).tap();
  await expect.poll(() => ask(page, (g) => g.player.stock.count('wood'))).toBeGreaterThan(5);
  await expect.poll(() => ask(page, (g) => g.home.helpers[0]!.asleep), { timeout: 30_000 }).toBe(true);
});

test('finds Fern by the smoke, and promises them a home', async ({ page }) => {
  await start(page, ({ player }) => {
    player.quests.done = ['flint', 'tree', 'pick', 'stone', 'chest', 'room', 'bed', 'sleep'];
    player.quests.pinned = 'meet';
  });
  await expect(page.getByRole('button', { name: /^Current quest: Find out whose smoke/ })).toBeVisible();
  await ask(page, (g) => {
    const { x, z } = g.home.strangers.list[0]!.body.position;
    g.home.hero.place({ x: x + 2, z });
  });
  await page.getByRole('button', { name: 'Say hello' }).tap({ force: true });
  const talk = page.getByRole('dialog', { name: 'Fern' });
  await talk.getByRole('button', { name: 'I will build you a home' }).tap();
  await expect(talk).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Talk to Fern' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Current quest: Build a home for Fern/ })).toBeVisible();
  expect(await ask(page, (g) => g.save().home.promised)).toEqual(['fern']);
});

/** After the first copper tool, with the Great Fire at one of its steps. */
function village({ player, home }: SaveData, step: number, living: readonly FolkId[]): void {
  const [spot] = GREAT_FIRES.home.spots;
  const now = GREAT_FIRES.home.steps[step];
  home.greatFires.home = {
    ...spot!,
    step,
    left: now && 'bring' in now ? { ...now.bring } : {},
    blows: now && 'blows' in now ? now.blows : 0,
  };
  home.folk.living = living.map((id) => ({ id, done: 0, favor: { index: 0, n: 5 }, last: null }));
  player.quests = {
    counts: { forge: 1, fire: step },
    done: [...FIRST_DAY, 'smelt', 'forge', 'embers'],
    pinned: 'mendLighthouse',
  };
}

test('Poppy comes back to the Great Fire and says what they want in a home', async ({ page }) => {
  await start(page, (save) => village(save, 2, []));
  await page.evaluate(({ x, z }) => {
    (window as unknown as DebugWindow).__game.home.hero.place({ x: x + 1.6, z: z + 1.4 });
  }, folkInfo('poppy').camp);
  await page.getByRole('button', { name: 'Say hello' }).tap({ force: true });
  const sheet = page.getByRole('dialog');
  await expect(sheet).toContainText('A table to cook on');
  await sheet.getByRole('button', { name: 'I will build it' }).tap();
  await expect(sheet).toHaveCount(0);
  await expect.poll(() => ask(page, (g) => g.home.folk.camper('poppy')?.promised)).toBe(true);
});

test('does a request from the board, and the neighbour likes the player more', async ({ page }) => {
  await start(page, (save) => {
    village(save, 3, ['poppy']);
    save.player.stock = { ...save.player.stock, hasChest: true, chest: { wood: 12 } };
  });
  await ask(page, ({ home }) =>
    home.hero.place({ x: home.greatFire.board.x + 0.8, z: home.greatFire.board.z + 1.5 }),
  );
  await page.getByRole('button', { name: 'Read the board' }).tap({ force: true });
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: 'Give 5 wood' }).tap();
  await expect(sheet).toContainText('Done');
  await expect(sheet.getByRole('img', { name: '1 of 5 hearts' })).toBeVisible();
  expect(await ask(page, (g) => g.player.stock.count('wood'))).toBe(7);
});

test('lights the Great Fire with everyone around it', async ({ page }) => {
  await start(page, (save) => village(save, 5, ['poppy', 'torben', 'wren']));
  await ask(page, ({ home }) => home.hero.place({ x: home.greatFire.x + 1, z: home.greatFire.z + 3.8 }));
  await page.getByRole('button', { name: 'Light the Great Fire' }).tap({ force: true });
  await expect(page.getByText('The Great Fire burns!')).toBeVisible({ timeout: 15_000 });
  expect(await ask(page, (g) => g.home.greatFire.isLit)).toBe(true);
});

test('finds the fire of another island, and its page in the book of fires', async ({ page }) => {
  await start(page, (save) => {
    village(save, 6, ['poppy', 'torben', 'wren']);
    save.player.quests.free = true;
  });
  await ask(page, ({ home }) => {
    const { x, z } = home.greatFires.of('golden');
    home.hero.place({ x: x + 1.5, z: z + 3 });
  });
  await expect(page.getByText('You found the Sun Bowl')).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Backpack, skills and settings' }).tap({ force: true });
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('tab', { name: 'Book' }).tap();
  await sheet.getByRole('button', { name: /^Great Fires/ }).tap();
  await sheet.getByRole('tab', { name: /Sun Bowl/ }).tap();
  await expect(sheet.getByRole('tabpanel', { name: 'The Sun Bowl' })).toContainText('These pages are burnt');
  await expect(sheet).toContainText('1 of 4 fires burn');
});

test('goes on at sea where the player left, and finds the whole world on one map', async ({ page }) => {
  await start(page, ({ player, home }) => {
    player.quests.done = ['flint', 'tree', 'pick', 'stone', 'chest', 'room', 'bed', 'sleep'];
    home.dock = {};
    home.boat = { id: 'sailboat', x: -95, z: 35, heading: 0, level: 0, damaged: false };
    home.hero = { x: -95, z: 35, aboard: true };
  });
  expect(await ask(page, (g) => g.home.boat.aboard)).toBe(true);
  await page.getByRole('button', { name: 'Map', exact: true }).tap();
  await expect(page.getByRole('img', { name: 'Map of the world' })).toBeVisible();
  await page.getByRole('button', { name: 'Look closer' }).tap();
  await expect(page.getByRole('button', { name: 'Whole map' })).toBeVisible();
});

test('drags and zooms the map, and finds the way back to the player', async ({ page }) => {
  await start(page, ({ player, home }) => {
    player.quests.done = [...FIRST_DAY];
    home.map.found = ['oak', 'mill'];
  });
  await ask(page, (g) => g.home.explorer.reveal({ x: 60, z: 0 }, 200));
  await page.getByRole('button', { name: 'Map', exact: true }).tap();
  const map = page.locator('.map');
  await expect(map).toBeVisible();
  await page.getByRole('button', { name: 'Look closer' }).tap();
  await expect(page.getByRole('button', { name: 'Whole map' })).toBeVisible();
  const back = page.getByRole('button', { name: 'Back to where you are' });
  await expect(back).toHaveCount(0);

  const cdp = await page.context().newCDPSession(page);
  const half = () => map.evaluate((e) => 1 / Number(e.style.getPropertyValue('--map-by')));
  // It has settled when it no longer zooms.
  await expect(async () => {
    const before = await half();
    await page.waitForTimeout(150);
    expect(await half()).toBe(before);
  }).toPass();
  const drag = async (from: [number, number][], to: [number, number][]) => {
    const box = (await map.boundingBox())!;
    const at = (k: number) =>
      from.map(([x, y], id) => ({
        x: box.x + (x + (to[id]![0] - x) * k) * box.width,
        y: box.y + (y + (to[id]![1] - y) * k) * box.height,
        id,
      }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
    for (let i = 1; i <= 5; i++)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(i / 5) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  // Starting on the sign of the mill, which chooses nothing.
  const mill = map.getByRole('button', { name: 'The Red Mill' });
  const [sign, box] = [(await mill.boundingBox())!, (await map.boundingBox())!];
  const x = (sign.x + sign.width / 2 - box.x) / box.width;
  const y = (sign.y + sign.height / 2 - box.y) / box.height;
  await drag([[x, y]], [[x - 0.5, y - 0.1]]);
  await expect(back).toBeVisible();
  await expect(mill).toHaveAttribute('aria-pressed', 'false');

  const before = await half();
  await drag(
    [
      [0.45, 0.5],
      [0.55, 0.5],
    ],
    [
      [0.35, 0.5],
      [0.65, 0.5],
    ],
  );
  expect(await half()).toBeLessThan(before * 0.8);
  await back.tap();
  await expect(back).toHaveCount(0);
});

test('moves quickly to a landmark from the map, for gems', async ({ page }) => {
  await start(page, ({ player, home }) => {
    player.quests.done = [...FIRST_DAY];
    player.stock.gems = 8;
    home.map.found = ['oak'];
  });
  await page.getByRole('button', { name: 'Map', exact: true }).tap();
  const places = page.getByRole('group', { name: 'Places to move to' });
  await places.getByRole('button', { name: 'The Great Oak' }).tap();
  await page.getByRole('button', { name: /^Go to the Great Oak/ }).tap();
  await expect.poll(() => ask(page, (g) => g.home.hero.position.x)).toBeGreaterThan(150);
  await loaded(page);
  expect(await ask(page, (g) => [g.player.stock.gems, g.home.quickMoves.price])).toEqual([3, 10]);
  // The way back costs more than what is left.
  await page.getByRole('button', { name: 'Map', exact: true }).tap();
  await places.getByRole('button').first().tap();
  await expect(page.getByText(/You need 7 more gems/)).toBeVisible();
});

test('shows the wind and a small map at sea, which can be closed and opened again', async ({ page }) => {
  await start(page, ({ player, home }) => {
    player.quests.done = [...FIRST_DAY];
    home.dock = {};
    home.boat = { id: 'sailboat', x: -95, z: 35, heading: 0, level: 0, damaged: false };
    home.hero = { x: -95, z: 35, aboard: true };
  });
  const map = page.getByRole('img', { name: 'Map of the sea around you' });
  await expect(map).toBeVisible();
  await expect(page.getByRole('img', { name: 'Wind direction' })).toBeVisible();
  await page.getByRole('button', { name: 'Hide the small map' }).tap();
  await expect(map).toHaveCount(0);
  await page.getByRole('button', { name: 'Show the small map' }).tap();
  await expect(map).toBeVisible();
  expect((await debug(page)).drawCalls).toBeLessThan(80);
});

test('steers with the rudder and the sail, which stay as the thumb leaves them', async ({ page }) => {
  await start(page, ({ player, home }) => {
    player.quests.done = [...FIRST_DAY];
    home.dock = {};
    home.boat = { id: 'sailboat', x: -95, z: 35, heading: 0, level: 0, damaged: false };
    home.hero = { x: -95, z: 35, aboard: true };
  });
  await expect(page.getByText('Up for sail, sideways to steer')).toBeVisible();
  await drag(page, [200, 520], [200, 455], { holdMs: 200 });
  // On a slow computer the thumb stays up long enough to set the full sail too.
  await expect(page.getByRole('button', { name: /^(Half|Full) sail$/ })).toBeVisible();
  const set = await ask(page, (g) => g.home.boat.sail);
  const heading = await ask(page, (g) => g.home.boat.body.heading);
  await drag(page, [200, 520], [270, 520], { holdMs: 300 });
  expect(await ask(page, (g) => g.home.boat.helm)).toBe(1);
  await expect.poll(() => ask(page, (g) => g.home.boat.body.heading)).toBeLessThan(heading - 0.3);
  await page.getByRole('button', { name: 'Rudder straight' }).tap();
  await expect.poll(() => ask(page, (g) => g.home.boat.rudder)).toBe(0);
  expect(await ask(page, (g) => g.home.boat.sail)).toBe(set);
  if (set === 1) await page.getByRole('button', { name: 'Half sail' }).tap();
  await page.getByRole('button', { name: 'Full sail' }).tap();
  await expect(page.getByRole('button', { name: 'No sail' })).toBeVisible();
});

test('repairs, loads and upgrades a boat at the dock', async ({ page }) => {
  await start(page, ({ player, home }) => {
    player.quests.done = [...FIRST_DAY, 'dock', 'sail'];
    player.quests.pinned = 'outfit';
    Object.assign(player.stock, { hasChest: true, pack: {}, chest: { wood: 42, oak: 20, bar: 8 } });
    home.dock = {};
    home.boat = { id: 'raft', ...mooringOf('raft'), level: 0, damaged: true };
    home.hero = { ...JETTY, aboard: false };
  });
  await page.getByRole('button', { name: 'Ship' }).tap();
  const sheet = page.getByRole('dialog', { name: 'Your raft' });
  await sheet.getByRole('button', { name: 'Repair' }).tap();
  await expect(sheet.getByText('Damaged by the storm')).toHaveCount(0);
  await sheet.getByRole('tab', { name: 'Cargo' }).tap();
  await sheet.getByRole('radio', { name: '10' }).tap();
  await sheet.getByRole('button', { name: 'Bring wood on board' }).tap();
  expect(await ask(page, (g) => g.player.stock.hold.wood)).toBe(10);
  await sheet.getByRole('radio', { name: 'Backpack' }).tap();
  await sheet.getByRole('button', { name: 'Take all' }).tap();
  expect(await ask(page, (g) => [g.player.stock.hold.wood, g.player.stock.pack.wood])).toEqual([0, 10]);
  await sheet.getByRole('tab', { name: 'Repair and upgrade' }).tap();
  await sheet.getByRole('button', { name: 'A larger sail' }).tap();
  await expect(page.getByText('A larger sail')).toBeVisible();
  expect(await ask(page, (g) => g.home.boat.level)).toBe(1);
});

test('pinches to look from above, walks there, and comes closer again', async ({ page }) => {
  await start(page, ({ player }) => {
    player.quests.done = ['flint', 'tree', 'pick', 'stone', 'chest', 'room', 'bed', 'sleep'];
  });
  const touch = await page.context().newCDPSession(page);
  const fingers = (type: 'touchStart' | 'touchMove', apart: number) =>
    touch.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: [-1, 1].map((side, id) => ({ x: 200 + side * apart, y: 450, id })),
    });
  await fingers('touchStart', 140);
  for (let apart = 130; apart >= 60; apart -= 10) await fingers('touchMove', apart);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const closer = page.getByRole('button', { name: 'Come closer' });
  await expect(closer).toBeVisible();
  await expect(page.getByRole('img', { name: 'Your camp' })).toBeVisible();

  const before = await ask(page, (g) => ({ ...g.home.hero.position }));
  await drag(page, [180, 560], [180, 660], { holdMs: 900 });
  const after = await ask(page, (g) => ({ ...g.home.hero.position }));
  expect(after.x + after.z).toBeGreaterThan(before.x + before.z + 1);
  expect((await debug(page)).drawCalls).toBeLessThan(80);

  await closer.tap();
  await expect(page.getByRole('button', { name: 'Look from above' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Your camp' })).toHaveCount(0);
  await page.mouse.move(200, 450);
  await page.mouse.wheel(0, 100);
  await expect(closer).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(closer).toHaveCount(0);
});

test('shows the isle from above on the second morning, and then the way to copper', async ({ page }) => {
  await start(page, ({ player, home }) => {
    player.quests = { counts: {}, done: FIRST_DAY.slice(0, -1), pinned: 'sleep', free: false };
    home.pieces = [];
  });
  await ask(page, (g) => g.player.reach('sleep'));
  const words = page.getByText('A whole isle to bring back to life.');
  await expect(words).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: 'Skip' })).toHaveCount(0, { timeout: 40_000 });
  await expect(page.getByText('There is copper in these rocks')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Map', exact: true })).toBeVisible();
  expect(await ask(page, (g) => g.home.sheetOpen)).toBe(false);
});

test('shows a new player one chapter at a time, and everything to who asks for it', async ({ page }) => {
  await start(page, ({ player }) => {
    player.items.worn = { axe: { id: 'axe2' }, pick: { id: 'pick1' } };
    player.quests = {
      counts: { forge: 1 },
      done: [...FIRST_DAY, 'smelt', 'forge'],
      pinned: 'embers',
      free: false,
    };
  });
  const quest = page.getByRole('button', { name: /^Current quest: Clear the old Great Fire/ });
  await expect(quest).toBeInViewport({ ratio: 1, timeout: 20_000 });
  await expect(page.getByRole('switch', { name: 'Automatic work' })).toHaveCount(0);
  await quest.tap({ force: true });
  const sheet = page.getByRole('dialog', { name: 'Quests' });
  await expect(sheet.getByRole('heading', { name: 'Smoke on the horizon' })).toBeVisible();
  await expect(sheet.locator('.quest-card')).toHaveCount(3);
  await sheet.getByRole('button', { name: 'I know the game. Show every quest' }).tap();
  await sheet.getByRole('radio', { name: 'All open' }).tap();
  await sheet.getByRole('button', { name: /^Dungeons/ }).tap();
  await expect(sheet.getByRole('button', { name: /^Clear the way down/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('switch', { name: 'Automatic work' })).toBeVisible();
  await page.getByRole('button', { name: /^Backpack/ }).tap();
  await expect(page.getByRole('tab')).toHaveText(['Pack', 'Gear', 'Skills', 'Book', 'Settings']);
});

test('shows what is left of a quest, and follows it from there', async ({ page }) => {
  await start(page, ({ player, home }) => {
    player.items.worn = { axe: { id: 'axe1' }, pick: { id: 'pick1' } };
    player.quests = { counts: {}, done: [...FIRST_DAY], pinned: 'smelt' };
    player.stock = { ...player.stock, hasChest: true, chest: { wood: 5 } };
    home.repairs = { mill: { step: 1, left: { wood: 12 }, blows: 0 } };
  });
  const quest = page.getByRole('button', { name: /^Current quest: Smelt/ });
  // It slides in from above the page, where a tap would miss it.
  await expect(quest).toBeInViewport({ ratio: 1, timeout: 20_000 });
  await quest.tap({ force: true });
  const sheet = page.getByRole('dialog', { name: 'Quests' });
  await expect(sheet.getByText('Build a furnace', { exact: true })).toBeVisible();
  await sheet.getByRole('button', { name: /^Make the red mill turn/ }).tap();
  await expect(sheet.locator('.quest-card--open .todo li')).toHaveText([
    /Cut up the old sails/,
    /Bring.*12 wood/,
    /A helper builds with it/,
    /Bring.*4 copper bar/,
    /A helper builds with it/,
    /Release the brake/,
  ]);
  await expect(sheet.locator('.quest-card--open .quest-card__next')).toContainText('7 wood');
  await sheet.getByRole('button', { name: 'Follow this quest' }).tap();
  await expect(page.getByRole('button', { name: /^Current quest: Make the red mill turn/ })).toBeVisible();
  await expect(page.locator('.next-step')).toContainText('7 wood');
});

test('repairs a ruin with the button and what is in the chest', async ({ page }) => {
  await start(page, ({ player, home }) => {
    player.items.worn = { axe: { id: 'axe1' }, pick: { id: 'pick1' } };
    player.quests = {
      counts: {},
      done: ['flint', 'tree', 'pick', 'stone', 'chest', 'room', 'bed', 'sleep'],
      pinned: 'landmarks',
    };
    player.stock = { ...player.stock, hasChest: true, chest: { wood: 10, bar: 4 } };
    home.repairs = { mill: { step: 1, left: { wood: 3 }, blows: 0 } };
    home.helpers = [newHelper('fern')];
  });
  // Beside the mill, wherever it stands.
  await ask(page, (g) => {
    const { hero, repairs, plants } = g.home;
    const mill = plants.scenery.find((thing) => thing.id === 'mill')!;
    const edge = repairs.edgeOf('mill', { x: mill.x + 9, z: mill.z });
    hero.place({ x: edge.x + 0.8, z: edge.z });
  });
  // The helper builds with the wood and with the copper. They are quick here.
  const quickly = () =>
    ask(page, (g) => {
      for (const build of g.home.crew.list) build.left = Math.min(build.left, 0.2);
      return g.home.repairs.stepOf('mill');
    });
  await expect.poll(quickly, { timeout: 30_000 }).toBe(3);
  await expect(page.locator('.reward-sign')).toContainText('One more meal every day');
  await page.getByRole('button', { name: 'Release the brake' }).tap({ force: true, timeout: 30_000 });
  await expect(page.getByText('The mill turns again')).toBeVisible({ timeout: 20_000 });
  expect(await ask(page, (g) => g.home.repairs.isDone('mill'))).toBe(true);
  expect(await ask(page, (g) => g.player.stock.count('wood'))).toBe(7);
  await page.locator('.map-button').tap({ force: true });
  await expect(page.locator('.gift--has')).toContainText('One more meal every day');
});

test('sends a helper down the mine, empties the cart and sets a stone', async ({ page }) => {
  await start(page, ({ player, home }) => {
    player.quests = {
      counts: { forge: 1 },
      done: ['flint', 'tree', 'pick', 'stone', 'chest', 'room', 'bed', 'sleep', 'forge', 'mendMine'],
      pinned: 'miners',
    };
    player.items.worn = { axe: { id: 'axe2' }, pick: { id: 'pick2' }, ring: { id: 'plainring' } };
    player.stock = { ...player.stock, hasChest: true };
    home.repairs = { mine: { step: REPAIRS.mine.steps.length, left: {}, blows: 0 } };
    home.helpers = [newHelper('fern')];
    home.pieces = [{ id: 'chest', ...snap('thing', 1, 1, 0) }];
    home.mine.cart = { stone: 5, amber: 1 };
  });
  const quest = page.getByRole('button', { name: /^Current quest/ });
  await expect(quest).toHaveAccessibleName(/Send someone into the Deep Mine/);
  await page.getByRole('button', { name: 'Helpers' }).tap();
  await page.getByRole('button', { name: /^Deep Mine/ }).tap();
  const mine = page.getByRole('dialog', { name: 'Deep Mine' });
  const fern = mine.getByRole('switch', { name: 'Fern' });
  await fern.tap();
  await expect(fern).toHaveAttribute('aria-checked', 'true');
  await expect(mine.getByRole('status')).toContainText('full in');
  await mine.getByRole('button', { name: 'Empty' }).tap();
  await expect(mine.getByRole('region', { name: 'The cart' })).toContainText('0 of 60');
  expect(await ask(page, (g) => g.player.stock.count('amber'))).toBe(1);
  await mine.getByRole('button', { name: 'Close' }).tap();

  await expect.poll(() => ask(page, (g) => g.player.quests.isDone('miners')), { timeout: 15_000 }).toBe(true);
  await ask(page, (g) => g.events.emit('anvilOpened', undefined));
  await page.getByRole('tab', { name: 'Jewelry' }).tap();
  const stones = page.getByRole('region', { name: 'Precious stones' });
  await stones.getByRole('button', { name: 'Set small amber' }).tap();
  await expect(stones).toContainText('Small amber: days are 8 seconds longer');
  await stones.getByRole('button', { name: 'Take out' }).tap();
  await expect(stones).toContainText('Nothing is set in it yet');
  expect(await ask(page, (g) => g.player.stock.count('amber'))).toBe(1);
});

test('keeps messages off the buttons on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await start(page, ({ player }) => {
    player.quests.done = [
      'flint',
      'tree',
      'pick',
      'stone',
      'chest',
      'room',
      'bed',
      'sleep',
      'smelt',
      'forge',
      'mendLighthouse',
    ];
    player.quests.pinned = 'bronze';
    player.stock = { ...player.stock, gems: 5 };
  });
  await ask(page, (g) => g.events.emit('regionEntered', { region: 'meadows', isNew: true }));
  const banner = page.locator('.banner');
  await expect(banner).toContainText('Mill Meadows');
  const sides = async (selector: string) => (await page.locator(selector).boundingBox())!;
  await page.waitForTimeout(600);
  const [message, map, quest, gems, step] = await Promise.all(
    ['.banner', '.map-button', '.quest', '.bag__gems', '.next-step'].map(sides),
  );
  expect(step!.x + step!.width).toBeLessThanOrEqual(gems!.x);
  expect(step!.y).toBeGreaterThanOrEqual(quest!.y + quest!.height);
  expect(message!.y).toBeGreaterThanOrEqual(step!.y + step!.height);
  expect(message!.x).toBeGreaterThanOrEqual(map!.x + map!.width);
  expect(message!.y).toBeGreaterThanOrEqual(Math.max(quest!.y + quest!.height, gems!.y + gems!.height));
  expect(message!.x + message!.width).toBeLessThanOrEqual(360);
});

test('shows how rested the player is, and what gives comfort', async ({ page }) => {
  await start(page, ({ player }) => {
    player.energy.left = 0;
    player.stock = { ...player.stock, hasChest: true, chest: { grilled: 1, carrotsoup: 2 } };
  });
  await page.getByRole('button', { name: 'Eat', exact: true }).tap({ force: true });
  const dishes = page.getByRole('region', { name: 'Dishes' });
  await expect(dishes.getByRole('button', { name: /^Eat / })).toHaveCount(2);
  await dishes.getByRole('button', { name: /^Eat grilled fish/ }).tap({ force: true });
  await expect(dishes).toHaveCount(0);
  await expect(page.getByText('You work 20% faster')).toBeVisible();
  // No bed yet: tired, but as quick as ever.
  expect(await ask(page, (g) => g.player.energy.pace)).toBeCloseTo(1.2);
  await page.getByRole('button', { name: 'You need a bed' }).tap({ force: true });
  const sheet = page.getByRole('dialog', { name: 'Rest and comfort' });
  await expect(sheet.getByRole('img', { name: 'Bookcase, gives 1 comfort' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
});

test('shows what may bite here, catches one with a perfect pull, and writes it in the fish book', async ({
  page,
}) => {
  await start(page, ({ player }) => {
    player.quests = { counts: { string: 1 }, done: ['sleep', 'string'], pinned: 'fish' };
    player.items.worn.rod = { id: 'rod1' };
    // Slow frames on CI need a wide window.
    player.xp.fishing = 3700;
    player.stock.pack = { worm: 2 };
  });
  await ask(page, (g) => {
    const [spot] = g.home.fishing.spots;
    g.home.hero.place({ x: spot!.x + 0.3, z: spot!.z - spot!.half - 0.9 });
    // No gem this time.
    g.home.rng.next = () => 0.5;
  });
  const cast = page.getByRole('button', { name: /^Cast.*Perch.*40%.*Pike.*2%/ });
  await expect(cast).toBeVisible({ timeout: 20_000 });
  // A worm brings more trout, and is gone with the first fish.
  await page.getByRole('button', { name: /^Worm, you have 2/ }).tap({ force: true });
  await expect(cast).toHaveCount(0);
  await page.getByRole('button', { name: /^Cast.*Trout/ }).tap({ force: true });
  await expect(page.getByText('Worm: 2 left')).toBeVisible();
  // The float is explained until the first catch.
  await expect(page.getByText('Watch the float')).toBeVisible();
  await expect(page.getByText('Get ready…')).toBeVisible({ timeout: 40_000 });
  await page.waitForFunction(
    () => {
      const { fishing } = (window as unknown as DebugWindow).__game.home;
      if (!fishing.perfect) return false;
      const button = document.querySelector('.action--pull');
      button?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      return fishing.phase === 'reel';
    },
    null,
    { timeout: 40_000 },
  );
  await expect
    .poll(() => ask(page, (g) => g.player.stock.count('fish')), { timeout: 10_000 })
    .toBeGreaterThan(0);
  expect(await ask(page, (g) => g.player.stock.count('worm'))).toBe(1);
  await page.getByRole('button', { name: /backpack/i }).tap({ force: true });
  await page.getByRole('tab', { name: 'Book' }).tap();
  await page.getByRole('button', { name: /^Fish: 1 of 26/ }).tap();
  await page.getByRole('button', { name: /, found$/ }).tap();
  await expect(page.getByText(/^Biggest \d+ cm, 1 caught$/)).toBeVisible();
});

test('shows a circle around the float only after the player asks for it', async ({ page }) => {
  await start(page, ({ player }) => {
    player.quests = { counts: { string: 1 }, done: ['sleep', 'string'], pinned: 'fish' };
    player.items.worn.rod = { id: 'rod1' };
  });
  await ask(page, (g) => {
    const [spot] = g.home.fishing.spots;
    g.home.hero.place({ x: spot!.x + 0.3, z: spot!.z - spot!.half - 0.9 });
  });
  const cast = async () => {
    await page.getByRole('button', { name: /^Cast/ }).tap({ force: true, timeout: 20_000 });
    await expect.poll(() => ask(page, (g) => g.home.fishing.phase), { timeout: 20_000 }).toBe('wait');
  };
  const circle = page.locator('.closing-ring svg').first();
  await cast();
  await expect(page.getByText('Watch the float')).toBeVisible();
  await expect(circle).toBeHidden();
  await ask(page, (g) => g.home.fishing.stop());

  await page.getByRole('button', { name: /^Backpack/ }).tap();
  await page.getByRole('tab', { name: 'Settings' }).tap();
  const choice = page.getByRole('switch', { name: 'Fishing' });
  await expect(choice).toHaveAttribute('aria-checked', 'false');
  await choice.tap();
  await expect(choice).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('switch', { name: 'Hunting' })).toHaveAttribute('aria-checked', 'false');
  await page.getByRole('button', { name: 'Close' }).tap();
  await cast();
  await expect(circle).toBeVisible();
});

test('leaves trees alone with automatic work off, and chops with the button', async ({ page }) => {
  await start(page, ({ player, home }) => {
    player.items.worn = { axe: { id: 'axe2' }, pick: { id: 'pick2' } };
    player.quests.done = ['flint', 'tree', 'pick', 'stone', 'chest', 'room', 'bed', 'sleep'];
    home.autoWork = true;
  });
  const auto = page.getByRole('switch', { name: 'Automatic work' });
  await expect(auto).toHaveAttribute('aria-checked', 'true');
  await auto.tap();
  await expect(auto).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByText('Automatic work off')).toBeVisible();

  // Beside the nearest tree, where the hero would start by themselves otherwise.
  const count = () => ask(page, (g) => g.home.plants.trees.length);
  await ask(page, (g) => {
    const { hero, plants } = g.home;
    const far = (p: { x: number; z: number }) => Math.hypot(p.x - hero.position.x, p.z - hero.position.z);
    const [tree] = plants.trees.filter((t) => !t.outer).sort((a, b) => far(a) - far(b));
    hero.place({ x: tree!.x + 1.2, z: tree!.z + 1.2 });
    g.home.input.amount = 0;
  });
  await drag(page, [180, 560], [178, 551], { holdMs: 100 });
  const before = await count();
  await page.waitForTimeout(2500);
  expect(await count()).toBe(before);
  const chop = page.getByRole('button', { name: 'Chop', exact: true });
  await expect(chop).toBeVisible();
  await chop.tap({ force: true });
  await expect.poll(count, { timeout: 30_000 }).toBeLessThan(before);

  await page.waitForTimeout(6000);
  await page.reload();
  await loaded(page);
  await page.getByRole('button', { name: 'Continue' }).tap();
  await expect(auto).toHaveAttribute('aria-checked', 'false');
});

/** A home that is ready for surprises: a house with a bed, a dock and a copper tool. */
function settled(save: SaveData, next: 'storm' | 'trader'): void {
  const { player, home } = save;
  player.quests.done = ['flint', 'smelt', 'forge', 'sleep'];
  player.quests.counts = { forge: 1, sleep: 1, dock: 1 };
  player.stock.hasChest = true;
  player.stock.chest = { wood: 20, stone: 20, ore: 20 };
  home.dock = {};
  Object.assign(home.surprises, { next, last: next === 'storm' ? 'trader' : 'storm' });
  for (const [id, x, z, turn] of [
    ['wall', -3, -4, 0],
    ['wall', -1, -4, 0],
    ['wall', -3, 0, 0],
    ['door', -1, 0, 0],
    ['wall', -4, -3, 1],
    ['wall', -4, -1, 1],
    ['wall', 0, -3, 1],
    ['wall', 0, -1, 1],
  ] as const)
    home.pieces.push({ id, ...snap('edge', x, z, turn) });
  home.pieces.push({ id: 'bed', ...snap('thing', -3, -3, 0), owner: 0 });
}
/** Sleeps, and lets the night pass without waiting for the pictures. */
async function sleep(page: Page): Promise<void> {
  await ask(page, (g) => g.home.hero.place(g.home.ownBed!));
  await ask(page, (g) => (g.player.energy.left = 20));
  await page.getByRole('button', { name: 'Sleep' }).tap({ force: true });
  await ask(page, (g) => {
    for (let t = 0; t < 1500; t++) g.step(1 / 60);
  });
}

test('a storm leaves a wreck on the beach', async ({ page }) => {
  await start(page, (save) => settled(save, 'storm'));
  await sleep(page);
  await expect(page.getByText('The storm left a wreck on the beach')).toBeVisible();
  // Beside the first crate, as in CRATES.
  await ask(page, (g) => {
    const { x, z, turn } = g.home.surprises.wreck!;
    const [side, out] = [-2.7, -1.9];
    g.home.hero.place({
      x: x + Math.cos(turn) * side + Math.sin(turn) * out,
      z: z - Math.sin(turn) * side + Math.cos(turn) * out,
    });
  });
  await page.getByRole('button', { name: /Break it open|Open the chest/ }).tap({ force: true });
  await expect
    .poll(() => ask(page, (g) => g.player.quests.times('salvage')), { timeout: 20_000 })
    .toBeGreaterThan(0);
});

test('a tap on a sign tells why it is there, and the stall says that it trades', async ({ page }) => {
  await start(page, (save) => {
    settled(save, 'trader');
    save.home.village.known = true;
    save.home.map.found = ['lighthouse'];
    save.player.quests.done.push('village');
    save.player.quests.counts['found:lighthouse'] = 1;
    save.player.quests.pinned = 'mendLighthouse';
  });
  await ask(page, (g) => {
    const { trader } = g.home.surprises;
    trader.settleIn();
    const { x, z } = trader.body.position;
    g.home.hero.place(g.home.freeSpot({ x: x - 2.5, z: z + 4 }));
    g.events.emit('changed', undefined);
  });
  /** Until its card shows: the camera may still be on its way. */
  const tapSign = (selector: string, card: Locator) =>
    expect(async () => {
      const box = (await page.locator(selector).boundingBox())!;
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      await expect(card).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 20_000 });
  // Nobody has to ask around.
  const juno = page.getByRole('region', { name: 'Juno trades here' });
  await tapSign('.trade-sign > div', juno);
  await juno.getByRole('button', { name: 'Follow this quest' }).tap();
  expect(await ask(page, (g) => g.player.quests.pinned)).toBe('trade');
  await ask(page, (g) => g.player.pin('mendLighthouse'));
  await juno.getByRole('button', { name: /^Close/ }).tap();
  await expect(juno).toHaveCount(0);

  await page.getByRole('button', { name: 'Look from above' }).tap();
  const village = page.getByText(/^A village where you can trade/);
  await tapSign('.far-sign:has(img[alt="Lantern Cove"]) .round', village);
  const quest = page.getByRole('button', { name: 'Open quest' });
  await tapSign('.edge:not(.news-edge, .scout-edge) .round', quest);
  await quest.tap();
  await expect(page.getByRole('dialog', { name: 'Quests' })).toBeVisible();
});

test('the village welcomes the player, who trades there and comes back with a quick move', async ({
  page,
}) => {
  await start(page, (save) => {
    settled(save, 'trader');
    save.player.stock.gems = 50;
    save.player.quests.counts.trade = VILLAGE_STEPS[0]!.trades - 1;
  });
  await ask(page, (g) => {
    const { position } = g.home.surprises.trader.body;
    g.home.hero.place({ x: position.x + 1.6, z: position.z + 1 });
  });
  await expect(
    page.getByText(`Juno trades at the striped stall. +${VILLAGE.gems} gems as a welcome`),
  ).toBeVisible();
  // On some days the present is seeds, because there is a map for sale.
  await ask(page, (g) => void Object.assign(g.home.surprises.trader.today!, { gift: { map: true } }));
  await page.getByRole('button', { name: 'Trade with Juno' }).tap({ force: true });
  await page.getByRole('button', { name: 'Thanks!' }).tap();
  await expect(page.getByText(/^4 of 5 trades/)).toBeVisible();
  await page.getByRole('button', { name: /^Swap/ }).first().tap();
  await expect.poll(() => ask(page, (g) => g.home.village.level)).toBe(1);
  await page.getByRole('button', { name: 'Close' }).tap();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText(/^Lantern Cove has a flower market now/)).toBeVisible();

  await ask(page, (g) => g.home.hero.place(g.home.freeSpot({ x: 0, z: 3 })));
  await page.getByRole('button', { name: 'Map', exact: true }).tap({ force: true });
  await expect(page.getByRole('button', { name: 'Buried treasure' })).toBeVisible();
  await page
    .getByRole('button', { name: new RegExp(VILLAGE.name) })
    .first()
    .tap();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('sells iron and a helmet to Juno, and takes some of it back', async ({ page }) => {
  await start(page, (save) => {
    settled(save, 'trader');
    save.home.village.known = true;
    save.player.stock.chest = { wood: 12, iron: 15, ironbar: 4, carrot: 8, minerstew: 2, rune: 9 };
    save.player.stock.pack = { iron: 10 };
    save.player.items.bag = [{ id: 'helmet3' }];
    save.home.surprises.trader = {
      deals: [],
      wares: [{ get: { seeds: 3 }, coins: 75, left: 2 }],
      order: null,
      gift: null,
      market: { bought: {}, wanted: ['carrot', 'ironbar', 'oak'] },
    };
  });
  await ask(page, (g) => {
    const { position } = g.home.surprises.trader.body;
    g.home.hero.place({ x: position.x + 1.6, z: position.z + 1 });
  });
  const coins = () => ask(page, (g) => g.player.stock.coins);
  await page.getByRole('button', { name: 'Trade with Juno' }).tap({ force: true });
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('tab', { name: 'Sell' }).tap();
  await expect(sheet.getByRole('button', { name: 'Oak, 6 coins each' })).toBeDisabled();
  await sheet.getByRole('button', { name: 'Iron ore, 25 here, 8 coins each' }).tap();
  await sheet.getByRole('button', { name: 'All 25' }).tap();
  // Twenty at the full price, and five for half of it.
  await sheet.getByRole('button', { name: 'Sell 25 iron ore for 180 coins' }).tap();
  await expect.poll(coins).toBe(180);
  await sheet.getByRole('button', { name: /^Take back 25 iron ore/ }).tap();
  await expect.poll(coins).toBe(0);
  await sheet.getByRole('button', { name: /^Bronze helmet/ }).tap();
  await sheet.getByRole('button', { name: /^Sell Bronze helmet/ }).tap();
  await expect.poll(coins).toBeGreaterThan(75);
  await sheet.getByRole('tab', { name: 'Buy' }).tap();
  await sheet.getByRole('button', { name: 'Buy 3 tree seeds for 75 coins' }).tap();
  await expect.poll(() => ask(page, (g) => g.player.stock.seeds)).toBeGreaterThan(2);
});

test('beats the captain of a dungeon and brings its treasure home', async ({ page }) => {
  await start(page, ({ player, home }) => {
    player.items.worn = {
      axe: { id: 'axe4' },
      pick: { id: 'pick4' },
      sword: { id: 'sword4' },
      helmet: { id: 'helmet4' },
      plate: { id: 'plate4' },
      gloves: { id: 'gloves4' },
      legs: { id: 'legs4' },
      boots: { id: 'boots4' },
    };
    player.stock.pack = { cog: 1 };
    player.hunts = { beaten: { grumm: { n: 1, rank: 1 } }, won: { cellar: 1 }, camps: [] };
    home.dungeons = { ...home.dungeons, open: ['cellar', 'roots'], found: ['cellar', 'roots'] };
  });
  await standBefore(page, 'roots');
  await ask(page, (g) => g.events.emit('entranceOpened', { id: 'roots' }));
  const sheet = page.getByRole('dialog', { name: 'The Hollow Roots' });
  await sheet.getByRole('checkbox', { name: /^Use one/ }).tap();
  await sheet.getByRole('button', { name: 'Go down' }).tap();
  await expect.poll(() => ask(page, (g) => g.trip?.boosts), { timeout: 40_000 }).toEqual(['guard']);
  await loaded(page);

  // The rooms before it are a matter of time, so this goes straight to the captain and makes it weak.
  await enterRoom(page, 4);
  await expect.poll(() => ask(page, (g) => g.trip!.boss?.captain?.id), { timeout: 30_000 }).toBe('skitter');
  await expect(page.getByText('Skitter the Leaper').first()).toBeVisible();
  await expect
    .poll(
      async () => {
        await ask(page, (g) => {
          const trip = g.trip!;
          for (const foe of trip.foes) if (foe.ready && !foe.dead) foe.health = 0.01;
          const foe = trip.foes.find((f) => f.ready && !f.dead);
          if (foe) trip.hero.place({ x: foe.body.position.x + 1, z: foe.body.position.z });
          trip.strike();
        });
        return ask(page, (g) => g.trip!.hoard !== null);
      },
      { timeout: 60_000, intervals: [250] },
    )
    .toBe(true);
  // Whoever walks up to the chest opens it, and that is the way home.
  await expect.poll(() => ask(page, (g) => g.trip!.wayOn !== null), { timeout: 20_000 }).toBe(true);
  await ask(page, (g) => g.trip!.hero.place(g.trip!.wayOn!));
  await expect(page.getByRole('heading', { name: 'Victory' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Bronze trophy of Skitter')).toBeVisible();
  await page.getByRole('button', { name: 'Back to the light' }).tap();
  await loaded(page);
  expect(await ask(page, (g) => g.home.player.hunts.isWon('roots'))).toBe(true);
});

test('rings the bells of the chapel in the order of its windows', async ({ page }) => {
  await start(page, ({ player, home }) => {
    player.items.worn = { axe: { id: 'axe4' }, sword: { id: 'sword4' } };
    player.hunts = { beaten: { grumm: { n: 1, rank: 1 } }, won: { cellar: 1 }, camps: [] };
    home.dungeons = { ...home.dungeons, open: ['cellar', 'chapel'], found: ['cellar', 'chapel'] };
  });
  await standBefore(page, 'chapel');
  await ask(page, (g) => g.events.emit('entranceOpened', { id: 'chapel' }));
  await page
    .getByRole('dialog', { name: 'The Sunken Chapel' })
    .getByRole('button', { name: 'Go down' })
    .tap();
  await expect.poll(() => ask(page, (g) => !!g.trip), { timeout: 40_000 }).toBe(true);
  await loaded(page);
  await ask(page, (g) => {
    const trip = g.trip!;
    trip.done.add(0);
    const { x0, x1, z1 } = trip.plan.rooms[1]!;
    trip.hero.place({ x: (x0 + x1) / 2, z: z1 - 4 });
  });
  await expect(page.getByText('Strike the bells in the order')).toBeVisible({ timeout: 20_000 });
  for (let n = 0; n < 3; n++) {
    await ask(page, (g) => {
      const { bells, hero } = g.trip!;
      const { x, z } = bells.songOf(1)[bells.sungIn(1)]!;
      hero.place({ x, z: z + 1.3 }, Math.PI);
    });
    await page.getByRole('button', { name: 'Ring the bell' }).tap();
    await expect.poll(() => ask(page, (g) => g.trip!.bells.sungIn(1)), { timeout: 15_000 }).toBe(n + 1);
  }
  expect(await ask(page, (g) => g.trip!.done.has(1))).toBe(true);
});

test('turns a lens of the vaults, finds the campfire below, and starts there the next time', async ({
  page,
}) => {
  await start(page, ({ player, home }) => {
    player.items.worn = { axe: { id: 'axe4' }, sword: { id: 'sword4' } };
    player.hunts = { beaten: { grumm: { n: 1, rank: 1 } }, won: { cellar: 1 }, camps: [] };
    home.dungeons = { ...home.dungeons, open: ['cellar', 'amber'], found: ['cellar', 'amber'] };
  });
  const sheet = page.getByRole('dialog', { name: 'The Amber Vaults' });
  const goDown = async (button: string) => {
    await standBefore(page, 'amber');
    await ask(page, (g) => g.events.emit('entranceOpened', { id: 'amber' }));
    await sheet.getByRole('button', { name: button }).tap();
    await expect.poll(() => ask(page, (g) => !!g.trip), { timeout: 40_000 }).toBe(true);
    await loaded(page);
  };

  await goDown('Go down');
  await ask(page, (g) => {
    const trip = g.trip!;
    trip.done.add(0);
    const { x0, x1, z1 } = trip.plan.rooms[1]!;
    trip.hero.place({ x: (x0 + x1) / 2, z: z1 - 4 });
  });
  await expect(page.getByText('Strike a lens to turn it')).toBeVisible({ timeout: 20_000 });
  const before = await ask(page, (g) => {
    const { beams, hero } = g.trip!;
    const lens = beams.of(1)[0]!;
    hero.place({ x: lens.x, z: lens.z + 1.5 }, Math.PI);
    return lens.goal;
  });
  await page.getByRole('button', { name: 'Turn the lens' }).tap();
  await expect.poll(() => ask(page, (g) => g.trip!.beams.of(1)[0]!.goal)).not.toBe(before);

  await ask(page, (g) => {
    const trip = g.trip!;
    const camp = trip.plan.rooms.findIndex(({ theme }) => theme === 'camp');
    const way = trip.plan.passages.find(({ to }) => to === camp)!;
    trip.done.add(way.from);
    const { x0, x1, z1 } = trip.plan.rooms[camp]!;
    trip.hero.place({ x: (x0 + x1) / 2, z: z1 - 4 });
  });
  await expect.poll(() => ask(page, (g) => g.home.player.hunts.camps.has('amber'))).toBe(true);
  await ask(page, (g) => g.trip!.leave());
  await page.getByRole('button', { name: 'Back to the light' }).tap();
  await expect.poll(() => ask(page, (g) => !g.trip), { timeout: 40_000 }).toBe(true);
  await loaded(page);
  await goDown('From the campfire');
  expect(await ask(page, (g) => g.trip!.plan.rooms[g.trip!.room]!.theme)).toBe('camp');
});

test('wears a helmet from the gear bag, hides it, and puts a suit on a stand', async ({ page }) => {
  await start(page, ({ player }) => {
    player.items.worn = { axe: { id: 'axe4' }, pick: { id: 'pick4' } };
    player.items.bag = [{ id: 'helmet4' }, { id: 'minerring' }];
    player.quests.counts = { forge: 1 };
    player.items.chest = (['helmet2', 'plate2', 'gloves2', 'legs2', 'boots2'] as const).map((id) => ({ id }));
  });
  await page.locator('.bag').tap();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('tab', { name: 'Gear' }).tap();
  await sheet.getByRole('button', { name: 'Iron helmet' }).tap();
  await expect(sheet.getByRole('list', { name: 'What changes' })).toContainText('armour0→9');
  await sheet.getByRole('button', { name: 'Wear it' }).tap();
  await expect(sheet.getByRole('button', { name: 'Head: Iron helmet' })).toBeVisible();
  // The hero is drawn on the page, so its picture is not empty.
  await expect
    .poll(() =>
      page.locator('.gear__hero').evaluate((canvas: HTMLCanvasElement) => {
        const { width, height } = canvas;
        return canvas.getContext('2d')!.getImageData(width / 2, height / 2, 1, 1).data[3];
      }),
    )
    .toBe(255);
  await sheet.getByRole('switch', { name: 'Show the helmet' }).tap();
  expect(await ask(page, (g) => g.player.items.hideHelmet)).toBe(true);
  await sheet.getByRole('button', { name: 'Close' }).tap();

  await ask(page, (g) => g.events.emit('gearChestOpened', undefined));
  const chest = page.getByRole('dialog', { name: 'Gear chest' });
  await chest.getByRole('button', { name: /Store everything/ }).tap();
  expect(await ask(page, (g) => g.player.items.bag.length)).toBe(0);
  await chest.getByRole('button', { name: 'Put the copper suit on a stand' }).tap();
  await expect.poll(() => ask(page, (g) => g.home.builder.id)).toBe('armorstand');
});

test.describe('in the browser of a phone with a narrow page', () => {
  // A OnePlus 12R in Chrome, below the address bar.
  test.use({ viewport: { width: 360, height: 696 } });

  test('everything is smaller, and still lies where the thumb and the world are', async ({ page }) => {
    await start(page, () => undefined);
    await page.mouse.move(180, 500);
    await page.mouse.down();
    await page.mouse.move(180, 520, { steps: 3 });
    const stick = await page.locator('.stick--on').boundingBox();
    expect(stick!.x).toBeCloseTo(180, 0);
    expect(stick!.y).toBeCloseTo(500, 0);
    await page.mouse.up();

    // A bar from the furnace flies from its place in the world into the backpack.
    const flight = await page.evaluate(async () => {
      const bag = document.querySelector('.bag')!.getBoundingClientRect();
      const game = (window as unknown as DebugWindow).__game;
      return new Promise<{ off: number }>((done) => {
        new MutationObserver((_, watch) => {
          const fly = document.querySelector('.fly');
          const [flight] = fly?.getAnimations() ?? [];
          if (!fly || !flight) return;
          watch.disconnect();
          flight.pause();
          flight.currentTime = Number(flight.effect!.getComputedTiming().duration) - 0.01;
          const at = fly.getBoundingClientRect();
          const dx = at.x + at.width / 2 - (bag.x + bag.width / 2);
          const dy = at.y + at.height / 2 - (bag.y + bag.height / 2);
          done({ off: Math.hypot(dx, dy) });
        }).observe(document.querySelector('.pops')!, { childList: true });
        const { x, z } = game.home.hero.position;
        const work = { queue: [], left: 0, out: [] };
        const station = { id: 'furnace', key: '', x, z, work, piece: null } as const;
        game.events.emit('jobStored', { station: { ...station, work }, good: 'bar' });
      });
    });
    expect(flight.off).toBeLessThan(3);

    await page.getByRole('button', { name: 'Build', exact: true }).tap();
    await page.waitForTimeout(800);
    const panel = await page.locator('.builder--open').boundingBox();
    expect(panel!.width).toBeCloseTo(360, 0);
    expect(696 - panel!.y).toBeLessThan(696 * 0.4);
  });
});

/** One finger that comes down, slides and lets go, as a touch screen reports it. */
async function swipe(
  page: Page,
  from: [number, number],
  to: [number, number],
  { restMs = 0, holdMs = 0 } = {},
): Promise<void> {
  const touch = await page.context().newCDPSession(page);
  const finger = (type: 'touchStart' | 'touchMove', part: number) =>
    touch.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: [{ x: from[0] + (to[0] - from[0]) * part, y: from[1] + (to[1] - from[1]) * part, id: 0 }],
    });
  await finger('touchStart', 0);
  await page.waitForTimeout(restMs);
  for (let i = 1; i <= 8; i++) await finger('touchMove', i / 8);
  await page.waitForTimeout(holdMs);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.detach();
}

test('fills the furnace with taps, scrolls the metals, and walks on with a drag over the menu', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 696 });
  await start(page, ({ player, home }) => {
    player.quests.done = ['flint', 'tree', 'pick', 'stone', 'chest', 'room', 'bed', 'sleep', 'smelt'];
    player.stock = {
      ...player.stock,
      hasChest: true,
      chest: { ore: 20, tin: 8, iron: 9, gold: 4, wood: 20 },
    };
    // Smelting level 20.
    player.xp.smelting = 4900;
    const furnace = { queue: [], left: 0, out: [] };
    home.pieces = [{ id: 'furnace', ...snap('thing', 1, 1, 0), furnace }];
  });
  await ask(page, (g) => {
    g.home.hero.place({ x: 1, z: 2.6 });
    // Nothing melts, or a slow machine would see fewer bars in the queue.
    g.home.pass = () => undefined;
  });
  const menu = page.getByRole('region', { name: 'Furnace' });
  for (const metal of ['copper', 'bronze', 'iron']) {
    const card = menu.getByRole('button', { name: `Add a ${metal} bar` });
    await card.tap();
    await card.tap();
  }
  const queue = () => ask(page, (g) => g.home.pieces.furnaces[0]!.furnace.queue.join(' '));
  expect(await queue()).toBe('ore ore tin tin iron iron');
  await menu.getByRole('button', { name: /^6 of 6 in the furnace/ }).tap();
  expect(await queue()).toBe('ore ore tin tin iron');
  // More bars fit in after an upgrade, which has a card of its own.
  await ask(page, (g) => g.player.stock.refund({ stone: 15, bar: 5 }));
  await menu.getByRole('button', { name: 'Larger furnace: room for 9 instead of 6' }).tap();
  await expect(menu.getByRole('button', { name: /^5 of 9 in the furnace/ })).toBeVisible();

  const row = menu.locator('.quick__row');
  const box = (await row.boundingBox())!;
  const [left, right, middle] = [box.x + 30, box.x + box.width - 40, box.y + box.height / 2];
  const place = () => ask(page, (g) => ({ ...g.home.hero.position }));
  const ore = () => ask(page, (g) => g.player.stock.count('ore') + g.player.stock.count('iron'));
  const ores = await ore();
  const before = await place();
  await swipe(page, [right, middle], [left, middle]);
  await expect.poll(() => row.evaluate((e) => e.scrollLeft)).toBeGreaterThan(20);
  await expect(menu).toBeVisible();
  expect(await place()).toEqual(before);

  await swipe(page, [left + 40, middle], [left + 40, middle - 70], { restMs: 700, holdMs: 700 });
  const after = await place();
  expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeGreaterThan(1);
  // The thumb rested on a card before it walked, so what went into the furnace meanwhile came back.
  expect(await ore()).toBe(ores);
  await expect(menu).toHaveCount(0);
});

test('fills the furnace with one long touch, and empties it with another', async ({ page }) => {
  await start(page, ({ player, home }) => {
    player.stock = { ...player.stock, hasChest: true, chest: { ore: 20, wood: 20 } };
    const furnace = { queue: [], left: 0, out: [] };
    home.pieces = [{ id: 'furnace', ...snap('thing', 1, 1, 0), furnace }];
  });
  await ask(page, (g) => {
    g.home.hero.place({ x: 1, z: 2.6 });
    g.home.pass = () => undefined;
  });
  const menu = page.getByRole('region', { name: 'Furnace' });
  const hold = async (name: RegExp) => {
    const box = (await menu.getByRole('button', { name }).boundingBox())!;
    const at: [number, number] = [box.x + box.width / 2, box.y + box.height / 2];
    await swipe(page, at, at, { restMs: 2500 });
  };
  const queued = () => ask(page, (g) => g.home.pieces.furnaces[0]!.furnace.queue.length);
  await hold(/^Add a copper bar/);
  expect(await queued()).toBe(6);
  await hold(/^6 of 6 in the furnace/);
  expect(await queued()).toBe(0);
  expect(await ask(page, (g) => g.player.stock.count('ore'))).toBe(20);
});

test('shows what is in the chest while the hero stands there, and makes more room', async ({ page }) => {
  await start(page, ({ player, home }) => {
    player.stock = { ...player.stock, hasChest: true, gems: 5, chest: { wood: 20, stone: 7 } };
    home.pieces = [{ id: 'chest', ...snap('thing', 1, 1, 0) }];
  });
  await ask(page, (g) => g.home.hero.place({ x: 1, z: 2.6 }));
  const menu = page.getByRole('region', { name: 'Chest' });
  await expect(menu.getByRole('button', { name: 'Wood, 20 of 20' })).toHaveAttribute('aria-pressed', 'true');
  await menu.getByRole('button', { name: /^Room for 40/ }).tap();
  await expect.poll(() => ask(page, (g) => g.player.stock.limit('wood'))).toBe(40);
  await menu.getByRole('button', { name: 'Stone, 7 of 20' }).tap();
  await expect(menu).toContainText('Room for 13 more');
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
});

test('saves a backup, and goes on with it after starting over', async ({ page }) => {
  await start(page, ({ player }) => {
    player.energy.nights = 11;
    player.stock.gems = 77;
  });
  const settings = async () => {
    await page.getByRole('button', { name: /^Backpack/ }).tap();
    await page.getByRole('tab', { name: 'Settings' }).tap();
  };
  await settings();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save', exact: true }).tap(),
  ]);
  expect(file.suggestedFilename()).toMatch(/^campfire-isles-day-12-.*\.json$/);
  await page.getByRole('button', { name: 'Start over' }).tap();
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Yes, start over' }).tap()]);
  await loaded(page);
  expect(await ask(page, (g) => g.player.stock.gems)).not.toBe(77);

  // A new phone has the settings on the title.
  const load = async (path: string) => {
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: 'Load', exact: true }).tap(),
    ]);
    await chooser.setFiles(path);
  };
  await page.getByRole('button', { name: 'Settings' }).tap();
  await load('package.json');
  await expect(page.getByText('This is no backup of Campfire Isles')).toBeVisible();
  await load(await file.path());
  await expect(page.getByText('Load day 12?')).toBeVisible();
  await Promise.all([
    page.waitForEvent('load'),
    page.getByRole('button', { name: 'Load', exact: true }).tap(),
  ]);
  await loaded(page);
  await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
  expect(await ask(page, (g) => g.player.stock.gems)).toBe(77);
});

test('changes the volume, the side of the buttons and the size of the text', async ({ page }) => {
  await start(page, () => undefined);
  await page.getByRole('button', { name: /^Backpack/ }).tap();
  await page.getByRole('tab', { name: 'Settings' }).tap();
  await page.getByRole('slider', { name: 'Music' }).fill('3');
  await page.getByRole('switch', { name: 'Buttons at the left' }).tap();
  const note = page.getByText('Draws less by itself').or(page.getByText('Fewer flowers and shadows'));
  const size = () => note.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  const before = await size();
  await page.getByRole('switch', { name: 'Larger text' }).tap();
  expect(await size()).toBeGreaterThan(before * 1.1);
  await page.keyboard.press('Escape');
  const box = (await page.getByRole('button', { name: 'Build' }).boundingBox())!;
  expect(box.x).toBeLessThan(60);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (JSON.parse(localStorage.getItem('CapacitorStorage.save')!) as { data: SaveData }).data.settings,
      ),
    )
    .toMatchObject({ music: 3, leftHand: true, largeText: true });
});

test('hands feedback to the share menu, with what helps to find the fault', async ({ page }) => {
  await page.addInitScript(() => {
    const shared: ShareData[] = [];
    Object.assign(window, { __shared: shared });
    navigator.share = (data) => Promise.resolve(void shared.push(data!));
  });
  await start(page, () => undefined);
  await page.getByRole('button', { name: /^Backpack/ }).tap();
  await page.getByRole('tab', { name: 'Settings' }).tap();
  await page.getByRole('button', { name: 'Feedback' }).tap();
  const send = page.getByRole('button', { name: 'Send' });
  await expect(send).toBeDisabled();
  await page.getByRole('textbox').fill('The tree fell on my hat.');

  // Words are still there after a tap beside the sheet.
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Backpack/ }).tap();
  await page.getByRole('tab', { name: 'Settings' }).tap();
  await page.getByRole('button', { name: 'Feedback' }).tap();
  await page.getByRole('radio', { name: 'Idea' }).tap();
  await send.tap();
  await expect(page.getByText('Thank you!')).toBeVisible();
  const [shared] = await page.evaluate(() => (window as unknown as { __shared: ShareData[] }).__shared);
  expect(shared?.text).toMatch(/^Campfire Isles: idea\n\nThe tree fell on my hat\.\n\nVersion \d/);
  expect(shared?.text).toContain('Harbor Vale');
});

test('works a field with the thumb on the seeds, and harvests it after a while', async ({ page }) => {
  await start(page, ({ player, home }) => {
    player.items.worn = { axe: { id: 'axe2' }, pick: { id: 'pick2' }, hoe: { id: 'hoe4' } };
    player.xp.farming = 500;
    player.quests = {
      counts: { hoe: 1, field: 3, wild: 3 },
      done: [...FIRST_DAY, 'smelt', 'forge', 'hoe'],
      pinned: 'field',
    };
    Object.assign(player.stock, { hasChest: true, chest: { carrotseed: 5, potatoseed: 3 } });
    home.fields.can = 24;
    home.pieces = [-9, -7, -5].map((x) => ({
      id: 'field',
      ...snap('thing', x, 1, 0),
      soil: { tilled: false, crop: null, left: 0, wet: false, seeds: false, perfect: false },
    }));
  });
  await ask(page, (g) => g.home.hero.place({ x: -7, z: 2.4 }));
  const menu = page.getByRole('region', { name: 'Field' });
  await expect(menu).toBeVisible({ timeout: 20_000 });
  // Nothing is picked, and nothing goes in the earth by itself.
  await expect(menu.locator('.quick-card[aria-pressed="true"]')).toHaveCount(0);
  await expect(menu.getByText('Pick what to sow')).toBeVisible();
  await menu.getByRole('button', { name: /^Sow potatoes/ }).tap();
  await expect(menu.getByRole('button', { name: /^Sow potatoes/ })).toHaveAttribute('aria-pressed', 'true');
  const wet = () =>
    ask(page, (g) => g.home.fields.beds.filter((b) => b.soil.wet && b.soil.crop === 'potato').length);
  await expect.poll(wet, { timeout: 40_000 }).toBe(3);
  await expect(menu.getByText(/^Potatoes in .+, watered$/)).toBeVisible();
  await menu.getByRole('button', { name: /^Watering can, water for/ }).tap();
  await expect(page.getByText('Watered crops ripen twice as fast')).toBeVisible();

  await ask(page, (g) => g.home.fields.pass(3600));
  await expect
    .poll(() => ask(page, (g) => g.player.crops.potato?.n ?? 0), { timeout: 30_000 })
    .toBeGreaterThan(5);
  // Walking away closes the menu.
  await drag(page, [180, 460], [180, 380], { holdMs: 900 });
  await expect(menu).toHaveCount(0);
  await page.getByRole('button', { name: /^Backpack/ }).tap();
  await page.getByRole('tab', { name: 'Book' }).tap();
  await page.getByRole('button', { name: /^Crops/ }).tap();
  await page.getByRole('button', { name: 'Potatoes, found' }).tap();
  await expect(page.getByText(/grown, \d+ perfect/)).toBeVisible();
});

test('a campfire that went out has to be lit before the player can sleep', async ({ page }) => {
  await start(page, (save) => {
    settled(save, 'storm');
    save.home.surprises.next = 'none';
    save.home.hearths = [{ ...CAMP, wood: 0 }];
    save.player.stock.chest.fish = 3;
  });
  await ask(page, (g) => {
    g.player.energy.left = 100;
    g.home.hero.place(g.home.ownBed!);
  });
  await expect(page.getByRole('button', { name: 'Light your fire first' })).toBeDisabled();
  const toFire = () =>
    ask(page, (g) => g.home.hero.place({ x: g.home.hearths.own!.x + 1.7, z: g.home.hearths.own!.z }));
  await toFire();
  await page.getByRole('button', { name: /^Light the fire/ }).tap({ force: true });
  const menu = page.getByRole('region', { name: 'Campfire' });
  await expect(menu.getByText('One more night')).toBeVisible({ timeout: 20_000 });
  await menu.getByRole('button', { name: /^Put wood on the fire/ }).tap();
  await expect(menu.getByRole('img', { name: '3 of 10 wood on the fire' })).toBeVisible();
  await menu.getByRole('button', { name: 'Fill' }).tap();
  await expect(menu.getByText('Lasts 5 nights')).toBeVisible();
  // Cooking is in reach beside the wood, and also when the menu is put away.
  const cook = page.getByRole('button', { name: /^Cook/ });
  await expect(cook).toBeInViewport({ ratio: 1 });
  await menu.getByRole('button', { name: 'Close campfire' }).tap();
  await expect(menu).toHaveCount(0);
  await expect(cook).toBeVisible();
  await page.getByRole('button', { name: 'Open campfire' }).tap();
  await expect(menu).toBeVisible();
  await cook.tap({ force: true });
  await expect(page.getByRole('dialog', { name: 'Campfire' })).toBeVisible();
  await page.keyboard.press('Escape');
  await ask(page, (g) => g.home.hero.place(g.home.ownBed!));
  await expect(page.getByRole('button', { name: 'Sleep' })).toBeEnabled();
});

test('a helper builds with the material for the lighthouse, and the player sees how long it takes', async ({
  page,
}) => {
  await start(page, ({ player, home }) => {
    player.quests = { counts: {}, done: [...FIRST_DAY], pinned: 'mendLighthouse' };
    player.stock = { ...player.stock, hasChest: true, chest: { stone: 2 } };
    home.helpers = [newHelper('fern')];
    home.map.found = ['lighthouse'];
    home.repairs = { lighthouse: { step: 1, left: { stone: 2 }, blows: 0 } };
  });
  await page.evaluate((fire) => {
    const { home } = (window as unknown as DebugWindow).__game;
    home.hero.place(home.freeSpot(home.repairs.edgeOf('lighthouse', fire)));
  }, LANDMARK_SPOTS.lighthouse.fire);
  const sign = page.locator('.build-sign');
  await expect(sign).toContainText('Fern builds', { timeout: 20_000 });
  await expect(sign.locator('b')).toHaveText(/ s$|1 min/);
  await ask(page, (g) => void (g.home.crew.list[0]!.left = 0.5));
  await expect.poll(() => ask(page, (g) => g.home.repairs.stepOf('lighthouse')), { timeout: 20_000 }).toBe(2);
  await expect(sign).toHaveCount(0);
});

test('a cow in the wild gives milk, and its meat takes a hunt', async ({ page }) => {
  await start(page, ({ player }) => {
    player.quests = { counts: {}, done: [...FIRST_DAY], pinned: 'milk' };
    player.stock.hasChest = true;
  });
  await page.getByRole('button', { name: 'Map', exact: true }).tap();
  await expect(page.getByRole('img', { name: 'Cows' })).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await ask(page, (g) => {
    const { hero, herds } = g.home;
    const { position, yaw } = herds.list[0]!.cows[0]!.body;
    hero.place({ x: position.x + Math.cos(yaw) * 1.4, z: position.z - Math.sin(yaw) * 1.4 });
    herds.stop();
  });
  const menu = page.getByRole('region', { name: 'Cow' });
  await expect(menu.getByText(/Beef and hide take a hunt/)).toBeInViewport({ ratio: 1 });
  await menu.getByRole('button', { name: /^Milk it/ }).tap();
  await expect.poll(() => ask(page, (g) => g.player.stock.count('milk')), { timeout: 20_000 }).toBe(1);
  await expect(menu.getByText('Tomorrow', { exact: true })).toBeVisible();
});

test('animals at home give eggs, eat from their trough and get company from the wild', async ({ page }) => {
  await start(page, ({ player, home }) => {
    player.quests = { counts: {}, done: [...FIRST_DAY], pinned: 'eggs' };
    player.stock.hasChest = true;
    player.stock.pack = { carrot: 12 };
    player.xp.farming = 20_000;
    const animal = {
      ...{ coat: 0, pets: 0, petted: false, left: 0, ready: 0, born: false, age: 12, mother: false },
      ...{ carries: 0, rests: 0, warm: 0, happy: false, tookOver: false },
    };
    const [x, z] = [Math.round(CAMP.x), Math.round(CAMP.z)];
    const at = (dx: number, dz: number) => ({ x: x + dx, z: z + dz, turn: 0, key: `${x + dx},${z + dz}` });
    home.pieces.push(
      {
        id: 'henhouse',
        ...at(-5, 2),
        barn: {
          feed: 0,
          treat: 0,
          animals: [
            { ...animal, name: 'Pip', ready: 2 },
            { ...animal, name: 'Dot', coat: 3, born: true },
          ],
        },
      },
      { id: 'cowshed', ...at(5, -3), barn: { feed: 0, treat: 0, animals: [] } },
    );
  });
  await ask(page, (g) => {
    const house = g.home.livestock.barns[0]!;
    g.home.hero.place({ x: house.x - 0.4, z: house.z + 1.3 });
  });
  const menu = page.getByRole('region', { name: 'Hen house' });
  await expect(menu.getByText('The trough is empty')).toBeVisible();
  await menu.getByRole('button', { name: /^Put carrots in the trough/ }).tap();
  // One carrot is a meal for two hens.
  await expect(menu.getByText('Everybody has eaten')).toBeVisible();
  await expect.poll(() => ask(page, (g) => g.player.stock.count('carrot'))).toBe(11);

  await menu.getByRole('button', { name: /^Your hens/ }).tap();
  const sheet = page.getByRole('dialog', { name: 'Your hens' });
  await expect(sheet.getByText('Has 2 eggs for you')).toBeVisible();
  await sheet.getByRole('button', { name: 'Let Dot move to the village for 192 coins' }).tap();
  await sheet.getByRole('button', { name: 'Yes, let Dot go' }).tap();
  await expect.poll(() => ask(page, (g) => g.player.stock.coins)).toBe(192);
  await page.keyboard.press('Escape');

  await menu.getByRole('button', { name: /^Look after all/ }).tap();
  await expect.poll(() => ask(page, (g) => g.player.stock.count('egg')), { timeout: 20_000 }).toBe(2);

  // Meat asks twice, and only a pen gives it without a hunt.
  await menu.getByRole('button', { name: /^Your hens/ }).tap();
  await sheet.getByRole('button', { name: 'Take the meat of Pip' }).tap();
  await sheet.getByRole('button', { name: 'Yes, take the meat of Pip' }).tap();
  await expect.poll(() => ask(page, (g) => g.home.livestock.barns[0]!.barn.animals.length)).toBe(0);
  await page.keyboard.press('Escape');

  // Another square for the hens.
  await menu.getByRole('button', { name: /^Change the pen/ }).tap();
  const squares = () => ask(page, (g) => g.home.livestock.barns[0]!.barn.pen!.squares.length);
  const before = await squares();
  await expect(page.getByText(`Room for ${before} hens`)).toBeVisible();
  await page.getByRole('button', { name: 'Bigger' }).tap();
  await expect.poll(squares).toBe(before + 1);
  await page.getByRole('button', { name: 'Done' }).tap();

  // A cow in front of the gate walks behind the hero into the pen.
  await ask(page, ({ home }) => {
    const gate = home.pens.of(home.livestock.barns[1]!)!.gate!;
    const { body } = home.herds.list[0]!.cows[0]!;
    const at = (k: number, side = 0) => ({
      x: gate.x + gate.out.x * k + gate.out.z * side,
      z: gate.z + gate.out.z * k + gate.out.x * side,
    });
    Object.assign(home.herds.list[0]!, { at: at(4) });
    body.place(at(4));
    home.hero.place(at(4, 1.4));
  });
  await ask(page, (g) => g.home.herds.stop());
  await page.getByRole('region', { name: 'Cow' }).getByRole('button', { name: /lasso/ }).tap();
  await expect.poll(() => ask(page, (g) => g.home.catching.flying === 0 && !!g.home.catching.led)).toBe(true);
  await ask(page, async ({ home }) => {
    const gate = home.pens.of(home.livestock.barns[1]!)!.gate!;
    for (let k = 3; k >= -2.6; k -= 0.35) {
      home.hero.place({ x: gate.x + gate.out.x * k, z: gate.z + gate.out.z * k });
      await new Promise((done) => setTimeout(done, 120));
    }
  });
  await expect.poll(() => ask(page, (g) => g.home.livestock.barns[1]!.barn.animals.length)).toBe(1);
  await expect(page.getByText(/moves in!$/)).toBeVisible();
});

test('somebody who lives here looks after the hens, until the player calls them back', async ({ page }) => {
  await start(page, ({ player, home }) => {
    player.quests = { counts: {}, done: [...FIRST_DAY], pinned: 'eggs' };
    player.stock.hasChest = true;
    player.stock.chest = { carrot: 30 };
    home.helpers = [newHelper('fern')];
    const hen = {
      ...{ coat: 0, pets: 0, petted: false, left: 0, ready: 1, born: false, age: 12, mother: false },
      ...{ carries: 0, rests: 0, warm: 0, happy: false, tookOver: false },
    };
    const [x, z] = [Math.round(CAMP.x), Math.round(CAMP.z)];
    const at = (dx: number, dz: number) => ({ x: x + dx, z: z + dz, turn: 0, key: `${x + dx},${z + dz}` });
    home.pieces.push(
      { id: 'henhouse', ...at(-5, 2), barn: { feed: 0, treat: 0, animals: [{ ...hen, name: 'Pip' }] } },
      { id: 'chest', ...at(0, -4) },
    );
  });
  const hens = () => ask(page, (g) => g.home.livestock.barns[0]!.barn);
  await ask(page, ({ home }) => {
    const { x, z } = home.livestock.barns[0]!;
    home.hero.place({ x: x - 0.4, z: z + 1.3 });
  });
  await page
    .getByRole('region', { name: 'Hen house' })
    .getByRole('button', { name: 'Choose a keeper' })
    .tap();
  const sheet = page.getByRole('dialog', { name: 'Animal keepers' });
  await sheet.getByRole('switch', { name: /^Fern/ }).tap();
  await expect(sheet.getByText('Fern looks after your hens')).toBeVisible();
  await expect(sheet.getByRole('switch', { name: /^Carrots/ })).toBeChecked();
  await sheet.getByRole('button', { name: 'Close' }).tap();
  // Fern brings the egg, and carrots from the chest. All that walking took a slow computer more than a minute, so
  // two seconds of the game pass at once every time.
  const later = () =>
    ask(page, (g) => {
      for (let t = 0; t < 120; t++) g.step(1 / 60);
      const { feed, care } = g.home.livestock.barns[0]!.barn;
      return { egg: care?.brought.egg ?? 0, feed };
    });
  await expect.poll(async () => (await later()).egg, { timeout: 20_000 }).toBeGreaterThan(0);
  await expect.poll(async () => (await later()).feed, { timeout: 20_000 }).toBeGreaterThan(0);
  await page.getByRole('button', { name: /^Helpers/ }).tap();
  await page.getByRole('button', { name: 'Call back' }).tap();
  expect((await hens()).care?.by).toBeNull();
});

test('says when the player can sleep and rest, and what works on meanwhile', async ({ page }) => {
  await start(page, (save) => {
    settled(save, 'trader');
    save.player.quests.counts.bed = 1;
    save.player.energy.nights = 9;
    save.home.pieces.push({
      id: 'furnace',
      ...snap('thing', 5, 3, 0),
      furnace: { queue: ['ore', 'ore', 'ore'], left: 60, out: [] },
    });
  });
  await ask(page, (g) => g.home.hero.place(g.home.ownBed!));
  await expect(page.getByRole('button', { name: /^Sleep in \d:\d0$/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Rest and comfort' }).tap({ force: true });
  const sheet = page.getByRole('dialog', { name: 'Rest and comfort' });
  await expect(sheet.getByText(/^Possible in/)).toBeVisible();
  await expect(sheet.getByRole('img', { name: '2 of 2 left today' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);

  await ask(page, (g) => (g.player.energy.left = 70));
  await ask(page, (g) => g.home.night.restByFire());
  await expect(page.getByText('Your furnace works on for 1 minute')).toBeVisible();
  await expect(page.getByText('One more short rest today')).toBeVisible();
});

test('wins a cape and wears it, and picks up the gems for a full page', async ({ page }) => {
  await start(page, (save) => {
    settled(save, 'storm');
    save.player.quests.free = true;
    save.player.xp.mining = 20_000;
    save.player.quests.counts = { forge: 1, load: 600, layer: 5, star: 1 };
    save.player.book.found = ENTRY_IDS.filter((entry) => entry.startsWith('stones:'));
  });
  await page.getByRole('button', { name: /^Backpack/ }).tap();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('tab', { name: 'Skills' }).tap();
  await sheet.getByRole('button', { name: /^Mining/ }).tap();
  const gems = () => ask(page, (g) => g.player.stock.gems);
  const before = await gems();
  await sheet.getByRole('button', { name: 'Pick up 20 gems' }).tap({ force: true });
  await expect.poll(gems).toBe(before + 20);
  await sheet.getByRole('button', { name: 'Wear it' }).first().tap();
  expect(await ask(page, (g) => g.player.cape)).toEqual({ id: 'mining', isMaster: false });

  await sheet.getByRole('tab', { name: 'Book' }).tap();
  await sheet.getByRole('button', { name: /^Precious stones: 7 of 7, gems to pick up/ }).tap();
  await sheet.getByRole('button', { name: 'Pick up 30 gems' }).tap({ force: true });
  await expect.poll(gems).toBe(before + 50);
  await sheet.getByRole('button', { name: 'Back to all pages' }).tap();
  await expect(sheet.getByText('Look for:')).toBeVisible();
});

test('hunts a deer far from home with a bow', async ({ page }) => {
  await start(page, ({ player }) => {
    Object.assign(player.items.worn, { bow: { id: 'bow2' } });
    player.stock.pack = { arrow: 5 };
  });
  await ask(page, ({ home }) => {
    const { x, z } = home.deer.list[1]!.at;
    home.hero.place(home.freeSpot({ x: x + 20, z }));
  });
  await page.getByRole('button', { name: 'Hunt', exact: true }).tap({ force: true });
  const lessons = page.getByRole('dialog', { name: 'How to hunt' });
  await lessons.getByRole('button', { name: 'On the hunt' }).tap();
  await expect(page.getByRole('img', { name: 'How well you are heard' })).toBeVisible();

  // One that stands still in the open, and a thumb that lets go at the right moment.
  await ask(page, ({ home }) => {
    const deer = home.deer.list[1]!.deer[0]!;
    for (const plant of [...home.plants.near.around(home.hero.position, 12)]) home.plants.remove(plant);
    deer.body.place({ x: home.hero.position.x + 5, z: home.hero.position.z }, Math.PI / 2);
    Object.assign(deer, { goal: null, stays: 1e6, pose: 'graze' });
    // It stands to the right of the middle, so a finger has to turn the view first.
    home.stalk.turn(Math.PI / 2 + 0.7 - home.stalk.look);
  });
  await page.waitForTimeout(300);
  expect(await ask(page, (g) => g.home.stalk.canDraw)).toBe(false);
  const view = (await page.getByTestId('look').boundingBox())!;
  const [x, y] = [view.x + view.width * 0.5, view.y + view.height * 0.45];
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let moved = 0; !(await ask(page, (g) => g.home.stalk.canDraw)) && moved < 150; moved += 8)
    await page.mouse.move(x + moved, y);
  await page.mouse.up();
  await expect.poll(() => ask(page, (g) => g.home.stalk.canDraw)).toBe(true);
  const bow = await page.getByRole('button', { name: /^Hold to draw/ }).boundingBox();
  await page.mouse.move(bow!.x + bow!.width / 2, bow!.y + bow!.height / 2);
  await page.mouse.down();
  await page.waitForFunction(
    () => {
      const { stalk } = (window as unknown as DebugWindow).__game.home;
      return stalk.ring !== null && stalk.ring < stalk.gold * 0.8;
    },
    null,
    { polling: 'raf' },
  );
  await page.mouse.up();
  await expect.poll(() => ask(page, (g) => g.player.quests.did('deer')), { timeout: 20_000 }).toBeTruthy();
  await page.getByRole('button', { name: 'Stop hunting' }).tap();
  await expect(page.getByRole('button', { name: 'Build', exact: true })).toBeVisible();
});
