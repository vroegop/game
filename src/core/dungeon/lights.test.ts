import { describe, expect, it } from 'vitest';
import { HALLS, LIGHT } from '../data';
import { Emitter } from '../events';
import type { GameEvents } from '../gameEvents';
import { distance, headingTo, type Vec2 } from '../math';
import { Rng } from '../rng';
import { Game, newGame, type GameState } from '../game';
import type { Captain } from './captain';
import { Foe } from './foe';
import { middleOf, SIDES, standsOn } from './plan';

const DT = 1 / 60;
const PUZZLES = ['glade', 'thicket', 'hollow'] as const;

function roots(seed = 1, change?: (s: GameState) => void) {
  const state = newGame();
  change?.(state);
  const events = new Emitter<GameEvents>();
  const seen: string[] = [];
  for (const name of ['puzzleSolved', 'puzzleHint', 'budOpened', 'foeDazzled'] as const)
    events.on(name, () => void seen.push(name));
  const game = new Game(state, new Rng(seed), events);
  game.home.playing = true;
  game.startTrip('roots');
  const trip = game.trip!;
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += DT) {
      trip.safe = 9;
      game.step(DT);
    }
  };
  const enter = (to: number) => {
    const { side, in: door, from } = trip.plan.passages.find((one) => one.to === to)!;
    trip.done.add(from);
    const { x, z } = SIDES[side];
    trip.hero.place({ x: door.x + x * 2.8, z: door.z + z * 2.8 }, Math.atan2(x, z));
    game.step(DT);
    expect(trip.room).toBe(to);
  };
  const walk = (to: Vec2, seconds: number) => {
    Object.assign(trip.input, { amount: 1, heading: headingTo(trip.hero.position, to) });
    run(seconds);
    trip.input.amount = 0;
  };
  /** Does what comes next, for as long as it takes. */
  const solve = (room: number) => {
    for (let t = 0; t < 60 && !seen.includes('puzzleSolved'); t += DT) {
      const { position } = trip.hero;
      const bloom = trip.lights.next(room, position)?.bloom;
      if (!bloom) break;
      const to = trip.lights.towards(room, position, bloom);
      Object.assign(trip.input, { amount: 1, heading: headingTo(position, to) });
      game.step(DT);
    }
    trip.input.amount = 0;
  };
  const room = (theme: string) => trip.plan.rooms.findIndex((one) => one.theme === theme);
  return { game, trip, run, enter, walk, solve, room, seen };
}

