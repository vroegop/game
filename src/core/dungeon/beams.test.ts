import { describe, expect, it } from 'vitest';
import { BEAM, COAT, HALLS } from '../data';
import { Emitter } from '../events';
import { Game, newGame } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance, headingTo, type Vec2 } from '../math';
import { Rng } from '../rng';
import type { Lens } from './beams';
import type { Foe } from './foe';
import { SIDES, standsOn } from './plan';

const DT = 1 / 60;
const PUZZLES = ['prism', 'gallery', 'shaft'] as const;
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

function vaults(seed = 1, { camps = false, won = false } = {}) {
  const state = newGame();
  if (camps) state.player.hunts.camps = ['amber'];
  if (won) state.player.hunts.won = { amber: 1 };
  const events = new Emitter<GameEvents>();
  const seen: string[] = [];
  for (const name of [
    ...(['puzzleSolved', 'puzzleHint', 'amberMelted', 'shieldMelted', 'coatMelted', 'coatHardens'] as const),
    ...(['campFound', 'foeBurns'] as const),
  ])
    events.on(name, () => void seen.push(name));
  const game = new Game(state, new Rng(seed), events);
  game.home.playing = true;
  game.home.dungeons.goDown('amber', camps);
  game.startTrip('amber');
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
  const turn = (lens: Lens) => {
    trip.hero.stop();
    trip.hero.place({ x: lens.x, z: lens.z + 1.4 }, Math.PI);
    run(lens.rest + 0.02);
    trip.hero.place({ x: lens.x, z: lens.z + 1.4 }, Math.PI);
    expect(trip.lensInReach).toBe(lens);
    trip.strike();
    run(0.3);
  };
  const solve = (n: number) => {
    for (let t = 0; t < 120 && !seen.includes('puzzleSolved'); t += DT) {
      const { position } = trip.hero;
      const lens = trip.beams.next(n, position);
      const isThere = !!lens && trip.lensInReach === lens;
      if (lens) {
        const heading = headingTo(position, trip.beams.towards(n, position, lens));
        Object.assign(trip.input, { amount: isThere ? 0 : 1, heading });
      } else trip.input.amount = 0;
      if (isThere) trip.strike();
      run(DT);
    }
    trip.input.amount = 0;
  };
  return { game, trip, run, enter, turn, solve, room, seen };
}

describe('the light of the vaults', () => {
  it.each(PUZZLES)('opens the door of the %s when lenses lead it to the locks', (theme) => {
    for (const seed of SEEDS) {
      const world = vaults(seed);
      const n = world.enter(theme);
      const way = world.trip.plan.passages.findIndex(({ from, isCracked }) => from === n && !isCracked);
      expect(world.trip.isOpen(way)).toBe(false);
      expect(world.trip.beams.next(n, world.trip.hero.position)).not.toBeNull();
      world.solve(n);
      expect([seed, world.seen.at(-1)]).toEqual([seed, 'puzzleSolved']);
      expect(world.trip.isOpen(way)).toBe(true);
    }
  });
  it.each(PUZZLES)('never leaves anybody stuck in the %s, whatever was turned before', (theme) => {
    for (const seed of SEEDS.slice(0, 4)) {
      const { trip, room } = vaults(seed);
      const { beams, plan } = trip;
      const n = room(theme);
      const rng = new Rng(seed);
      const doors = plan.passages.flatMap(({ from, to, side, out, in: into, isCracked }) => {
        const { x, z } = SIDES[side];
        if (from === n && !isCracked) return [{ x: out.x - x * 2, z: out.z - z * 2 }];
        return to === n ? [{ x: into.x + x * 2, z: into.z + z * 2 }] : [];
      });
      let at: Vec2 = doors[0]!;
      for (let i = 0; i < 40; i++) {
        if (!beams.isSolved(n) && beams.locksOf(n).some(({ isLit }) => !isLit))
          expect(beams.next(n, at)).not.toBeNull();
        for (const door of doors)
          if (!beams.reaches(n, at, door)) expect(beams.next(n, at, door)).not.toBeNull();
        const lens = rng.pick(beams.of(n).filter((one) => beams.reaches(n, at, one)));
        beams.turn(lens, null);
        at = lens;
        for (let t = 0; t < 1.5; t += 1 / 20) beams.step(n, 1 / 20);
      }
    }
  });
  it('has lenses and locks in the clear, apart from each other', () => {
    for (const seed of SEEDS)
      for (const { lenses = [], locks = [], fittings, walk, ...room } of vaults(seed).trip.plan.rooms) {
        const all = [...lenses, ...locks];
        for (const [i, one] of all.entries()) {
          expect(standsOn(walk ?? [room], one, HALLS.wall + 1.2)).toBe(true);
          for (const other of [...all.slice(i + 1), ...fittings.filter(({ r }) => r)])
            expect(distance(one, other)).toBeGreaterThan(2);
        }
      }
  });
  it('finds a hidden room behind amber', () => {
    const world = vaults(2);
    const { trip } = world;
    const n = world.enter('gallery');
    const way = trip.plan.passages.findIndex(({ isSealed }) => isSealed);
    expect(trip.isOpen(way)).toBe(false);
    for (let i = 0; i < 3; i++) world.turn(trip.beams.of(n)[0]!);
    world.run(BEAM.melts + 0.4);
    expect(trip.isOpen(way)).toBe(true);
  });
  it('lets Rattle show the next lens to somebody who waits', () => {
    const world = vaults(3);
    world.enter('gallery');
    world.run(50, () => world.seen.includes('puzzleHint'));
    expect(world.trip.task).toBe('lens');
    expect(world.trip.guide.hidden).toBe(false);
  });
});

