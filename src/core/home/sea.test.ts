import { describe, expect, it } from 'vitest';
import { DOCK_COST, ISLET_IDS, isletInfo, QUEST_IDS, RAFT_COST, SEA_FISHING, type IsletId } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance, headingTo, type Vec2 } from '../math';
import { Rng } from '../rng';
import { findPath } from '../rules/path';
import { levelOf } from '../rules/skills';
import { HOME_ISLAND, START } from './island';
import {
  atDockEnd,
  DOCK,
  dockHeight,
  inlandAt,
  ISLET_LANDS,
  isletAt,
  isletLayout,
  isOnDock,
  JETTY,
  MOORING,
  onDock,
} from './sea';

const DT = 1 / 60;
function start(change: (state: GameState) => void = () => undefined) {
  const state = newGame();
  Object.assign(state.player.gear, { axe: 2, pick: 2 });
  state.player.quests.done = QUEST_IDS.filter((id) => !['dock', 'sail', 'islets', 'seafish'].includes(id));
  state.player.quests.pinned = 'dock';
  Object.assign(state.player.stock, { hasChest: true, upgrades: { wood: 2 } });
  state.player.rod = true;
  change(state);
  const events = new Emitter<GameEvents>();
  const game = new Game(state, new Rng(1), events);
  const { home } = game;
  home.playing = true;
  const run = (seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds; t += DT) {
      each?.();
      game.step(DT);
    }
  };
  const accept = (id: string) => {
    expect(home.offer).toMatchObject({ id, ready: true });
    home.accept();
  };
  /** Holds the stick towards a place until something is true. */
  const steer = (to: Vec2, done: () => boolean, most = 60) => {
    let t = 0;
    for (; t < most && !done(); t += DT) {
      home.input.heading = headingTo(home.hero.position, to);
      home.input.amount = 1;
      game.step(DT);
    }
    home.input.amount = 0;
    expect(t).toBeLessThan(most);
  };
  const goAboard = () => {
    home.hero.place(JETTY);
    run(0.1);
    accept('board');
    run(1);
    expect(home.raft.aboard).toBe(true);
  };
  return { game, home, player: game.player, events, run, accept, steer, goAboard };
}
const withRaft = (state: GameState) => {
  state.home.dock = {};
  state.player.quests.done.push('dock');
  state.player.quests.pinned = 'sail';
  state.home.raft = true;
};
const middle = (id: IsletId): Vec2 => ({ x: isletInfo(id).at[0], z: isletInfo(id).at[1] });

describe('the dock', () => {
  it('starts on the beach and ends in deep water, and the player can walk there', () => {
    expect(inlandAt(DOCK.x, DOCK.z)).toBeGreaterThan(1.3);
    const end = onDock(DOCK.length);
    expect(inlandAt(end.x, end.z)).toBeLessThan(-5);
    expect(atDockEnd(onDock(DOCK.length - 0.5))).toBe(true);
    expect(inlandAt(MOORING.x, MOORING.z)).toBeLessThan(-1.9);
    expect(dockHeight(onDock(0))).toBe(0);
    expect(dockHeight(onDock(5))).toBe(DOCK.height);
    const { home } = start();
    expect(findPath(home.ground, START, home.freeSpot(DOCK), 200_000)).not.toBeNull();
  });

  it('takes its material in parts, then carries the player, and the raft is built there', () => {
    const { home, player, run, steer } = start((s) => (s.player.stock.chest = { wood: 30 }));
    home.hero.place(DOCK);
    run(6);
    expect(home.dock.left).toMatchObject({ wood: 10, stone: 20, bar: 6 });
    expect(home.dock.open).toBe(false);
    player.stock.refund({ wood: 10, stone: 20, bar: 6 });
    run(6);
    expect(home.dock.open).toBe(true);
    run(2.5);
    expect(player.quests.isDone('dock')).toBe(true);

    steer(onDock(DOCK.length + 5), () => atDockEnd(home.hero.position), 8);
    expect(home.hero.lift).toBeCloseTo(DOCK.height);
  });
});