describe('lights', () => {
  it.each(PUZZLES)('of the %s open its door, on every visit', (theme) => {
    for (const seed of [1, 2, 3, 4]) {
      const { trip, enter, solve, room, seen } = roots(seed);
      const n = room(theme);
      enter(n);
      const way = trip.plan.passages.findIndex(({ from, isCracked }) => from === n && !isCracked);
      expect(trip.isOpen(way)).toBe(false);
      expect(trip.puzzling).toBe(true);
      solve(n);
      expect(seen).toEqual(['puzzleSolved']);
      expect(trip.isOpen(way)).toBe(true);
      expect(trip.puzzling).toBe(false);
    }
  });
  it.each(PUZZLES)('of the %s never leave anybody stuck, whatever was carried where', (theme) => {
    const { trip, room } = roots();
    const n = room(theme);
    const { lights, plan } = trip;
    const start = middleOf(plan.rooms[n]!);
    const flowers = lights.of(n);
    const initial = flowers.map(({ lit }) => (lit ? '1' : '0')).join('');
    const near = { ...start, z: plan.passages.find(({ to }) => to === n)!.in.z - 2 };
    const seen = new Set<string>();
    const queue = [{ at: near, carries: false, lit: initial }];
    for (const { at, carries, lit } of queue) {
      const part = lights.partAt(n, at);
      const name = `${part} ${carries} ${lit}`;
      if (seen.has(name)) continue;
      seen.add(name);
      expect(lights.next(n, at, null, { part, carries, lit })).not.toBeNull();
      const parts = lights.reach(n, part, lit);
      for (const flower of flowers) {
        const has = lit[flower.n] === '1';
        if (has === carries || !parts.has(lights.partAt(n, flower))) continue;
        const after = [...lit].map((one, i) => (i === flower.n ? (has ? '0' : '1') : one)).join('');
        queue.push({ at: flower, carries: has, lit: after });
      }
    }
    expect(seen.size).toBeGreaterThan(2);
  });
  it('need more than one step where that is the puzzle', () => {
    const { trip, room, enter } = roots();
    for (const [theme, carried] of [
      ['glade', 1],
      ['thicket', 3],
      ['hollow', 2],
    ] as const) {
      const n = room(theme);
      enter(n);
      const { lights } = trip;
      let state = { at: { ...trip.hero.position }, carries: false };
      let steps = 0;
      const lit = lights.of(n).map((one) => (one.lit ? '1' : '0'));
      for (;;) {
        const found = lights.next(n, state.at, null, {
          part: lights.partAt(n, state.at),
          carries: state.carries,
          lit: lit.join(''),
        })!;
        if (!found.bloom) break;
        lit[found.bloom.n] = state.carries ? '1' : '0';
        state = { at: found.bloom, carries: !state.carries };
        steps++;
      }
      expect(steps).toBe(carried * 2);
    }
  });
  it('go back to their flower when somebody walks out with them', () => {
    const { trip, enter, run, room, game } = roots();
    const n = room('glade');
    enter(n);
    const [light] = trip.lights.of(n);
    trip.hero.place({ x: light!.x, z: light!.z + 1 }, 0);
    game.step(DT);
    expect([trip.lights.carries, light!.lit]).toEqual([true, false]);
    trip.hero.place(middleOf(trip.plan.rooms[0]!), 0);
    run(0.1);
    expect([trip.lights.carries, light!.lit]).toEqual([false, true]);
  });
  it('open the hidden room, which a walk along the thorns does not', () => {
    const { trip, enter, room, game } = roots(3);
    const n = room('thicket');
    enter(n);
    const way = trip.plan.passages.findIndex(({ litBy }) => litBy !== undefined);
    const { litBy } = trip.plan.passages[way]!;
    expect(trip.isOpen(way)).toBe(false);
    const flower = trip.lights.of(n)[litBy!]!;
    trip.lights.carries = true;
    trip.hero.place({ x: flower.x, z: flower.z + 1 }, 0);
    game.step(DT);
    expect(trip.isOpen(way)).toBe(true);
  });
  it('are shown by Rattle one after the other when nobody finds it', () => {
    const { trip, enter, run, solve, room, seen } = roots();
    const n = room('thicket');
    enter(n);
    run(36);
    expect(seen).toEqual(['puzzleHint']);
    const first = trip.hint!.to;
    expect(trip.guide.hidden).toBe(false);
    solve(n);
    expect(trip.hint).toBeNull();
    expect(distance(first, trip.lights.of(n)[0]!)).toBeLessThan(0.1);
    run(0.1);
    expect(trip.guide.hidden).toBe(true);
  });
  it('let who won before walk through at once', () => {
    const { trip, room } = roots(1, (s) => (s.player.hunts.won = { roots: 1 }));
    for (const theme of PUZZLES) {
      const n = room(theme);
      const way = trip.plan.passages.findIndex(({ from, isCracked }) => from === n && !isCracked);
      expect(trip.isOpen(way)).toBe(true);
      const { in: from } = trip.plan.passages.find(({ to }) => to === n)!;
      const to = trip.plan.passages[way]!.out;
      const at = { x: from.x, z: from.z - HALLS.begins };
      const parts = trip.lights.reach(n, trip.lights.partAt(n, at), trip.lights.now(n, at).lit);
      expect(parts.has(trip.lights.partAt(n, { x: to.x, z: to.z + 1 }))).toBe(true);
    }
  });
});

describe('buds', () => {
  it('blind skeletons, go out, and open again later', () => {
    const { trip, enter, run, room, seen } = roots();
    const n = room('grove');
    enter(n);
    // The door lies beside one of them.
    for (const one of trip.lights.of(n)) Object.assign(one, { lit: false, left: 0 });
    seen.length = 0;
    trip.foes.length = 0;
    (trip as unknown as { queue: unknown[] }).queue.length = 0;
    const [bud] = trip.lights.of(n);
    const foe = new Foe({
      kind: 'minion',
      gem: false,
      at: { x: bud!.x, z: bud!.z - 3 },
      size: 1,
      speed: 0,
      health: 99,
    });
    foe.ready = true;
    trip.foes.push(foe);
    trip.hero.place({ x: bud!.x, z: bud!.z + 1 }, Math.PI);
    run(0.05);
    expect(seen).toEqual(['budOpened']);
    expect(foe.wait).toBeGreaterThan(1);
    trip.hero.place({ x: bud!.x, z: bud!.z + 9 }, 0);
    run(LIGHT.lasts);
    expect(bud!.lit).toBe(false);
  });
  it('make Skitter see nothing when it lands in their light', () => {
    const { trip, enter, run, room, seen } = roots();
    const n = room('heart');
    enter(n);
    run(3);
    const foe = trip.boss!;
    const [bud] = trip.lights.of(n);
    bud!.lit = true;
    bud!.left = 99;
    trip.hero.place({ x: bud!.x, z: bud!.z + 1.2 }, 0);
    foe.body.place({ x: bud!.x, z: bud!.z + 7 });
    for (let t = 0; t < 12 && !seen.includes('foeDazzled'); t += DT) run(DT);
    expect(seen).toContain('foeDazzled');
    expect((foe.captain as Captain).isOpen).toBe(true);
    expect(bud!.lit).toBe(false);
  });
  it('stand on ground where nobody gets caught between them and a pillar', () => {
    const { trip } = roots();
    for (const { blooms = [], fittings, ...room } of trip.plan.rooms)
      for (const at of blooms) {
        expect(standsOn([room], at, 1.5)).toBe(true);
        for (const thing of fittings)
          if (thing.r) expect(distance(at, thing)).toBeGreaterThan(thing.r + LIGHT.radius + 0.9);
      }
  });
});
