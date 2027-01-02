import { describe, expect, it } from 'vitest';
import {
  FAVORS,
  FOLK_IDS,
  folkInfo,
  folkOf,
  GREAT_FIRE,
  GREAT_FIRES,
  PIECES,
  pieceInfo,
  QUEST_IDS,
  questInfo,
  WORTH,
  type FolkId,
  type PieceId,
} from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance, type Vec2 } from '../math';
import { Rng } from '../rng';
import { dayWith } from '../rules/energy';
import { snap } from '../rules/grid';
import { HOME_RIVER } from './island';
import { PLAYER } from './pieces';
import { wearing } from '../rules/items';

type Plan = readonly [PieceId, number, number, number];
const walls = (wall: PieceId, door: PieceId): Plan[] => [
  [wall, -3, -4, 0],
  [wall, -1, -4, 0],
  [wall, -3, 0, 0],
  [door, -1, 0, 0],
  [wall, -4, -3, 1],
  [wall, -4, -1, 1],
  [wall, 0, -3, 1],
  [wall, 0, -1, 1],
];
/** Homes that suit each of them, around the start. */
const HOMES: Record<'poppy' | 'torben' | 'wren', { at: Vec2; plan: Plan[] }> = {
  poppy: {
    at: { x: -8, z: -4 },
    plan: [...walls('wall', 'door'), ['bed', -3, -3, 0], ['table', -1, -3, 0], ['stool', -3, -1, 0]],
  },
  torben: {
    at: { x: -8, z: -12 },
    plan: [...walls('wallStone', 'doorStone'), ['bed', -3, -3, 0], ['grindstone', -1, -3, 0]],
  },
  wren: {
    at: { x: 2, z: 4 },
    plan: [...walls('wall', 'door'), ['bed', -3, -3, 0], ['plant', -1, -3, 0], ['rug', -3, -1, 0]],
  },
};

/** After the first copper tool, with everything the fire can ask for. */
function start(state?: GameState) {
  const fresh = newGame();
  fresh.player.items = wearing({ axe: 2, pick: 2 });
  fresh.player.quests = {
    counts: { forge: 1 },
    done: ['flint', 'tree', 'pick', 'stone', 'chest', 'room', 'bed', 'sleep', 'smelt', 'forge'],
    pinned: 'embers',
    free: true,
  };
  fresh.player.stock.hasChest = true;
  const events = new Emitter<GameEvents>();
  const game = new Game(state ?? fresh, new Rng(3), events);
  const { home, player } = game;
  home.playing = true;
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) game.step(1 / 60);
  };
  const fill = () => {
    const all = {
      wood: 20,
      oak: 20,
      willow: 20,
      stone: 20,
      bar: 20,
      bronzebar: 20,
      ironbar: 20,
      ore: 20,
      fish: 20,
    };
    Object.assign(player.stock.chest, all);
  };
  const visit = () => {
    home.hero.place({ x: home.greatFire.x + 2.9, z: home.greatFire.z });
    run(0.5);
  };
  /** Does what the fire asks until this many steps are done, or nothing goes on. */
  const workUntil = (step: number) => {
    visit();
    for (let i = 0; i < 80 && home.greatFire.step < step; i++) {
      fill();
      if (home.offer?.id === 'repair') home.accept();
      run(1);
    }
    run(4);
  };
  const settle = (id: keyof typeof HOMES) => {
    home.folk.promise(id);
    const { at, plan } = HOMES[id];
    for (const [piece, x, z, turn] of plan)
      home.pieces.add({ id: piece, ...snap(PIECES[piece].kind, x + at.x, z + at.z, turn) });
    home.moveIn();
    run(1);
  };
  /** The first bed at a camp is always the player's. */
  const ownHouse = () => {
    for (const [piece, x, z, turn] of walls('wall', 'door'))
      home.pieces.add({ id: piece, ...snap('edge', x + 14, z + 14, turn) });
    home.pieces.add({ id: 'bed', ...snap('thing', 11, 11, 0), owner: PLAYER });
    home.moveIn();
  };
  const sleep = () => {
    home.night.sleep();
    run(14);
  };
  return { game, home, player, events, run, fill, visit, workUntil, settle, ownHouse, sleep };
}

