import { describe, expect, it } from 'vitest';
import { CASK, TUN } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance, headingTo, type Vec2 } from '../math';
import { Rng } from '../rng';
import type { DungeonRun } from './dungeon';
import { SIDES, type Fitting } from './plan';

const DT = 1 / 60;

function cellar(seed = 1, change?: (s: GameState) => void) {
  const state = newGame();
  change?.(state);
  const events = new Emitter<GameEvents>();
  const seen: string[] = [];
  for (const name of [
    'plateTaken',
    'puzzleSolved',
    'puzzleHint',
    'wallBroken',
    'caskLost',
    'tunBroken',
  ] as const)
    events.on(name, () => void seen.push(name));
  const game = new Game(state, new Rng(seed), events);
  game.home.playing = true;
  game.startTrip('cellar');
  const trip = game.trip! as unknown as Omit<DungeonRun, 'solid'> & { solid: Fitting[] };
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
  const room = (theme: string) => trip.plan.rooms.findIndex((one) => one.theme === theme);
  return { game, trip, run, enter, room, seen };
}
/** Puts the hero behind a cask, as seen from a mark. */
const behind = (cask: Vec2, mark: Vec2, far = 1.3) => {
  const d = distance(cask, mark);
  return { x: cask.x + ((cask.x - mark.x) / d) * far, z: cask.z + ((cask.z - mark.z) / d) * far };
};

describe('casks', () => {
  it('give way to who walks, and a plate takes them and opens the door', () => {
    const { trip, run, enter, room, seen } = cellar();
    const racks = room('racks');
    enter(racks);
    const [cask] = trip.casks.loose(racks);
    const [plate] = trip.casks.platesOf(racks);
    const way = trip.plan.passages.findIndex(({ from }) => from === racks);
    expect(trip.isOpen(way)).toBe(false);
    trip.hero.place(behind(cask!, plate!), headingTo(cask!, plate!));
    Object.assign(trip.input, { amount: 1, heading: headingTo(cask!, plate!) });
    run(4);
    expect(plate!.cask).toBe(cask);
    expect(seen).toEqual(['plateTaken', 'puzzleSolved']);
    expect(trip.isOpen(way)).toBe(true);
    expect(trip.cleared).toBe(1);
  });
  it('roll over a channel, and come back when they stay in it', () => {
    const { trip, run, enter, room, seen } = cellar();
    const channel = room('channel');
    enter(channel);
    const { walk } = trip.plan.rooms[channel]!;
    const far = trip.casks.platesOf(channel).find(({ z }) => z < walk![0]!.z0)!;
    const [, cask] = trip.casks.loose(channel);
    trip.casks.roll(cask!, behind(cask!, far), 0.48);
    run(1.5);
    expect(seen).toEqual(['caskLost']);
    run(CASK.again);
    expect(distance(cask!, cask!.home)).toBeLessThan(0.1);
    trip.casks.roll(cask!, behind(cask!, far));
    run(2);
    expect(far.cask).toBe(cask);
  });
  it('show what to do when nobody finds it', () => {
    const { trip, run, enter, room, seen } = cellar();
    enter(room('racks'));
    run(CASK.hint - 2);
    expect(seen).toEqual([]);
    run(3);
    expect(seen).toEqual(['puzzleHint']);
    expect(trip.hint).not.toBeNull();
  });
  it('say before the blow where they go, and whether that is right', () => {
    const { trip, run, enter, room } = cellar();
    const racks = room('racks');
    expect(trip.puzzling).toBe(false);
    enter(racks);
    expect(trip.puzzling).toBe(true);
    const [cask] = trip.casks.loose(racks);
    const [plate] = trip.casks.platesOf(racks);
    expect(trip.aim).toBeNull();
    // From the side it would roll past.
    const aside = { x: cask!.x - (plate!.z - cask!.z), z: cask!.z + (plate!.x - cask!.x) };
    trip.hero.place(behind(cask!, aside), 0);
    expect(trip.aim!.mark).toBeNull();
    trip.hero.place(behind(cask!, plate!), 0);
    expect(trip.aim!.mark).toBe(plate);
    expect(trip.aim!.heading).toBeCloseTo(headingTo(cask!, plate!));
    trip.strike();
    run(2);
    expect(plate!.cask).toBe(cask);
    expect(trip.aim).toBeNull();
    expect(trip.puzzling).toBe(false);
  });
  it('open every door from the start for who beat the dungeon before', () => {
    const { trip, room } = cellar(1, (s) => (s.player.hunts.won = { cellar: 1 }));
    const way = trip.plan.passages.findIndex(({ from }) => from === room('racks'));
    expect(trip.isOpen(way)).toBe(true);
    expect(trip.cleared).toBe(0);
  });
  it('break a cracked wall, and run over who stands in the way', () => {
    const { trip, run, enter, room, seen } = cellar();
    const lane = room('lane');
    enter(lane);
    run(6);
    const n = trip.plan.passages.findIndex(({ isCracked }) => isCracked);
    const { out } = trip.plan.passages[n]!;
    const [cask] = trip.casks.loose(lane).sort((a, b) => distance(a, out) - distance(b, out));
    trip.casks.roll(cask!, behind(cask!, out));
    run(2);
    expect(seen).toContain('wallBroken');
    expect(trip.isOpen(n)).toBe(false);
    const foe = trip.foes.find((one) => one.inReach)!;
    const other = trip.casks.loose(lane)[0]!;
    const before = foe.health;
    Object.assign(other, { x: foe.body.position.x, z: foe.body.position.z + 1.5 });
    trip.casks.roll(other, { x: other.x, z: other.z + 1 });
    run(0.4);
    expect(foe.health).toBeLessThan(before);
  });
  it('lets the hammer of Grumm get stuck in a great one', () => {
    const { trip, run, enter, room, seen } = cellar();
    enter(room('vault'));
    run(4);
    const boss = trip.boss!;
    const tuns = trip.solid.filter(({ id }) => id === 'tun').length;
    for (let t = 0; t < 40 && !seen.includes('tunBroken'); t += 0.1) {
      const tun = trip.solid.find(({ id }) => id === 'tun')!;
      const { position } = boss.body;
      const at = behind(tun, position, -TUN.radius - 0.7);
      trip.hero.place(at, 0);
      run(0.1);
    }
    expect(seen).toContain('tunBroken');
    expect(trip.solid.filter(({ id }) => id === 'tun').length).toBe(tuns - 1);
    expect(boss.captain!.isOpen).toBe(true);
    run(TUN.dizzy + 0.2);
    expect(boss.captain!.isOpen).toBe(false);
  });
});