describe('light in a fight', () => {
  const meet = (world: ReturnType<typeof vaults>, theme: string, kind: Foe['kind']) => {
    const n = world.enter(theme);
    const { trip } = world;
    world.run(30, () => trip.foes.some((foe) => foe.kind === kind && foe.inReach));
    const foe = trip.foes.find((one) => one.kind === kind && one.inReach)!;
    trip.foes.splice(0, trip.foes.length, foe);
    return { foe, lens: trip.beams.of(n)[0]! };
  };
  it('swings to whoever is there, and melts a large shield before it burns', () => {
    const world = vaults(1);
    const { foe, lens } = meet(world, 'solar', 'bulwark');
    foe.body.place({ x: lens.x + 5, z: lens.z + 3 });
    world.turn(lens);
    world.run(1);
    expect(world.seen).toContain('shieldMelted');
    expect(foe.shield).toBe(false);
  });
  it('takes the coat off Grumm, who is soft then until it hardens again', () => {
    const world = vaults(1);
    const { foe, lens } = meet(world, 'scarab', 'boss');
    expect(foe.captain!.hasCoat).toBe(true);
    foe.body.place({ x: lens.x + 3, z: lens.z + 4 });
    world.turn(lens);
    world.run(1.2, () => world.seen.includes('coatMelted'));
    expect([foe.captain!.hasCoat, foe.captain!.isOpen]).toEqual([false, true]);
    // Out of the light again.
    world.run(
      COAT.off + 1,
      () => (foe.body.place({ x: 0, z: lens.z + 12 }), world.seen.includes('coatHardens')),
    );
    expect(foe.captain!.hasCoat).toBe(true);
  });
  it('is not needed for a large shield: its bearer turns slowly, and its back is open', () => {
    const world = vaults(1);
    const { foe } = meet(world, 'guard', 'bulwark');
    const { x, z } = foe.body.position;
    foe.body.place({ x, z }, 0);
    expect(foe.covers({ x, z: z + 2 })).toBe(true);
    expect(foe.covers({ x, z: z - 2 })).toBe(false);
  });
});

describe('the campfire below', () => {
  it('gives all hearts back, and the next trip begins there', () => {
    const world = vaults(1);
    world.trip.hearts = 1;
    world.enter('camp');
    expect(world.trip.hearts).toBe(world.trip.mostHearts);
    expect(world.game.player.hunts.camps.has('amber')).toBe(true);
    const next = vaults(1, { camps: true }).trip;
    expect(next.plan.rooms[next.room]!.kind).toBe('camp');
    // What the fights before it would have given is chosen right away.
    for (let n = 0; n < 2; n++) next.takeBoost(next.choice![0]!);
    expect([next.choice, next.boosts.length]).toEqual([null, 2]);
    expect(next.wayOn).not.toBeNull();
    expect(next.cleared).toBe(5);
  });
  it('goes out when the captain falls', () => {
    const { game } = vaults(1, { camps: true });
    game.player.hunts.conquer('amber');
    expect(game.player.hunts.save().camps).toEqual([]);
  });
});
