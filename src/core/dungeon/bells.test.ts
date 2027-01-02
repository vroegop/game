import { describe, expect, it } from 'vitest';
import { BELL, HALLS } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance, headingTo, type Vec2 } from '../math';
import { Rng } from '../rng';
import type { Bell } from './bells';
import { SIDES, standsOn } from './plan';

const DT = 1 / 60;
const PUZZLES = ['chime', 'cistern', 'rose'] as const;
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

function chapel(seed = 1, change?: (s: GameState) => void) {
  const state = newGame();
  change?.(state);
  const events = new Emitter<GameEvents>();
  const seen: string[] = [];
  for (const name of ['puzzleSolved', 'puzzleHint', 'copiesMade', 'copyFades', 'drumBeat'] as const)
    events.on(name, () => void seen.push(name));
  events.on('bellRung', ({ stroke }) => void seen.push(stroke));
  const game = new Game(state, new Rng(seed), events);
  game.home.playing = true;
  game.startTrip('chapel');
  const trip = game.trip!;
  const run = (seconds: number, until = () => false) => {
    for (let t = 0; t < seconds && !until(); t += DT) {
      trip.safe = 9;
      game.step(DT);
    }
  };
  const room = (theme: string) => trip.plan.rooms.findIndex((one) => one.theme === theme);
  const enter = (theme: string) => {
    const to = room(theme);
    const { side, in: door, from } = trip.plan.passages.find((one) => one.to === to)!;
    trip.done.add(from);
    const { x, z } = SIDES[side];
    trip.hero.place({ x: door.x + x * 2.8, z: door.z + z * 2.8 }, Math.atan2(x, z));
    game.step(DT);
    expect(trip.room).toBe(to);
    return to;
  };
  /** Stands beside a bell and strikes it. */
  const strike = (bell: Bell) => {
    trip.hero.stop();
    trip.hero.place({ x: bell.x, z: bell.z + 1.2 }, Math.PI);
    run(BELL.rests + 0.1);
    trip.hero.place({ x: bell.x, z: bell.z + 1.2 }, Math.PI);
    expect(trip.bellInReach).toBe(bell);
    trip.strike();
    run(0.5);
  };
  const solve = (n: number) => {
    for (let t = 0; t < 90 && !seen.includes('puzzleSolved'); t += DT) {
      const { position } = trip.hero;
      const bell = trip.bells.next(n, position);
      if (!bell) break;
      const heading = headingTo(position, trip.bells.towards(n, position, bell));
      const isThere = trip.bellInReach === bell;
      Object.assign(trip.input, { amount: isThere ? 0 : 1, heading });
      if (isThere) trip.strike();
      run(DT);
    }
    trip.input.amount = 0;
  };
  return { game, trip, run, enter, strike, solve, room, seen };
}
const songOf = ({ trip }: ReturnType<typeof chapel>, n: number) => trip.bells.songOf(n);

describe('the bells of the chapel', () => {
  it.each(PUZZLES)('open the door of the %s when they ring in the order of the windows', (theme) => {
    for (const seed of SEEDS) {
      const world = chapel(seed);
      const n = world.enter(theme);
      const way = world.trip.plan.passages.findIndex(({ from, isCracked }) => from === n && !isCracked);
      expect(world.trip.isOpen(way)).toBe(false);
      world.solve(n);
      expect([seed, world.seen.at(-1)]).toEqual([seed, 'puzzleSolved']);
      expect(world.trip.isOpen(way)).toBe(true);
      expect(world.seen).not.toContain('wrong');
    }
  });
  it.each(PUZZLES)('never leave anybody stuck in the %s, whatever was struck before', (theme) => {
    for (const seed of SEEDS) {
      const { trip, room } = chapel(seed);
      const { bells, plan } = trip;
      const n = room(theme);
      const rng = new Rng(seed);
      const inwards = plan.passages.flatMap(({ from, to, side, out, in: into }) => {
        const { x, z } = SIDES[side];
        if (from === n) return [{ x: out.x - x * 2, z: out.z - z * 2 }];
        return to === n ? [{ x: into.x + x * 2, z: into.z + z * 2 }] : [];
      });
      let at: Vec2 = inwards[0]!;
      // Somebody who strikes whatever they can walk to.
      for (let i = 0; i < 150; i++) {
        if (!bells.isSolved(n)) expect(bells.next(n, at)).not.toBeNull();
        for (const door of inwards)
          if (bells.towards(n, at, door) === door && !bells.reaches(n, at, door))
            expect(bells.next(n, at, door)).not.toBeNull();
        const bell = rng.pick(bells.of(n).filter((one) => bells.reaches(n, at, one)));
        bells.ring(bell);
        at = bell;
      }
    }
  });
  it('begin again after a wrong one, and the first bell of a song always begins it', () => {
    const world = chapel(3);
    const n = world.enter('chime');
    const [first, second, third] = songOf(world, n);
    world.strike(first!);
    world.strike(third!);
    expect(world.trip.bells.sungIn(n)).toBe(0);
    world.strike(first!);
    world.strike(first!);
    expect(world.trip.bells.sungIn(n)).toBe(1);
    world.strike(second!);
    world.strike(third!);
    expect(world.seen).toEqual(['right', 'wrong', 'right', 'wrong', 'right', 'done', 'puzzleSolved']);
  });
  it('hang in the clear, apart from each other, with signs of their own', () => {
    for (const seed of SEEDS) {
      const { trip } = chapel(seed);
      for (const { bells = [], fittings, walk, ...room } of trip.plan.rooms) {
        const signs = bells.flatMap(({ sign }) => sign ?? []);
        expect(new Set(signs).size).toBe(bells.filter(({ does }) => does === 'song').length);
        for (const [i, bell] of bells.entries()) {
          expect(standsOn(walk ?? [room], bell, HALLS.wall + 1.2)).toBe(true);
          for (const other of [...bells.slice(i + 1), ...fittings.filter(({ r }) => r)])
            expect(distance(bell, other)).toBeGreaterThan(2);
        }
      }
    }
  });
  it('show somebody who waits which one comes next', () => {
    const world = chapel(2);
    const n = world.enter('cistern');
    world.run(50, () => world.seen.includes('puzzleHint'));
    expect(world.seen).toContain('puzzleHint');
    expect(world.trip.task).toBe('bell');
    expect(world.trip.guide.hidden).toBe(false);
    world.solve(n);
    expect(world.trip.hint).toBeNull();
  });
});

