import { describe, expect, it } from 'vitest';
import {
  BOATS,
  DOCK_COST,
  ISLE_IDS,
  isleInfo,
  ISLET_IDS,
  isletInfo,
  QUEST_IDS,
  SEA_LEVEL,
  WORLD,
  type BoatId,
  type IsleId,
  type IsletId,
} from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance, headingTo, type Vec2 } from '../math';
import { Rng } from '../rng';
import { findPath } from '../rules/path';
import { levelOf } from '../rules/skills';
import type { Coast } from './coast';
import { HOME_ISLAND, ISLE_LANDS, OLD_HOMESTEAD, OLD_ISLES, START } from './island';
import { isleLayout, regionAt } from './layout';
import { letGo, pilot, stopBoat } from './testPilot';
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
  mooringOf,
  onDock,
  outerAt,
} from './sea';
import { wearing } from '../rules/items';

const DT = 1 / 60;
const MOORING = mooringOf('raft');
function start(change: (state: GameState) => void = () => undefined) {
  const state = newGame();
  Object.assign(state.player.items.worn, wearing({ axe: 2, pick: 2 }).worn);
  state.player.quests.done = QUEST_IDS.filter(
    (id) => !['dock', 'sail', 'islets', 'seafish', 'sailboat', 'isles'].includes(id),
  );
  state.player.quests.pinned = 'dock';
  Object.assign(state.player.stock, { hasChest: true, upgrades: { wood: 2 } });
  Object.assign(state.player.items.worn, wearing({ rod: 1 }).worn);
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
      const heading = headingTo(home.hero.position, to);
      if (home.boat.aboard) pilot(home, heading);
      else Object.assign(home.input, { heading, amount: 1 });
      game.step(DT);
    }
    stopBoat(home);
    expect(t).toBeLessThan(most);
  };
  const goAboard = () => {
    home.hero.place(JETTY);
    run(0.1);
    accept('board');
    run(1);
    expect(home.boat.aboard).toBe(true);
  };
  return { game, home, player: game.player, events, run, accept, steer, goAboard };
}
const withRaft = (state: GameState) => {
  state.home.dock = {};
  state.player.quests.done.push('dock');
  state.player.quests.pinned = 'sail';
  state.home.boat = { id: 'raft', ...MOORING, level: 0, damaged: false };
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
    steer(middle('copper'), () => home.boat.landing !== null && !home.boat.landing.atDock);
    accept('land');
    run(2.4);
    expect(home.boat.aboard).toBe(false);
    expect(isletAt(home.hero.position)).toBe('copper');
    expect(player.quests.isDone('sail')).toBe(true);
    expect(home.plants.outer.copper.known).toBe(true);

    const beach = { ...home.hero.position };
    const rocks = home.plants.list.filter((p) => p.type === 'rock').filter((p) => p.outer === 'copper');
    const rock = rocks.find(({ whole }) => whole > 1)!;
    home.hero.place({ x: rock.x + 1.9, z: rock.z });
    home.input.amount = 0.1;
    run(DT);
    home.input.amount = 0;
    run(12);
    expect(rock.loads).toBeLessThan(rock.whole);
    expect(player.stock.count('ore') + player.stock.count('stone')).toBeGreaterThan(0);

    // Rocks can be in the way from here.
    home.hero.place(beach);
    steer(home.boat.body.position, () => home.offer?.id === 'board', 20);
    accept('board');
    run(1);
    steer(MOORING, () => home.boat.landing?.atDock === true);
    accept('land');
    run(1);
    expect(isOnDock(home.hero.position)).toBe(true);
    expect(home.boat.body.position).toEqual({ x: MOORING.x, z: MOORING.z });
  });

  it('never runs onto land or through the dock, and stays near the coast', () => {
    const { home, events, goAboard, run } = start(withRaft);
    let warnings = 0;
    events.on('seaTooWide', () => (warnings += 1));
    goAboard();
    const rng = new Rng(5);
    for (let i = 0; i < 50; i++) {
      const heading = i < 26 ? -0.1 : rng.range(-3, 3);
      run(2, () => {
        pilot(home, heading);
        if (!home.boat.aboard) return;
        const { x, z } = home.boat.body.position;
        expect(inlandAt(x, z)).toBeLessThan(-1.8);
        expect(inlandAt(x, z)).toBeGreaterThan(-54);
      });
      if (!home.boat.aboard) {
        letGo(home);
        run(0.5);
        home.accept();
        run(0.8);
      }
    }
    expect(warnings).toBeGreaterThan(0);
  });

  it('goes on at sea when the game is opened again', () => {
    const { game, home, run, steer, goAboard } = start(withRaft);
    goAboard();
    steer(middle('copper'), () => distance(home.boat.body.position, MOORING) > 20);
    run(3);
    const { x, z } = home.boat.body.position;
    const again = start((s) => void Object.assign(s, structuredClone(game.save())));
    again.home.play();
    expect(again.home.boat).toMatchObject({ id: 'raft', aboard: true });
    expect(distance(again.home.hero.position, { x, z })).toBeLessThan(0.1);
    again.steer(MOORING, () => again.home.boat.landing?.atDock === true);
    again.accept('land');
    again.run(1);
    expect(isOnDock(again.home.hero.position)).toBe(true);
  });

  it('comes back to the dock when the player calls it', () => {
    const { home, run, accept } = start((s) => {
      withRaft(s);
      s.home.boat = {
        id: 'raft',
        x: MOORING.x - 30,
        z: MOORING.z + 25,
        heading: 0,
        level: 0,
        damaged: false,
      };
      s.home.outer = {};
    });
    expect(home.boat.atDock).toBe(false);
    home.hero.place(JETTY);
    run(0.1);
    accept('fetch');
    expect(home.boat.atDock).toBe(true);
  });
});

