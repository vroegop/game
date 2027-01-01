import { describe, expect, it } from 'vitest';
import {
  BUILD_TIMES,
  CARRY,
  GATE,
  MOST_LYING,
  PIECES,
  QUEST_IDS,
  timberOf,
  type GoodId,
  type PieceId,
  type QuestId,
  SMELT,
} from './data';
import { Emitter } from './events';
import { Game, newGame, type GameState } from './game';
import type { GameEvents } from './gameEvents';
import { newHelper } from './home/helpers';
import { CAMP, FIRST_FLINT, HOME_ISLAND, HOME_RIVER } from './home/island';
import { homeLayout } from './home/layout';
import { distance, headingTo, type Vec2 } from './math';
import { dayWith } from './rules/energy';
import { Rng } from './rng';
import { inRoom, snap } from './rules/grid';
import type { QuestState } from './rules/quests';
import { defaultSave, parseSave } from './save/schema';
import { wearing } from './rules/items';

const DT = 1 / 60;

function start(change: (state: GameState) => void = () => undefined, seed = 1) {
  const state = newGame();
  change(state);
  const events = new Emitter<GameEvents>();
  const game = new Game(state, new Rng(seed), events);
  game.home.playing = true;
  const run = (seconds: number, each?: () => boolean | void) => {
    for (let t = 0; t < seconds; t += DT) {
      if (each?.()) return true;
      game.step(DT);
    }
    return false;
  };
  const { home } = game;
  /** Steers like a thumb, and lets go close to the goal. */
  const walkTo = (to: Vec2, near = 0.4, seconds = 20) => {
    const arrived = run(seconds, () => {
      home.input.heading = headingTo(home.hero.position, to);
      home.input.amount = 1;
      return distance(home.hero.position, to) < near;
    });
    home.input.amount = 0;
    game.step(DT);
    return arrived;
  };
  const give = (goods: Partial<Record<GoodId, number>>) => Object.assign(home.player.stock.chest, goods);
  const count = <K extends keyof GameEvents>(type: K) => {
    const seen: GameEvents[K][] = [];
    events.on(type, (e) => void seen.push(e));
    return seen;
  };
  return { game, home, events, run, walkTo, give, count };
}
const withTools = (state: GameState) => {
  state.player.items = wearing({ axe: 1, pick: 1 });
};
const upTo = (pinned: QuestId): QuestState => ({
  counts: {},
  done: QUEST_IDS.slice(0, QUEST_IDS.indexOf(pinned)),
  pinned,
});
const house: [PieceId, number, number, number][] = [
  ['wall', -3, -4, 0],
  ['wall', -1, -4, 0],
  ['wall', -3, 0, 0],
  ['door', -1, 0, 0],
  ['wall', -4, -3, 1],
  ['wall', -4, -1, 1],
  ['wall', 0, -3, 1],
  ['wall', 0, -1, 1],
];

describe('the first minutes', () => {
  it('leads from a flint on the bank to an axe, a pickaxe and a chest', () => {
    const { game, home, walkTo, run, count } = start();
    const { stock, gear, quests } = game.player;
    expect(home.guide.landmark()).toMatchObject({ type: 'loose', loose: { what: 'flint' } });
    walkTo(FIRST_FLINT);
    run(3);
    expect(stock.count('flint')).toBe(1);
    expect(quests.pinned).toBe('tree');

    // Hands off the screen beside a tree: the hero fells it with the bare flint, and it becomes an axe.
    const felled = count('treeFalls');
    const { plant } = home.guide.landmark() as { plant: Vec2 };
    walkTo(plant, 1.6);
    run(12);
    expect(felled.length).toBeGreaterThanOrEqual(1);
    expect([gear.axe, stock.count('flint')]).toEqual([1, 0]);
    expect(stock.count('wood')).toBeGreaterThanOrEqual(timberOf('pine').yields);

    // The second flint has washed up in the meantime.
    const { loose } = home.guide.landmark() as { loose: Vec2 };
    walkTo(loose);
    run(1);
    expect(home.offer).toMatchObject({ id: 'make', cost: { flint: 1, wood: 2 } });
    home.accept();
    expect(gear.pick).toBe(1);

    // At the campfire a house with the player's bed comes first.
    for (const [id, x, z, turn] of [...house, ['bed', -3, -3, 0] as const]) {
      stock.pack.wood = 10;
      expect(home.build(id, snap(PIECES[id].kind, x, z, turn)), `${id} at ${x},${z}`).toBe(true);
    }
    stock.pack.wood = 8;
    home.openBuilder();
    expect(home.builder.active).toBe(true);
    home.builder.choose('chest');
    home.builder.tap({ x: -1, z: 1 });
    expect(home.builder.problem).toBe('');
    home.builder.confirm();
    // Building a station ends build mode.
    expect(home.builder.active).toBe(false);
    expect(stock.limit('stone')).toBe(20);
    expect(stock.count('wood')).toBe(0);
  });

  it('keeps flint coming, only on the river banks, until both tools are made', () => {
    for (let seed = 1; seed < 12; seed++) {
      const { home, run } = start((s) => (s.home.loose = []), seed);
      run(10);
      const flint = home.lying('flint');
      expect(flint).not.toBeNull();
      const edge = HOME_RIVER.edge(flint!.x, flint!.z);
      expect(edge).toBeGreaterThan(0.4);
      expect(edge).toBeLessThan(1);
    }
    const { home, run } = start((s) => {
      withTools(s);
      s.home.loose = [];
    });
    run(10);
    expect(home.lying('flint')).toBeNull();
  });
});

