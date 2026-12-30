import { describe, expect, it } from 'vitest';
import { BOAT_IDS, BOATS, boatInfo, boatWith, CARRY, HARBOR, isleInfo, STORM, WIND } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { angleDelta } from '../math';
import { Rng } from '../rng';
import { snap } from '../rules/grid';
import { inlandAt, JETTY, mooringOf } from './sea';

const DT = 1 / 60;

function start(change: (state: GameState) => void = () => undefined, seed = 1) {
  const state = newGame();
  state.home.dock = {};
  state.home.boat = { id: 'raft', ...mooringOf('raft'), level: 0, damaged: false };
  state.player.stock.hasChest = true;
  change(state);
  const events = new Emitter<GameEvents>();
  const game = new Game(state, new Rng(seed), events);
  const { home, player } = game;
  home.playing = true;
  const run = (seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds; t += DT) {
      each?.();
      game.step(DT);
    }
  };
  const count = <K extends keyof GameEvents>(type: K) => {
    const seen: GameEvents[K][] = [];
    events.on(type, (e) => void seen.push(e));
    return seen;
  };
  return { game, home, player, run, count };
}
/** On board, far from every coast. */
const atSea = (state: GameState) => {
  const [x, z] = [-95, 35];
  state.home.boat = { id: 'sailboat', x, z, heading: 0, level: 0, damaged: false };
  state.home.hero = { x, z, aboard: true };
};
const sailing = (seed = 1) => {
  const all = start(atSea, seed);
  all.home.play();
  return all;
};

describe('the ships', () => {
  it('are each a little better than the one before with every upgrade, and have one more upgrade', () => {
    BOAT_IDS.slice(1).forEach((id, i) => {
      const old = BOAT_IDS[i]!;
      const best = boatWith(old, BOATS[old].upgrades.length);
      const next = boatWith(id, 0);
      expect(next.speed, id).toBeGreaterThan(best.speed);
      expect(next.hold, id).toBeGreaterThan(best.hold);
      expect(next.speed / best.speed, id).toBeLessThan(1.2);
      expect(next.hold / best.hold, id).toBeLessThan(1.25);
      expect(BOATS[id].upgrades.length).toBe(BOATS[old].upgrades.length + 1);
    });
  });

  it('are upgraded at the dock, for a price', () => {
    const { home, player, count } = start();
    const { boat } = home;
    const news = count('boatUpgraded');
    expect(boat.upgrade()).toBe(false);
    Object.assign(player.stock.chest, boat.nextUpgrade!.cost);
    expect(boat.upgrade()).toBe(true);
    expect(news).toHaveLength(1);
    expect(boat.now).toEqual(boatWith('raft', 1));
    expect(player.stock.holdSize).toBe(boatWith('raft', 1).hold);
    expect(player.stock.count('bar')).toBe(0);

    Object.assign(player.stock.chest, boat.nextUpgrade!.cost);
    boat.body.position.x -= 30;
    expect(boat.upgrade()).toBe(false);
  });

  it('are bought on the dock, and keep what is on board', () => {
    const { home, player } = start((s) => {
      s.player.stock.hold = { stone: 9 };
      s.player.stock.chest = { ...BOATS.sailboat.cost };
    });
    expect(home.buildBoat()).toBe(false);
    home.hero.place(JETTY);
    expect(home.buildBoat()).toBe(true);
    expect([home.boat.id, home.boat.level, player.stock.hold.stone]).toEqual(['sailboat', 0, 9]);
  });
});

describe('the hold', () => {
  it('takes the backpack on board, and gives it back at the chest', () => {
    const { home, player, run } = start((s) => void (s.player.stock.pack = { wood: 15 }));
    home.hero.place(JETTY);
    run(0.1);
    home.boat.board();
    run(3);
    expect(player.stock).toMatchObject({ inPack: 0, inHold: 15 });
    expect(player.xp.carrying).toBe(15);
    home.boat.goAshore();
    run(1);
    expect(home.offer).toMatchObject({ id: 'unload' });
    home.accept();
    expect(player.stock.inHold).toBe(0);
    expect(player.stock.chest.wood).toBe(15);
    expect(home.offer?.id).not.toBe('unload');
  });

  it('belongs to the shore where the boat lies', () => {
    const { home, player, run } = start((s) => {
      s.player.stock.hold = { wood: 5 };
      s.player.stock.chest = { stone: 5 };
    });
    run(DT);
    expect([player.stock.count('wood'), player.stock.count('stone')]).toEqual([5, 5]);
    const [x, z] = isleInfo('golden').fire;
    home.hero.place({ x, z: z + 3 });
    run(DT);
    expect([player.stock.count('wood'), player.stock.count('stone')]).toEqual([0, 0]);
    expect(player.stock.hasChest).toBe(false);
  });

  it('is not full of things after a chest on a far island was all there was', () => {
    const [x, z] = isleInfo('golden').fire;
    const { player } = start((s) => {
      const at = snap('thing', x + 4, z + 4, 0);
      s.home.pieces = [{ id: 'chest', ...at }];
      s.player.stock.chest = { wood: 12 };
    });
    expect(player.stock.stored('wood', 'golden')).toBe(12);
    expect(player.stock.stored('wood', 'home')).toBe(0);
  });
});