describe('the sailboat', () => {
  const withSailboat = (state: GameState) => {
    withRaft(state);
    state.home.boat = { id: 'sailboat', ...mooringOf('sailboat'), level: 0, damaged: false };
  };
  const fire = (id: IsleId): Vec2 => ({ x: isleInfo(id).fire[0], z: isleInfo(id).fire[1] });

  it('is built at the dock, and takes the place of the raft', () => {
    const { home, player, events, run, accept } = start((s) => {
      withRaft(s);
      s.player.quests.done.push('sail');
      s.player.quests.counts.iron = 1;
      s.player.stock.chest = { ...BOATS.sailboat.cost };
    });
    const built: BoatId[] = [];
    events.on('boatBuilt', ({ boat }) => built.push(boat));
    home.hero.place(onDock(DOCK.length - 1));
    run(0.1);
    accept('boat');
    expect(built).toEqual(['sailboat']);
    expect(home.boat.id).toBe('sailboat');
    expect(home.boat.next).toBe('brig');
    run(3);
    expect(player.quests.isDone('sailboat')).toBe(true);
  });

  it.each(ISLE_IDS)('crosses the open sea to %s, where the player can walk and build', (id) => {
    const { game, home, run, accept, steer, goAboard } = start(withSailboat);
    goAboard();
    // Straight to Frostfell the home island is in the way.
    if (id === 'frost') {
      steer({ x: -80, z: 110 }, () => home.hero.position.z > 70);
      steer({ x: -240, z: -60 }, () => home.hero.position.x < -215);
    }
    steer(fire(id), () => home.boat.landing !== null && outerAt(home.boat.landing.at) === id, 200);
    accept('land');
    run(1);
    expect(outerAt(home.hero.position)).toBe(id);
    expect(home.plants.outer[id].known).toBe(true);
    expect(regionAt(home.hero.position.x, home.hero.position.z)).toBe(id);
    expect(findPath(home.ground, home.hero.position, home.freeSpot(fire(id)), 200_000)).not.toBeNull();
    // Anywhere that is open will do, so look around the fire.
    const spots = Array.from({ length: 60 }, (_, i) => ({
      key: 'x',
      x: fire(id).x + Math.sin(i) * (4 + i / 4),
      z: fire(id).z + Math.cos(i) * (4 + i / 4),
      turn: 0 as const,
    }));
    expect(spots.some((spot) => home.problemWith('floor', spot) === '')).toBe(true);

    const again = start((s) => void Object.assign(s, structuredClone(game.save())));
    again.home.play();
    expect(outerAt(again.home.hero.position)).toBe(id);
  });

  it('is the only way there: the raft turns back long before', () => {
    for (const id of ISLE_IDS) {
      const [x, z] = isleInfo(id).at;
      const others = [HOME_ISLAND, ...Object.values(ISLET_LANDS)];
      const { left, right, top, bottom } = ISLE_LANDS[id].box;
      let gap = Infinity;
      for (let a = left; a <= right; a += 4)
        for (let b = top; b <= bottom; b += 4)
          if (ISLE_LANDS[id].inland(a, b) > 0)
            gap = Math.min(gap, ...others.map((land) => -land.inland(a, b)));
      expect(gap, `${id} at ${x}, ${z}`).toBeGreaterThan(BOATS.raft.reach * 2);
    }
  });

  it('turns around at the edge of the map', () => {
    const { home, events, run } = start((s) => {
      withSailboat(s);
      s.home.boat = { id: 'sailboat', x: WORLD.x + 32, z: 0, heading: 0, level: 0, damaged: false };
      s.home.hero = { x: WORLD.x + 32, z: 0, aboard: true };
    });
    home.play();
    let warned = false;
    events.on('seaTooWide', ({ boat }) => (warned ||= boat === 'sailboat'));
    run(30, () => pilot(home, -Math.PI / 2));
    expect(warned).toBe(true);
    expect(home.hero.position.x).toBeGreaterThan(WORLD.x + 10);
  });
});