describe('the river', () => {
  it('stops the hero, except at the fords', () => {
    const cross = (from: Vec2, heading: number) => {
      const { home, run } = start();
      home.hero.place(from);
      home.input.heading = heading;
      home.input.amount = 1;
      run(2.5);
      return home.hero.position;
    };
    const side = (p: Vec2) => {
      const { x, z, heading } = HOME_RIVER.nearest(p);
      return Math.sign((p.x - x) * Math.cos(heading) - (p.z - z) * Math.sin(heading));
    };
    for (const ford of HOME_RIVER.fords) {
      const from = HOME_RIVER.bank(ford, -1, 1.2);
      const to = HOME_RIVER.bank(ford, 1, 1.2);
      expect(side(cross(from, headingTo(from, to)))).toBe(side(to));
      expect(HOME_RIVER.between(from, to)).toBe(false);
    }
    const deep = HOME_RIVER.nearest({ x: 4.4, z: 6 });
    const from = HOME_RIVER.bank(deep, -1, 1.2);
    const to = HOME_RIVER.bank(deep, 1, 1.2);
    expect(side(cross(from, headingTo(from, to)))).toBe(side(from));
    expect(HOME_RIVER.between(from, to)).toBe(true);
  });
  it('has nothing standing in it', () => {
    const { home } = start();
    for (const p of home.plants.list) expect(HOME_RIVER.edge(p.x, p.z)).toBeGreaterThan(p.r * 0.5);
    const { x, z } = HOME_RIVER.nearest({ x: 4, z: 6 });
    expect(home.problemWith('wall', snap('edge', x, z, 0))).toMatch(/river/);
  });
  it('makes room for a home from before the river', () => {
    const { x, z } = HOME_RIVER.nearest({ x: 4, z: 6 });
    const { home, game } = start((s) => {
      s.player.stock.hasChest = true;
      s.home.pieces = [
        { id: 'chest', ...snap('thing', x, z, 0) },
        { id: 'table', ...snap('thing', x - 2, z + 2, 0) },
        { id: 'barrel', ...snap('thing', -3, -1, 0) },
      ];
    });
    expect(home.pieces.list.map((p) => p.id)).toEqual(['chest', 'barrel']);
    for (const p of home.pieces.list) expect(home.problemWith(p.id, p, p)).toBe('');
    expect(game.player.stock.count('wood')).toBe(3);
  });
});