describe('The Great Fire', () => {
  it('has quests that ask for exactly its steps', () => {
    const steps = QUEST_IDS.filter((id) => questInfo(id).deed === 'fire').map((id) => questInfo(id).of ?? 1);
    expect(steps).toEqual(GREAT_FIRES.home.steps.map((_, i) => i + 1));
    // Everyone who is needed for a step can be there by then.
    GREAT_FIRES.home.steps.forEach(({ folk = 0 }, step) => {
      expect(folkOf('home').filter((id) => folkInfo(id).after <= step).length).toBeGreaterThanOrEqual(folk);
    });
  });

  it('counts a step for its quest, also when the game was closed right after the last blow', () => {
    const { game, home, player, workUntil } = start();
    workUntil(1);
    expect(player.quests.times('fire')).toBe(1);
    const saved = structuredClone(game.save());
    saved.player.quests.counts.fire = 0;
    const again = start(saved);
    again.home.play();
    expect([home.greatFire.step, again.player.quests.times('fire')]).toEqual([1, 1]);
  });

  it('stands in open ground, and is only a ruin until the first copper tool', () => {
    const { home, visit } = start();
    expect(home.plants.near.around(home.greatFire, 5)).toHaveLength(0);
    expect(HOME_RIVER.edge(home.greatFire.x, home.greatFire.z)).toBeGreaterThan(5);
    visit();
    expect(home.offer).toMatchObject({ id: 'repair', label: 'Clear the old stones' });
    expect(home.guide.landmark()).toMatchObject({ type: 'greatfire' });

    const novice = newGame();
    const other = start(novice);
    other.visit();
    expect(other.home.offer?.id).not.toBe('repair');
  });

  it('goes to another place when the player lives on the first one', () => {
    const old = newGame();
    const [first, second] = GREAT_FIRES.home.spots;
    old.home.pieces = [{ id: 'table', ...snap('thing', first!.x, first!.z, 0) }];
    const { home, game } = start(old);
    expect(home.greatFire).toMatchObject(second!);
    expect(home.pieces.has('table')).toBe(true);
    // And stays there, whatever happens to the table.
    const saved = game.save();
    saved.home.pieces = [];
    expect(start(saved).home.greatFire).toMatchObject(second!);
  });

  it('keeps what was brought in the save', () => {
    const { game, home, workUntil } = start();
    workUntil(1);
    const { left, step } = game.save().home.greatFires.home!;
    expect(step).toBe(1);
    expect(left.stone).toBeLessThan(20);
    expect(start(game.save()).home.greatFire.left).toEqual(home.greatFire.left);
  });

  it('takes nothing between two chapters, before the first neighbour lives here', () => {
    const { home, player, fill, visit, run, workUntil } = start();
    player.quests.free = false;
    workUntil(2);
    fill();
    const { left } = home.greatFire;
    const before = { ...left };
    visit();
    run(3);
    expect([home.greatFire.asks, home.greatFire.left]).toEqual([false, before]);
    player.chooseFreely();
    run(3);
    expect(left.stone).toBeLessThan(before.stone!);
  });

  it('comes back step by step, with a neighbour for each of the last ones', () => {
    const { home, player, events, run, visit, workUntil, settle, ownHouse, sleep } = start();
    const waits: number[] = [];
    const came: FolkId[] = [];
    let lit = 0;
    events.on('fireWaits', ({ folk }) => waits.push(folk));
    events.on('folkCame', ({ id }) => came.push(id));
    events.on('fireLit', () => (lit += 1));
    ownHouse();
    sleep();
    const day = home.night.fullDay;

    workUntil(2);
    expect(came).toEqual(['poppy']);
    expect(home.greatFire.hasBoard).toBe(true);
    // Nobody lives here yet, so the bowl waits.
    workUntil(3);
    expect([home.greatFire.step, waits]).toEqual([2, [1]]);
    settle('poppy');
    workUntil(3);
    expect(home.greatFire.step).toBe(3);
    settle('torben');
    workUntil(4);
    settle('wren');
    expect(home.folk.living.map(({ id }) => id)).toEqual(folkOf('home'));
    workUntil(5);
    expect([came, lit]).toEqual([['poppy', 'torben', 'wren'], 0]);
    const seen = () => home.explorer.seen.reduce((sum, s) => sum + s, 0);
    const before = seen();
    visit();
    home.accept();
    run(6);
    expect([lit, home.greatFire.isLit]).toEqual([1, true]);
    expect(seen()).toBeGreaterThan(before + 1000);
    expect(home.night.fullDay).toBe(day + GREAT_FIRE.longerDay);
    expect(player.quests.quest('light').count).toBe(6);
    // It cooks like any other fire.
    visit();
    expect(home.kitchen.fire).toBe(home.greatFire);
  }, 30_000);
});