describe('carrying', () => {
  it('gets stronger with every load that is put away', () => {
    const { player } = start();
    expect(player.stock.carry).toBe(CARRY.first);
    player.gain('carrying', 60);
    expect(player.stock.carry).toBeGreaterThan(CARRY.first);
  });
});

describe('storms', () => {
  it('damage a boat less often behind a better harbor, and most often away from it', () => {
    const risks = HARBOR.map((_, level) => start((s) => void (s.home.harbor = level)).home.boat.risk);
    expect(risks).toEqual([...risks].sort((a, b) => b - a));
    expect(new Set(risks).size).toBe(HARBOR.length);
    const { home } = start();
    home.boat.body.position.x -= 30;
    expect(home.boat.risk).toBe(STORM.damage);
    expect(STORM.damage).toBeGreaterThan(risks[0]!);
  });

  it('leave a slow boat that can be repaired on any shore', () => {
    const { home, player, count } = start();
    const { boat } = home;
    const mended = count('boatMended');
    const pace = boat.pace;
    for (let i = 0; i < 50 && !boat.damaged; i++) boat.weather();
    expect(boat.damaged).toBe(true);
    expect(boat.pace).toBeLessThan(pace);
    expect(boat.mend()).toBe(false);
    Object.assign(player.stock.chest, boatInfo('raft').mend);
    expect(boat.mend()).toBe(true);
    expect([boat.damaged, mended.length]).toEqual([false, 1]);
  });

  it('hit fewer boats when the harbor grows, which costs material', () => {
    const { home, player } = start();
    expect(home.harbor.upgrade()).toBe(false);
    Object.assign(player.stock.chest, HARBOR[1]!.cost);
    expect(home.harbor.upgrade()).toBe(true);
    expect(home.harbor.level).toBe(1);
    expect(home.harbor.stones.length).toBeGreaterThan(0);
    for (const { x, z } of home.harbor.stones) expect(inlandAt(x, z)).toBeLessThan(0);
  });
});

describe('the wind', () => {
  /** Top speed on a course, with the wind from there: 0 is with it, PI is straight against it. */
  const speedAt = (angle: number) => {
    const { home, run } = sailing();
    home.boat.body.heading = home.wind.heading + angle;
    run(8, () => {
      home.input.heading = home.boat.body.heading;
      home.input.amount = 1;
    });
    return home.boat.speed;
  };
  it('makes a boat faster along with it and slower against it', () => {
    const speeds = [0, 1, 2, 2.4].map(speedAt);
    expect(speeds).toEqual([...speeds].sort((a, b) => b - a));
    const { speed } = BOATS.sailboat;
    expect(speeds[0]!).toBeGreaterThan(speed * 1.1);
    expect(speeds[3]!).toBeLessThan(speed * 0.75);
  });

  it('never lets a boat sail straight into it', () => {
    const { home, run, count } = sailing();
    const told = count('windAgainst');
    const off = () => Math.abs(angleDelta(home.wind.eye, home.boat.body.heading));
    const steer = (aside: number) => () => {
      home.input.heading = home.wind.eye + aside;
      home.input.amount = 1;
    };
    run(6, steer(0));
    expect(off()).toBeGreaterThan(WIND.closest - 0.05);
    expect(told).toHaveLength(1);
    // Steering to the other side brings the boat through the wind.
    const side = angleDelta(home.wind.eye, home.boat.body.heading) > 0 ? -1 : 1;
    run(4, steer(side * 0.4));
    expect(angleDelta(home.wind.eye, home.boat.body.heading) * side).toBeGreaterThan(WIND.closest - 0.05);
  });

  it('brings a boat to speed bit by bit, sooner with the wind', () => {
    const after = (seconds: number, angle: number) => {
      const { home, run } = sailing();
      home.input.heading = home.boat.body.heading = home.wind.heading + angle;
      home.input.amount = 1;
      run(seconds);
      return home.boat.speed / (home.boat.pace * home.wind.pace(home.input.heading));
    };
    expect(after(0.5, 0)).toBeLessThan(0.5);
    expect(after(5, 0)).toBeGreaterThan(0.9);
    expect(after(1.5, 2.2)).toBeLessThan(after(1.5, 0));
  });

  it('turns every 30 seconds', () => {
    const { home, run, count } = sailing();
    const turns = count('windTurns');
    const before = home.wind.heading;
    run(29);
    expect(home.wind.heading).toBe(before);
    run(10);
    expect(turns).toHaveLength(1);
    expect(Math.abs(home.wind.heading - before)).toBeGreaterThan(WIND.turns[0] * 0.9);
  });
});

describe('the small map', () => {
  it('is there away from the coast, and not close to land', () => {
    const { home, run } = start();
    home.hero.place(JETTY);
    run(0.1);
    home.boat.board();
    run(1);
    expect(home.boat.offshore).toBe(false);
    const far = sailing();
    expect(far.home.boat.offshore).toBe(true);
  });
});