describe('gathering', () => {
  /** The hero has just walked up, with the thumb off the screen. */
  const stopAt = (game: Game, x: number, z: number) => {
    const { home } = game;
    home.hero.place({ x, z });
    home.input.amount = 0.2;
    game.step(DT);
    home.input.amount = 0;
  };
  it('leaves trees standing without room for the wood, unless the player insists', () => {
    const { home, game, run, count } = start((s) => {
      withTools(s);
      s.player.stock.pack = { wood: CARRY.first };
    });
    const refused = count('refused');
    const felled = count('treeFalls');
    stopAt(game, 3.6, 1.1);
    run(2);
    expect(refused).toEqual([{ good: 'wood', packFull: true }]);
    expect(home.offer).toMatchObject({ id: 'clear', label: 'Fell anyway' });
    run(5);
    expect(felled).toHaveLength(0);
    home.accept();
    run(5);
    expect(felled).toHaveLength(1);
    // The logs wait on the ground.
    const logs = () => home.loose.filter((l) => l.what === 'wood').length;
    const left = logs();
    expect(left).toBeGreaterThan(0);
    expect(home.offer?.id).toBe('clear');
    expect(game.save().home.loose.filter((l) => l.what === 'wood')).toHaveLength(left);
    // As soon as there is room, the hero takes them.
    game.player.stock.use('wood', 10);
    run(2);
    expect(logs()).toBe(0);
    expect(game.player.stock.count('wood')).toBeGreaterThanOrEqual(left);
  });
  it('keeps a limited number of goods on the ground, and the newest of them', () => {
    const { home } = start(withTools);
    home.scatter('stone', 3, { x: 2, z: 2 });
    home.scatter('wood', MOST_LYING, { x: 3, z: 3 });
    const count = (what: string) => home.loose.filter((l) => l.what === what).length;
    expect([count('stone'), count('wood')]).toEqual([0, MOST_LYING]);
    expect(count('string')).toBeGreaterThan(0);
  });
  it('says once per visit that there is no room for what lies there', () => {
    const { home, run, count } = start((s) => {
      s.player.stock.pack = { wood: CARRY.first };
    });
    const refused = count('refused');
    const { x, z } = home.hero.position;
    for (const off of [1, 1.4, 1.8]) home.lay('wood', { x: x + off, z });
    run(12);
    expect(refused).toHaveLength(1);
    home.hero.place({ x: x - 12, z });
    run(4);
    home.hero.place({ x, z });
    run(12);
    expect(refused).toHaveLength(2);
    expect(home.loose.filter((l) => l.what === 'wood')).toHaveLength(3);
  });
  it('still mines with a full stock of wood', () => {
    const { home, game, run } = start((s) => {
      withTools(s);
      Object.assign(s.player.stock, { hasChest: true, chest: { wood: 20 } });
    });
    const rock = home.plants.list.find((p) => p.type === 'rock' && p.kind === 'stone')!;
    stopAt(game, rock.x, rock.z + rock.r + 0.6);
    run(12);
    expect(game.player.stock.count('stone')).toBeGreaterThan(0);
  });
  it('makes room at the chest', () => {
    const { home, game, give, run, count } = start((s) => {
      s.player.stock.hasChest = true;
      s.player.stock.gems = 5;
      s.home.pieces = [{ id: 'chest', ...snap('thing', 1, 1, 0) }];
    });
    const grown = count('storageGrown');
    home.hero.place({ x: 1, z: 2.5 });
    give({ wood: 20, stone: 20 });
    run(0.5);
    expect(home.menu).toMatchObject({ id: 'chest' });
    expect(home.expand('wood')).toBe(true);
    expect(grown).toEqual([{ good: 'wood', limit: 40 }]);
    expect(game.player.stock.count('wood')).toBe(0);
    // Stone is full too, but there are no gems left.
    expect(home.expand('stone')).toBe(false);
  });

  it('keeps the button of an anvil beside the menu of a chest', () => {
    const { home, run } = start((s) => {
      withTools(s);
      s.player.stock.hasChest = true;
      s.home.pieces = [
        { id: 'chest', ...snap('thing', 1, 1, 0) },
        { id: 'anvil', ...snap('thing', 3, 1, 0) },
      ];
    });
    home.hero.place({ x: 1.6, z: 2.5 });
    run(0.5);
    expect(home.menu).toMatchObject({ id: 'chest' });
    expect(home.beside).toMatchObject({ id: 'forge' });
    home.closeMenu();
    expect(home.offer).toMatchObject({ id: 'forge' });
  });

  it('fells own trees only on request', () => {
    const { home, game, run } = start((s) => {
      withTools(s);
      s.home.felled = homeLayout().trees.map((_, i) => i);
      s.home.planted = [{ x: 4, z: 1, kind: 'pine', size: 1, turn: 0, left: 0 }];
    });
    home.hero.place({ x: 4, z: 2.5 });
    run(6);
    expect(home.plants.trees.filter((t) => !t.outer)).toHaveLength(1);
    expect(home.offer?.id).toBe('fell');
    home.accept();
    run(8);
    expect(home.plants.trees.filter((t) => !t.outer)).toHaveLength(0);
    // The last tree always leaves a seed, so nobody can run out of wood for good.
    expect(game.player.stock.seeds).toBe(1);
  });

  it('never leaves the island or walks through trees', () => {
    const { home, run } = start(withTools);
    const rng = new Rng(5);
    let left = 0;
    run(120, () => {
      if ((left -= DT) <= 0) {
        left = rng.range(1, 4);
        home.input.heading = rng.range(0, 6.28);
        home.input.amount = 1;
      }
      const { x, z } = home.hero.position;
      if (HOME_ISLAND.inland(x, z) < 1) throw new Error('in the sea');
    });
    for (const p of home.plants.list) expect(distance(p, home.hero.position)).toBeGreaterThan(p.r);
  });
});