describe('the raft', () => {
  it('takes the player to an islet to mine it, and back', () => {
    const { home, player, run, accept, steer, goAboard } = start(withRaft);
    goAboard();
    steer(middle('copper'), () => home.raft.landing !== null && !home.raft.landing.atDock);
    accept('land');
    run(2.4);
    expect(home.raft.aboard).toBe(false);
    expect(isletAt(home.hero.position)).toBe('copper');
    expect(player.quests.isDone('sail')).toBe(true);
    expect(home.plants.islets.copper.known).toBe(true);

    const rocks = () => home.plants.list.filter((p) => p.islet === 'copper' && p.type === 'rock');
    const before = rocks().length;
    const rock = rocks()[3]!;
    home.hero.place({ x: rock.x + 1.9, z: rock.z });
    home.input.amount = 0.1;
    run(DT);
    home.input.amount = 0;
    run(12);
    expect(rocks().length).toBeLessThan(before);
    expect(player.stock.count('ore') + player.stock.count('stone')).toBeGreaterThan(0);

    steer(home.raft.body.position, () => home.offer?.id === 'board', 20);
    accept('board');
    run(1);
    steer(MOORING, () => home.raft.landing?.atDock === true);
    accept('land');
    run(1);
    expect(isOnDock(home.hero.position)).toBe(true);
    expect(home.raft.body.position).toEqual({ x: MOORING.x, z: MOORING.z });
  });

  it('never runs onto land or through the dock, and stays near the coast', () => {
    const { home, events, goAboard, run } = start(withRaft);
    let warnings = 0;
    events.on('seaTooWide', () => (warnings += 1));
    goAboard();
    const rng = new Rng(5);
    for (let i = 0; i < 50; i++) {
      home.input.heading = i < 14 ? -0.1 : rng.range(-3, 3);
      home.input.amount = 1;
      run(2, () => {
        if (!home.raft.aboard) return;
        const { x, z } = home.raft.body.position;
        expect(inlandAt(x, z)).toBeLessThan(-1.8);
        expect(inlandAt(x, z)).toBeGreaterThan(-54);
      });
      if (!home.raft.aboard) {
        home.input.amount = 0;
        run(0.5);
        home.accept();
        run(0.8);
      }
    }
    expect(warnings).toBeGreaterThan(0);
  });

  it('is where the player left it, but waits at the dock when the game is opened again', () => {
    const { game, home, steer, goAboard } = start(withRaft);
    goAboard();
    steer(middle('copper'), () => distance(home.raft.body.position, MOORING) > 20);
    const again = start((s) => void Object.assign(s, structuredClone(game.save())));
    expect(again.home.raft).toMatchObject({ built: true, aboard: false });
    expect(HOME_ISLAND.inland(again.home.hero.position.x, again.home.hero.position.z)).toBeGreaterThan(0);
    again.goAboard();
  });
});

describe('fishing at sea', () => {
  const master = (s: GameState) => {
    withRaft(s);
    while (levelOf(s.player.xp.fishing).level < SEA_FISHING.level) s.player.xp.fishing += 40;
  };
  it('needs a skilled fisher, and goes on until the player sails away', () => {
    const beginner = start(withRaft);
    beginner.goAboard();
    beginner.steer(middle('copper'), () => distance(beginner.home.raft.body.position, MOORING) > 12);
    beginner.run(3);
    expect(beginner.home.offer).toMatchObject({ id: 'cast', ready: false });

    const { home, player, run, accept, steer, goAboard } = start(master);
    goAboard();
    steer(middle('copper'), () => distance(home.raft.body.position, MOORING) > 12);
    run(3);
    accept('cast');
    run(60, () => home.offer?.id === 'pull' && home.offer.ready && home.accept());
    expect(player.stock.count('fish')).toBeGreaterThanOrEqual(SEA_FISHING.catch * 3);
    expect(player.quests.isDone('seafish')).toBe(true);
    steer(middle('copper'), () => home.raft.speed > 5);
    expect(home.fishing.phase).toBeNull();
  });
  it('works from the end of the dock too', () => {
    const { home, run, accept } = start(master);
    home.hero.place(onDock(DOCK.length - 1), DOCK.heading);
    run(0.3);
    accept('cast');
    run(1);
    expect(home.fishing.phase).not.toBeNull();
  });
});

describe('islets', () => {
  it('hold what they promise, on dry land', () => {
    for (const id of ISLET_IDS)
      for (const round of [0, 1, 2]) {
        const { trees, rocks } = isletLayout(id, round);
        const { rocks: counts, trees: treeCount } = isletInfo(id);
        expect(rocks).toHaveLength(1 + Object.values(counts).reduce((a, b) => a + b, 0));
        expect(trees).toHaveLength(treeCount);
        for (const { x, z } of [...trees, ...rocks]) expect(ISLET_LANDS[id].inland(x, z)).toBeGreaterThan(3);
      }
  });

  it('get new rocks after a night, once they are empty', () => {
    const { game, home } = start(withRaft);
    const rocksOn = (id: IsletId) => home.plants.list.filter((p) => p.islet === id && p.type === 'rock');
    const [first, ...others] = rocksOn('iron');
    for (const rock of others) home.plants.remove(rock);
    expect(home.highTide()).toEqual([]);
    home.plants.remove(first!);
    const saved = game.save();
    expect(home.highTide()).toEqual(['iron']);
    expect(rocksOn('iron')).toHaveLength(others.length + 1);

    const again = start((s) => Object.assign(s, saved));
    expect(again.home.plants.list.some((p) => p.islet === 'iron' && p.type === 'rock')).toBe(false);
    expect(again.home.highTide()).toEqual(['iron']);
  });

  it('are no place to build', () => {
    const { home } = start(withRaft);
    expect(home.problemWith('floor', { key: 'x', ...middle('pine'), turn: 0 })).toContain('Build at home');
  });

  it('are paid for with goods that fit in the first storage', () => {
    expect(Math.max(...Object.values(RAFT_COST))).toBeLessThanOrEqual(20);
    expect(Object.keys(DOCK_COST)).toHaveLength(3);
  });
});