describe('Neighbours', () => {
  it('want things that the game has, and ask for goods with a price', () => {
    for (const id of FOLK_IDS) {
      const { wishes, favors, gift } = folkInfo(id);
      expect(pieceInfo(gift).giftOf).toBe(id);
      for (const wish of wishes) if ('has' in wish) expect(pieceInfo(wish.has).plan).toBeUndefined();
      // There is always something new to ask.
      expect(favors.filter(({ after }) => !after).length).toBeGreaterThan(1);
      for (const { good, worth } of favors) expect(worth ?? WORTH[good]).toBeGreaterThan(0);
    }
  });

  it('only move in when the house is what they asked for', () => {
    const { home, events, workUntil, ownHouse, run, player } = start();
    ownHouse();
    workUntil(2);
    const { at, plan } = HOMES.poppy;
    const build = ([piece, x, z, turn]: Plan) =>
      home.pieces.add({ id: piece, ...snap(PIECES[piece].kind, x + at.x, z + at.z, turn) });
    for (const part of plan.slice(0, -1)) build(part);
    home.moveIn();
    expect(home.folk.living).toHaveLength(0);
    const camper = home.folk.camper('poppy')!;
    home.hero.place({ x: camper.body.position.x + 2, z: camper.body.position.z });
    run(0.5);
    let talks = 0;
    events.on('folkTalks', () => (talks += 1));
    expect(home.offer).toMatchObject({ id: 'talk', label: 'Say hello' });
    home.accept();
    expect(talks).toBe(1);
    home.folk.promise('poppy');
    run(3);
    expect(home.folk.living).toHaveLength(0);
    expect(home.folk.wishesOf('poppy').map(({ granted }) => granted)).toEqual([true, true, false]);
    player.quests.finish('meetPoppy');
    player.pin('homePoppy');
    expect(home.guide.wantedPiece()).toBe('stool');
    build(plan.at(-1)!);
    home.moveIn();
    run(1);
    expect(home.folk.neighbor('poppy')?.bed).toBeTruthy();
    expect(home.folk.campers).toHaveLength(0);
  }, 20_000);

  it('do not take the home of a helper, and nobody takes theirs', () => {
    const { game, home, workUntil, settle, ownHouse } = start();
    ownHouse();
    workUntil(2);
    settle('poppy');
    home.strangers.promise(home.strangers.list[0]!);
    expect(home.helpers).toHaveLength(0);
    const again = start(game.save());
    expect(again.home.folk.neighbor('poppy')?.bed).toBeTruthy();
    expect(again.home.helpers).toHaveLength(0);
  }, 20_000);

  it('pin requests that wait, and become friends', () => {
    const { game, home, player, run, fill, workUntil, settle, ownHouse, sleep } = start();
    ownHouse();
    workUntil(2);
    settle('poppy');
    const poppy = home.folk.neighbor('poppy')!;
    const { favor } = poppy;
    expect(favor).toBeTruthy();
    sleep();
    expect(poppy.favor).toBe(favor);
    expect(home.lockOn('cauldron')).toContain('Poppy');
    let gems = 0;
    for (let i = 0; i < FAVORS.hearts.at(-1)!; i++) {
      fill();
      const before = player.stock.gems;
      const last = poppy.favor!.index;
      expect(home.folk.grant(poppy)).toBe(true);
      gems = player.stock.gems - before;
      expect(gems).toBeGreaterThanOrEqual(FAVORS.least);
      expect(home.folk.grant(poppy)).toBe(false);
      home.folk.dawn();
      expect(poppy.favor!.index).not.toBe(last);
    }
    expect(poppy.hearts).toBe(5);
    expect(gems).toBeGreaterThanOrEqual(FAVORS.gems[5]!);
    expect(home.lockOn('cauldron')).toBe('');
    expect(player.quests.times('bestfriends')).toBe(1);
    run(3);
    const again = start(game.save());
    expect(again.home.folk.neighbor('poppy')).toMatchObject({ done: 15, favor: poppy.favor });
  }, 20_000);

  it('give something every morning, and never change the world', () => {
    const { home, player, events, run, workUntil, settle, ownHouse, sleep } = start();
    ownHouse();
    workUntil(2);
    settle('poppy');
    workUntil(3);
    settle('torben');
    workUntil(4);
    settle('wren');
    for (const good of ['grilled', 'bar', 'bronzebar', 'ironbar'] as const)
      player.stock.use(good, player.stock.count(good));
    let gifts: GameEvents['morning']['gifts'] = [];
    events.on('morning', (e) => (gifts = e.gifts));
    const trees = home.plants.list.length;
    home.hero.place({ x: 9, z: 16 });
    home.setAutoWork(false);
    run(60);
    const before = player.stock.seeds;
    sleep();
    expect(gifts.map(({ id }) => id)).toEqual(folkOf('home'));
    // The same night may bring more, such as a chest on the beach.
    expect(player.stock.count('grilled')).toBeGreaterThanOrEqual(1);
    expect(player.stock.seeds).toBeGreaterThanOrEqual(before + 1);
    expect(home.plants.list).toHaveLength(trees);
  }, 30_000);

  it('sit around the fire in the evening', () => {
    const { home, player, run, workUntil, settle, ownHouse } = start();
    ownHouse();
    workUntil(2);
    settle('poppy');
    player.energy.use(dayWith(0, 0) * 0.8);
    home.hero.place({ x: 9, z: 16 });
    home.setAutoWork(false);
    run(45);
    const { body } = home.folk.neighbor('poppy')!;
    expect(distance(body.position, home.greatFire)).toBeLessThan(3.5);
    expect(body.gait).toBe('sit');
  }, 20_000);
});