describe('building', () => {
  const build = (home: Game['home'], id: PieceId, x: number, z: number, turn = 0) =>
    home.build(id, snap(PIECES[id].kind, x, z, turn));

  it('refuses trees, the sea, the camp, the gate and taken places', () => {
    const { home, give } = start((s) => void (s.player.stock.hasChest = true));
    give({ wood: 100 });
    const why = (id: PieceId, x: number, z: number) => home.problemOnSite(id, snap(PIECES[id].kind, x, z, 0));
    expect(why('chest', 5.6, 0.6)).toMatch(/tree/);
    expect(why('chest', -72, 6)).toMatch(/sea/);
    expect(why('chest', CAMP.x, CAMP.z)).toMatch(/camp/);
    expect(why('chest', GATE.x, GATE.z)).toMatch(/gate/);
    build(home, 'floor', 1, 1);
    expect(why('floor', 1, 1)).toMatch(/Already/);
  });

  it('gives back the full price, but not without room', () => {
    const { home, give, game } = start((s) => (s.player.stock.hasChest = true));
    give({ wood: 6 });
    build(home, 'bed', 1, 1);
    expect(game.player.stock.count('wood')).toBe(0);
    const [bed] = home.pieces.list;
    give({ wood: 15, stone: 20 });
    expect(home.takePiece(bed!)).toBe('No room for the wood');
    give({ wood: 0 });
    expect(home.takePiece(bed!)).toBe('');
    expect(game.player.stock.count('wood')).toBe(6);
  });

  it('puts a moved piece back when the player cancels', () => {
    const { home } = start((s) => (s.home.pieces = [{ id: 'barrel', ...snap('thing', 1, 1, 0) }]));
    const [barrel] = home.pieces.list;
    home.openBuilder();
    home.builder.tap({ x: 1, z: 1 });
    expect(home.builder.moving).toBe(barrel);
    home.builder.drag(4, 0);
    home.builder.cancel();
    expect(barrel).toMatchObject({ x: 1, z: 1 });
  });
});