describe('the water below the chapel', () => {
  it('only lets somebody over where planks float or stones lie dry', () => {
    const world = chapel(4);
    const n = world.enter('cistern');
    const { trip } = world;
    const [raft, ford] = trip.plan.rooms[n]!.crossings!;
    expect([trip.bells.isOpen(n, raft!), trip.bells.isOpen(n, ford!)]).toEqual([true, false]);
    world.strike(trip.bells.of(n).find(({ does }) => does === 'tide')!);
    expect([trip.bells.isOpen(n, raft!), trip.bells.isOpen(n, ford!)]).toEqual([false, true]);
  });
  it('hides a door behind a waterfall until it is low', () => {
    const world = chapel(5);
    const n = world.enter('cistern');
    const { trip } = world;
    const way = trip.plan.passages.findIndex(({ isDrowned }) => isDrowned);
    expect(trip.isOpen(way)).toBe(false);
    world.strike(trip.bells.of(n).find(({ does }) => does === 'tide')!);
    expect(trip.isOpen(way)).toBe(true);
  });
});

describe('fights in the chapel', () => {
  it('stop for a moment when a bell rings, which then needs some time', () => {
    const world = chapel(6);
    const n = world.enter('choir');
    const { trip } = world;
    world.run(20, () => trip.foes.filter(({ ready }) => ready).length >= 3);
    const [bell] = trip.bells.of(n);
    trip.hero.place({ x: bell!.x, z: bell!.z + 1.2 }, Math.PI);
    world.run(DT);
    expect(trip.bellInReach).toBe(bell);
    trip.strike();
    world.run(0.5, () => world.seen.includes('alarm'));
    expect(world.seen).toContain('alarm');
    const standing = trip.foes.filter(({ ready }) => ready);
    expect(standing.every(({ striking, wait }) => !striking && wait > BELL.stops - 0.1)).toBe(true);
    expect(trip.bellInReach).toBeNull();
    expect(bell!.rest).toBeGreaterThan(BELL.sleeps - 1);
  });
  it('get faster while a drummer stands', () => {
    const world = chapel(7);
    world.enter('nave');
    const { trip } = world;
    world.run(30, () => trip.foes.some(({ kind, ready }) => kind === 'drummer' && ready));
    world.run(3, () => world.seen.includes('drumBeat'));
    expect([trip.driven, world.seen.includes('drumBeat')]).toEqual([true, true]);
    trip.foes.find(({ kind }) => kind === 'drummer')!.dead = true;
    expect(trip.driven).toBe(false);
  });
  it('have copies of Whisper, which fall apart with one blow or with a bell', () => {
    const world = chapel(8);
    const n = world.enter('belfry');
    const { trip } = world;
    world.run(20, () => world.seen.includes('copiesMade'));
    const copies = () => trip.foes.filter(({ copyOf }) => copyOf);
    expect(copies()).toHaveLength(2);
    expect(trip.boss!.copyOf).toBeNull();
    const left = trip.foesLeft;
    const [bell] = trip.bells.of(n);
    trip.hero.place({ x: bell!.x, z: bell!.z + 1.2 }, Math.PI);
    world.run(DT);
    trip.strike();
    world.run(0.5, () => world.seen.includes('alarm'));
    expect(copies()).toHaveLength(0);
    expect([trip.foesLeft, trip.boss!.captain!.isOpen]).toEqual([left, true]);
  });
});