describe('the far islands', () => {
  it('are, like home, about eight times as large as at first', () => {
    const area = (land: Coast) => {
      const { left, right, top, bottom } = land.box;
      let n = 0;
      for (let x = left; x < right; x += 6)
        for (let z = top; z < bottom; z += 6) if (land.atMost(x, z) > 0 && land.inland(x, z) > 0) n += 1;
      return n;
    };
    const pairs = [
      [HOME_ISLAND, OLD_HOMESTEAD],
      ...ISLE_IDS.map((id) => [ISLE_LANDS[id], OLD_ISLES[id]] as const),
    ] as const;
    for (const [now, before] of pairs) {
      const times = area(now) / area(before);
      expect(times).toBeGreaterThan(7.3);
      expect(times).toBeLessThan(8.7);
    }
  });
  it.each(ISLE_IDS)('%s has trees and rocks of its own, on dry land', (id) => {
    const { trees, rocks } = isleLayout(id);
    expect(isleLayout(id).trees).toEqual(trees);
    expect(trees.length).toBeGreaterThan(80);
    expect(rocks.filter((rock) => rock.kind !== 'stone').length).toBeGreaterThan(8);
    for (const { x, z } of [...trees, ...rocks]) expect(ISLE_LANDS[id].inland(x, z)).toBeGreaterThan(2);
  });
});

describe('fishing at sea', () => {
  const master = (s: GameState) => {
    withRaft(s);
    while (levelOf(s.player.xp.fishing).level < SEA_LEVEL) s.player.xp.fishing += 40;
  };
  it('needs a skilled fisher, and goes on until the player sails away', () => {
    const beginner = start(withRaft);
    beginner.goAboard();
    beginner.steer(middle('copper'), () => distance(beginner.home.boat.body.position, MOORING) > 12);
    beginner.run(3);
    expect(beginner.home.offer).toMatchObject({ id: 'cast', ready: false });

    const { home, player, run, accept, steer, goAboard } = start(master);
    goAboard();
    steer(middle('copper'), () => distance(home.boat.body.position, MOORING) > 12);
    run(3);
    accept('cast');
    // To the side of the camera, where no hull hides the float.
    const { float } = home.fishing;
    expect(float.x + float.z).toBeGreaterThan(home.hero.position.x + home.hero.position.z + 1);
    run(60, () => (home.fishing.perfect || home.offer?.id === 'cast') && home.accept());
    expect(player.stock.count('fish')).toBeGreaterThanOrEqual(3);
    expect(player.quests.isDone('seafish')).toBe(true);
    run(5, () => home.offer?.id === 'cast' && home.accept());
    expect(home.fishing.phase).not.toBeNull();
    steer(middle('copper'), () => home.boat.speed > 1.5);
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
    const rocksOn = (id: IsletId) => home.plants.list.filter((p) => p.outer === id && p.type === 'rock');
    const [first, ...others] = rocksOn('iron');
    for (const rock of others) home.plants.remove(rock);
    expect(home.highTide()).toEqual([]);
    home.plants.remove(first!);
    const saved = game.save();
    expect(home.highTide()).toEqual(['iron']);
    expect(rocksOn('iron')).toHaveLength(others.length + 1);

    const again = start((s) => Object.assign(s, saved));
    expect(again.home.plants.list.some((p) => p.outer === 'iron' && p.type === 'rock')).toBe(false);
    expect(again.home.highTide()).toEqual(['iron']);
  });

  it('are no place to build', () => {
    const { home } = start(withRaft);
    expect(home.problemWith('floor', { key: 'x', ...middle('pine'), turn: 0 })).toContain(
      'Build on larger land',
    );
  });

  it('are paid for with goods that fit in the first storage', () => {
    expect(Math.max(...Object.values(BOATS.raft.cost))).toBeLessThanOrEqual(20);
    expect(Object.keys(DOCK_COST)).toHaveLength(3);
  });
});