describe('helpers', () => {
  const cleared = (s: GameState) => {
    withTools(s);
    s.player.stock.hasChest = true;
    s.player.stock.upgrades = { wood: 3 };
    s.home.pieces = [{ id: 'chest', ...snap('thing', 1, 1, 0) }];
    s.home.felled = [0, 1, 2, 3, 4];
  };
  const place = (home: Game['home'], id: PieceId, x: number, z: number, turn = 0) =>
    expect(home.build(id, snap(PIECES[id].kind, x, z, turn)), `${id} at ${x},${z}`).toBe(true);

  const twoHouses = (home: Game['home']) => {
    for (const dx of [0, 6]) {
      for (const [id, x, z, turn] of house) place(home, id, x + dx, z, turn);
      place(home, 'bed', dx - 3, -3);
    }
  };
  const goToFern = (home: Game['home']) => {
    const fern = home.strangers.list[0]!;
    home.hero.place({ x: fern.body.position.x + 2, z: fern.body.position.z });
    return fern;
  };

  it('wait in the world, and nobody moves in before the player promised it', () => {
    const { home, game, give, run, count } = start(cleared);
    const talks = count('strangerTalks');
    const movedIn = count('helperMovedIn');
    give({ wood: 90 });
    twoHouses(home);
    run(2);
    expect(home.pieces.homes).toHaveLength(2);
    expect(home.helpers).toHaveLength(0);

    const fern = goToFern(home);
    run(0.5);
    expect(home.offer).toMatchObject({ id: 'talk', label: 'Say hello' });
    home.accept();
    expect(talks).toEqual([{ stranger: fern }]);
    // Only talking promises nothing.
    run(2);
    expect(home.helpers).toHaveLength(0);

    // The house is there already, so they come at once, and walk there from their camp.
    home.strangers.promise(fern);
    run(1);
    expect(movedIn).toMatchObject([{ helper: { id: 'fern', name: 'Fern' } }]);
    expect(home.strangers.list).toHaveLength(0);
    const [helper] = home.helpers;
    expect(home.pieces.homes.map((bed) => bed.owner)).toEqual([0, 1]);
    expect(distance(helper!.body.position, helper!.bed)).toBeGreaterThan(20);
    const freed = count('helperFreed');
    run(40);
    expect(freed).toHaveLength(0);
    expect(distance(helper!.body.position, helper!.bed)).toBeLessThan(16);
    expect(game.player.quests.did('helper')).toBe(true);
  });

  it('leave room around their camp, and remember a promise', () => {
    const { home, game, run } = start((s) => {
      cleared(s);
      s.player.quests = upTo('meet');
    });
    const fern = goToFern(home);
    expect(home.problemOnSite('wall', snap('edge', fern.fire.x + 2, fern.fire.z, 0))).toMatch(/camps/);
    home.strangers.promise(fern);
    run(1);
    expect(home.offer).toMatchObject({ label: 'Talk to Fern' });
    expect(game.player.quests.pinned).toBe('helper');
    const again = new Game(game.save(), new Rng(2));
    expect(again.home.strangers.promised.map(({ id }) => id)).toEqual(['fern']);
  });

  it('need a second house with a bed, get out through the door, and bring wood', () => {
    const { home, game, give, run, count } = start(cleared);
    give({ wood: 60 });
    const closed = count('roomClosed');
    const movedIn = count('playerMovedIn');
    for (const [id, x, z, turn] of house) place(home, id, x, z, turn);
    run(1);
    expect(closed).toMatchObject([{ state: 'empty' }]);
    // The first bed is always the player's.
    place(home, 'bed', -3, -3);
    run(1);
    expect(movedIn).toHaveLength(1);
    expect(home.helpers).toHaveLength(0);

    home.strangers.promise(home.strangers.list[0]!);
    for (const [id, x, z, turn] of house) place(home, id, x + 6, z, turn);
    place(home, 'bed', 3, -3);
    run(1);
    expect(home.helpers).toHaveLength(1);
    expect(home.pieces.homes.map((bed) => bed.owner)).toEqual([0, 1]);
    const [helper] = home.helpers;
    const theirs = home.pieces.rooms.find((room) => inRoom(room, helper!.bed))!;
    expect(inRoom(theirs, helper!.body.position)).toBe(true);

    const before = game.player.stock.count('wood');
    let wentOut = false;
    run(150, () => {
      wentOut ||= !inRoom(theirs, helper!.body.position);
    });
    expect(wentOut).toBe(true);
    expect(game.player.stock.count('wood')).toBeGreaterThan(before);
    // They never fell a tree: only the player changes the world.
    expect(count('treeFalls')).toHaveLength(0);
  });

  it('gather only near their own bed, and say so when nothing grows there', () => {
    const { home, game, run, count } = start((s) => {
      cleared(s);
      s.home.helpers = [newHelper('fern')];
      s.home.felled = homeLayout().trees.map((_, i) => i);
      s.home.pieces.push({ id: 'bed', owner: 1, ...snap('thing', -3, -3, 0) });
    });
    const lost = count('helperIdle');
    run(60);
    expect(lost).toMatchObject([{ why: 'nowhere' }]);
    expect(game.player.stock.count('wood')).toBe(0);
    home.plants.plant({ x: 1, z: -3 }, new Rng(2)).left = 0.1;
    run(100);
    expect(game.player.stock.count('wood')).toBeGreaterThan(0);
  });

  it('keep working while the game is closed, until there is plenty of wood', () => {
    const { game } = start((s) => {
      s.player.stock.hasChest = true;
      s.home.helpers = [newHelper('fern'), newHelper('bram')];
      s.home.planted = [{ x: 4, z: 1, kind: 'pine', size: 1, turn: 0, left: 50 }];
      s.home.pieces = [
        { id: 'furnace', ...snap('thing', 1, 1, 0), furnace: { queue: ['ore'], left: 8, out: [] } },
        { id: 'chest', ...snap('thing', -1, 1, 0) },
      ];
    });
    expect(game.away(36 * 4)).toEqual({
      brought: { wood: 4 },
      bars: 1,
      flour: 0,
      cloth: 0,
      trees: 1,
      crops: 0,
      built: [],
      animals: {},
      kept: [],
      mine: null,
    });
    game.away(1e6);
    expect(game.player.stock.count('wood')).toBe(16);
  });

  /** A chest and a helper's bed in the open, and a player who knows stone and copper. */
  const knowing = (s: GameState) => {
    cleared(s);
    s.player.stock.upgrades = {};
    s.player.quests.counts = { stone: 1, bar: 1 };
    s.home.helpers = [newHelper('fern')];
    s.home.pieces.push({ id: 'bed', owner: 1, ...snap('thing', -3, -3, 0) });
  };

  it('go on with the next thing when there is plenty, and say so when all is full', () => {
    const { home, game, give, run, count } = start(knowing);
    const { stock } = game.player;
    const helper = home.helpers[0]!;
    const idle = count('helperIdle');
    give({ wood: 15 });
    run(5);
    expect(helper.activity).toEqual({ what: 'gather', duty: 'wood' });
    run(140);
    expect([stock.count('wood'), stock.count('stone') > 0]).toEqual([16, true]);
    // Nobody showed them iron yet.
    expect(helper.whyNot('iron')).toBe('locked');
    give({ stone: 16, ore: 16 });
    run(60);
    expect(helper.activity).toEqual({ what: 'idle', why: 'full' });
    expect(idle).toMatchObject([{ why: 'full' }]);
    // The player uses some, and they start again.
    stock.use('stone', 5);
    run(5);
    expect(helper.activity).toEqual({ what: 'gather', duty: 'stone' });
  });

  it('do first what the player wants first, at once', () => {
    const { home, game, run } = start(knowing);
    const helper = home.helpers[0]!;
    run(6);
    expect(helper.activity).toEqual({ what: 'gather', duty: 'wood' });
    helper.putFirst('iron');
    expect(helper.duties[0]).toBe('wood');
    helper.putFirst('ore');
    run(1);
    expect(helper.activity).toEqual({ what: 'gather', duty: 'ore' });
    run(200);
    expect(game.player.stock.count('ore')).toBeGreaterThan(0);
    expect(game.save().home.helpers[0]!.duties).toEqual(['ore', 'wood', 'stone', 'tin', 'iron']);
  });

  it('go down their list while the game is closed', () => {
    const { game } = start(knowing);
    game.away(1e6);
    expect(game.player.stock.chest).toEqual({ wood: 16, stone: 16, ore: 16 });
    expect(game.home.helpers[0]!.activity).toEqual({ what: 'idle', why: 'full' });
  });
});

type PlacedAt = [x: number, z: number, turn: number];

describe('quests', () => {
  it('pay when they are done, also when another one is pinned', () => {
    const { home, game, give, run, count } = start((s) => {
      withTools(s);
      s.player.quests = upTo('meet');
      s.player.stock.hasChest = true;
      s.home.pieces = [
        { id: 'furnace', ...snap('thing', 1, 1, 0), furnace: { queue: [], left: 0, out: [] } },
      ];
    });
    const done = count('questDone');
    give({ ore: 15, wood: 5 });
    home.hero.place({ x: 1, z: 2.5 });
    run(0.5);
    for (let i = 0; i < 5; i++) home.works.add('ore');
    run(5 * SMELT.ore.time + 1);
    expect(done).toMatchObject([{ pinned: false, quest: { id: 'smelt' } }]);
    expect(game.player.stock.gems).toBe(3);
    expect(game.player.quests.pinned).toBe('meet');
    expect(game.player.quests.isOpen('forge')).toBe(true);
    game.player.pin('forge');
    expect(home.guide.wantedPiece()).toBe('anvil');
  });

  it('suggest a house first, or what is missing when the player builds by hand', () => {
    const walls: PlacedAt[] = [
      [1, 0, 0],
      [3, 0, 0],
      [4, 1, 1],
      [4, 3, 1],
      [0, 1, 1],
      [0, 3, 1],
      [1, 4, 0],
    ];
    const wanted = (built: PlacedAt[]) =>
      start((s) => {
        withTools(s);
        s.player.quests = upTo('room');
        s.home.pieces = built.map(([x, z, turn]) => ({ id: 'wall', ...snap('edge', x, z, turn) }));
      }).home.guide.wantedPiece();
    expect(wanted([])).toBe('house');
    expect(wanted(walls.slice(0, 1))).toBe('wall');
    expect(wanted(walls)).toBe('door');
  });
});

describe('energy', () => {
  const HOUSED = (left: number, more: [PieceId, number, number][] = []) => {
    return (s: GameState) => {
      withTools(s);
      s.player.energy.left = left;
      s.player.stock.hasChest = true;
      s.player.quests = upTo('sleep');
      const pieces: [PieceId, number, number, number][] = [...house, ['bed', -3, -3, 0]];
      s.home.pieces = [...pieces, ...more.map(([id, x, z]) => [id, x, z, 0] as const)].map(
        ([id, x, z, turn]) => ({ id, owner: 0, ...snap(PIECES[id].kind, x, z, turn) }),
      );
    };
  };

  it('is used up by playing at home, and not in a menu or while building', () => {
    const { game, home, run } = start();
    const { energy } = game.player;
    run(10);
    expect(energy.left).toBeCloseTo(dayWith(0, 0) - 10, 0);
    home.sheetOpen = true;
    run(10);
    home.sheetOpen = false;
    home.openBuilder();
    run(10);
    expect(energy.left).toBeCloseTo(dayWith(0, 0) - 10, 0);
  });

  it('comes back in the own bed, and the morning brings something to the river', () => {
    const { game, home, run, count } = start(HOUSED(20, [['table', -1, -3]]));
    const { energy, quests } = game.player;
    const morning = count('morning');
    expect(energy.pace).toBeLessThan(1);
    expect(quests.pinned).toBe('sleep');
    home.hero.place({ x: -2, z: -1.4 });
    run(0.1);
    expect(home.offer).toMatchObject({ id: 'sleep' });
    home.accept();
    run(3);
    expect(home.offer).toBeNull();
    expect(home.hero.lift).toBeGreaterThan(0);
    run(6);
    // The table gives one level of comfort.
    expect(energy.left).toBeGreaterThan(dayWith(1, 1) - 5);
    expect(energy.left).toBeLessThanOrEqual(dayWith(1, 1));
    expect(energy.pace).toBe(1);
    expect(home.hero.lift).toBe(0);
    expect(morning).toMatchObject([{ day: 2, comfort: 1, washedUp: 3 }]);
    const lying = home.loose.map((l) => l.what);
    expect(lying).toContain('wood');
    expect(lying).toContain('ore');
    expect(lying).not.toContain('iron');
    expect(home.loose.every((l) => HOME_RIVER.deep.every((d) => distance(d, l) > d.r))).toBe(true);
    run(4);
    expect(quests.pinned).toBe('smelt');
  });

  it('lasts longer with other furniture in the own house, and not with more of the same', () => {
    const { game, home, run, count } = start((s) => {
      HOUSED(200)(s);
      s.player.stock.chest = { wood: 20, stone: 5, bar: 1 };
    });
    const { energy } = game.player;
    const changes = count('comfortChanged');
    const before = energy.left;
    const add = (id: PieceId, x: number, z: number) => {
      expect(home.night.comfortAt(id, { x, z })).not.toBe('double');
      expect(home.build(id, snap('thing', x, z, 0))).toBe(true);
      run(0.1);
    };
    add('banner', -1, -3);
    expect([home.night.comfort, energy.left > before + 35]).toEqual([2, true]);
    expect(home.night.comfortAt('banner', { x: -1, z: -1 })).toBe('double');
    expect(home.night.comfortAt('table', { x: 8, z: 8 })).toBe('outside');
    // Taking it away and putting it back is not another reward.
    const banner = home.pieces.list.find((p) => p.id === 'banner')!;
    home.takePiece(banner);
    expect(home.night.comfort).toBe(0);
    const { left } = energy;
    add('banner', -1, -3);
    expect(energy.left).toBeLessThanOrEqual(left);
    expect(changes.map((c) => c.up)).toEqual([true, false, true]);
  });

  it('comes back for a quarter by the fire, twice a day', () => {
    const { game, home, run } = start((s) => {
      s.player.energy.left = 50;
      s.player.quests.counts.bed = 1;
    });
    const { energy } = game.player;
    home.hero.place({ x: CAMP.x + 1.8, z: CAMP.z });
    run(0.1);
    expect(home.offer).toMatchObject({ id: 'rest', label: 'Short rest (2 left)' });
    home.accept();
    run(6);
    expect(energy.untilTired).toBeGreaterThan(energy.restGives - 2);
    expect(energy.untilTired).toBeLessThanOrEqual(energy.restGives);
    expect(energy.nights).toBe(0);
    expect(home.offer).toMatchObject({ label: 'Short rest (1 left)' });
    home.accept();
    run(6);
    expect(energy.restsLeft).toBe(0);
    expect(home.offer).toBeNull();
  });

  it('allows no sleep before half of the time is used, and says how long that takes', () => {
    const { game, home, run } = start((s) => {
      HOUSED(dayWith(0, 9))(s);
      s.player.energy.nights = 9;
      s.player.quests.done.push('sleep');
    });
    home.hero.place({ x: -2, z: -1.4 });
    run(0.1);
    expect(home.offer).toMatchObject({ id: 'sleep', label: 'Sleep in 1:30', ready: false });
    game.player.energy.left = 149;
    run(0.1);
    expect(home.offer).toMatchObject({ id: 'sleep', label: 'Sleep', ready: true });
  });

  it('lets helpers work on while the player is worn out, and sends them to bed together', () => {
    const { game, home, run } = start((s) => {
      HOUSED(30)(s);
      s.home.helpers = [newHelper('fern')];
      s.home.pieces.push({ id: 'chest', ...snap('thing', 1, 3, 0) });
      for (const [id, x, z, turn] of house)
        s.home.pieces.push({ id, owner: 0, ...snap(PIECES[id].kind, x + 6, z, turn) });
      s.home.pieces.push({ id: 'bed', owner: 1, ...snap('thing', 3, -3, 0) });
    });
    const helper = home.helpers[0]!;
    run(60);
    expect(game.player.energy.left).toBe(0);
    expect(helper.asleep).toBe(false);
    const { wood } = helper.ready;
    run(10);
    expect(helper.ready.wood).not.toBe(wood);

    home.hero.place({ x: -2, z: -1.4 });
    run(0.1);
    home.accept();
    run(5);
    expect(helper.asleep).toBe(true);
    expect(distance(helper.body.position, helper.bed)).toBeLessThan(0.6);
    run(4);
    expect(helper.asleep).toBe(false);
    run(20);
    expect(distance(helper.body.position, helper.bed)).toBeGreaterThan(1.5);
  });
});

describe('stations', () => {
  it('feeds the furnace, finishes with gems, and forges', () => {
    const { home, game, give, run } = start((s) => {
      withTools(s);
      Object.assign(s.player.stock, { hasChest: true, gems: 40 });
      s.home.pieces = [
        { id: 'furnace', ...snap('thing', 1, 1, 0), furnace: { queue: [], left: 0, out: [] } },
        { id: 'anvil', ...snap('thing', -3, 1, 0) },
      ];
    });
    give({ ore: 15, wood: 5 });
    home.hero.place({ x: 1, z: 2.5 });
    run(3);
    // Nothing goes in by itself.
    expect(game.player.stock.count('ore')).toBe(15);
    for (let i = 0; i < 5; i++) home.works.add('ore');
    expect(home.works.rushPrice).toBe(10);
    home.works.rush();
    expect(game.player.stock.count('bar')).toBe(5);
    expect(game.player.stock.gems).toBe(30);

    home.hero.place({ x: -3, z: 2.6 });
    run(0.5);
    expect(home.offer?.id).toBe('forge');
    expect(home.smithy.forge('plate4')).toBe(false);
    expect(home.smithy.forge('pick2')).toBe(true);
    run(5);
    expect(game.player.gear.pick).toBe(2);
    expect(home.smithy.nextFor('pick')?.id).toBe('pick3');
  });

  it('open a menu for whoever stands still, and walking on closes it', () => {
    const { home, run } = start((s) => {
      withTools(s);
      s.player.stock.hasChest = true;
      s.home.pieces = [
        { id: 'furnace', ...snap('thing', 1, 1, 0), furnace: { queue: [], left: 0, out: [] } },
        { id: 'chest', ...snap('thing', -3, 1, 0) },
      ];
    });
    home.hero.place({ x: 1, z: 2.5 });
    run(0.5);
    expect(home.menu).toMatchObject({ id: 'furnace', piece: { id: 'furnace' } });
    // Walking past does not open one, however slow.
    home.input.heading = Math.PI / 2;
    home.input.amount = 0.3;
    run(0.1);
    expect(home.menu).toBeNull();
    home.input.amount = 0;
    run(0.2);
    expect(home.menu).toMatchObject({ id: 'furnace' });
    // Put away it stays away, also after a few steps, until the hero has left or the player wants it back.
    const step = () => {
      home.input.amount = 0.1;
      run(0.05);
      home.input.amount = 0;
      run(0.3);
    };
    expect(home.closeMenu()).toBe(true);
    expect(home.closeMenu()).toBe(false);
    run(1);
    step();
    expect(home.menu).toBeNull();
    expect(home.shutMenu).toMatchObject({ id: 'furnace' });
    home.reopenMenu();
    expect([home.menu?.id, home.shutMenu]).toEqual(['furnace', null]);
    home.closeMenu();
    home.hero.place({ x: 1, z: 8 });
    step();
    expect(home.shutMenu).toBeNull();
    home.hero.place({ x: 1, z: 2.5 });
    step();
    expect(home.menu).toMatchObject({ id: 'furnace' });
    home.hero.place({ x: -3, z: 2.6 });
    home.input.amount = 0.1;
    run(0.05);
    home.input.amount = 0;
    run(0.2);
    expect(home.menu).toMatchObject({ id: 'chest' });
    // Looking costs no time of the day.
    const { left } = home.player.energy;
    run(5);
    expect(home.player.energy.left).toBe(left);
  });

  it('repairs the gate from the stock, and the gate leads to the Wildlands and back', () => {
    const { home, game, give, run, count } = start((s) => {
      withTools(s);
      s.player.quests = upTo('gate');
      s.player.stock.hasChest = true;
      s.home.helpers = [newHelper('fern')];
    });
    const entered = count('gateEntered');
    give({ wood: 6, stone: 4 });
    home.hero.place({ x: GATE.x - 2, z: GATE.z + 2 });
    run(6);
    expect(home.gate.open).toBe(false);
    run(BUILD_TIMES[0]!);
    expect(home.gate.open).toBe(true);
    expect(home.offer?.id).toBe('enter');
    home.accept();
    expect(entered).toHaveLength(1);
    game.startTrip();
    const trip = game.trip!;
    trip.hero.place({ x: 0, z: 0 });
    run(2.5);
    expect(trip.result).toMatchObject({ safe: true, waves: 0 });
    game.endTrip();
    expect(distance(home.hero.position, GATE)).toBeLessThan(4);
  });
});

describe('saving', () => {
  it('brings back the same game', () => {
    const { game, home, run, walkTo, give } = start((s) => {
      withTools(s);
      s.player.stock.hasChest = true;
      s.player.stock.upgrades = { wood: 1 };
    });
    give({ wood: 40, stone: 10, ore: 4 });
    for (const [id, x, z, turn] of [...house, ['bed', -3, -3, 0] as const, ['furnace', 1, 1, 0] as const])
      expect(home.build(id, snap(PIECES[id].kind, x, z, turn)), `${id} at ${x},${z}`).toBe(true);
    walkTo({ x: 3, z: 3 });
    run(20);
    const saved = JSON.parse(JSON.stringify({ settings: settings(), ...game.save() })) as unknown;
    const { player, home: homeState } = parseSave(saved);
    const again = new Game({ player, home: homeState }, new Rng(9));
    expect(again.save()).toEqual(game.save());
    expect(again.home.pieces.rooms).toHaveLength(1);
  });
});
const settings = () => defaultSave().settings;
