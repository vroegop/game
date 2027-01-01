import { describe, expect, it } from 'vitest';
import { BOND, LIVESTOCK, type LivestockId } from '../data';
import { Rng } from '../rng';
import {
  canGrow,
  coinsFor,
  dawnAt,
  fillTrough,
  isGrown,
  mostIn,
  newAnimal,
  newBarn,
  passBarn,
  roomIn,
  squaresAt,
  type BarnNight,
  type BarnState,
} from './livestock';

/** A home with room for so many, and so many in it. */
function barnOf(who: LivestockId, room: number, n: number, rng = new Rng(1)): BarnState {
  const squares = Array.from({ length: room * LIVESTOCK[who].space }, (_, i): [number, number] => [i * 2, 0]);
  const barn: BarnState = { ...newBarn(), pen: { squares, gate: '' } };
  for (let i = 0; i < n; i++) barn.animals.push(newAnimal(who, i % 3, barn.animals, rng));
  return barn;
}
/** Nights until something happens, or `most`. */
function until(barn: BarnState, who: LivestockId, most: number, what: (night: BarnNight) => boolean): number {
  const rng = new Rng(2);
  for (let night = 1; night <= most; night++) if (what(dawnAt(who, barn, rng))) return night;
  return most + 1;
}
const hasBorn = ({ born }: BarnNight) => born.length > 0;

describe('room in a pen', () => {
  it('follows from its squares, and twice as many may live there', () => {
    expect(roomIn('cow', barnOf('cow', 3, 0))).toBe(3);
    expect(mostIn('cow', barnOf('cow', 3, 0))).toBe(6);
    expect(roomIn('hen', newBarn())).toBe(0);
  });
  it('grows with farming, up to a limit', () => {
    const { first, levels, most } = LIVESTOCK.hen.pen;
    expect(squaresAt('hen', 5, 5)).toBe(first);
    expect(squaresAt('hen', 5 + levels, 5)).toBe(first + 1);
    expect(squaresAt('hen', 90, 5)).toBe(most);
  });
});

describe('young ones', () => {
  it.each(['sheep', 'cow'] as const)('%s: two nights, the time it takes, and then five nights', (who) => {
    const { nights, first, rests } = LIVESTOCK[who].carries;
    const barn = barnOf(who, 6, 2);
    expect(until(barn, who, 50, hasBorn)).toBe(first + nights);
    expect(barn.animals).toHaveLength(3);
    expect(barn.animals[2]).toMatchObject({ born: true, age: 0 });
    expect(until(barn, who, 50, hasBorn)).toBe(rests + nights);
  });
  it('need two grown ones, and only one of them can have some', () => {
    expect(until(barnOf('sheep', 4, 1), 'sheep', 30, hasBorn)).toBe(31);
    const four = barnOf('sheep', 12, 4);
    expect(four.animals.filter(({ mother }) => mother)).toHaveLength(2);
    const rng = new Rng(1);
    const born = Array.from({ length: 7 }, () => dawnAt('sheep', four, rng).born.length);
    expect(born.at(-1)).toBe(2);
  });
  it('are not born in a full pen, and come again when it is larger', () => {
    const barn = barnOf('cow', 2, 2);
    expect(canGrow('cow', barn)).toBe(false);
    expect(until(barn, 'cow', 40, hasBorn)).toBe(41);
    barn.pen = barnOf('cow', 3, 0).pen!;
    expect(until(barn, 'cow', 40, hasBorn)).toBeLessThan(10);
  });
  it('hatch from eggs that nobody took for a whole day', () => {
    const barn = barnOf('hen', 5, 2);
    const rng = new Rng(1);
    barn.animals[0]!.ready = 1;
    expect(dawnAt('hen', barn, rng).born).toHaveLength(0);
    // Somebody takes it, so the next one starts again.
    expect(dawnAt('hen', barn, rng).born).toHaveLength(1);
    expect(barn.animals.map(({ ready }) => ready)).toEqual([0, 0, 0]);
  });
  it('do not hatch in a full pen, where those eggs are gone', () => {
    const barn = barnOf('hen', 2, 2);
    const rng = new Rng(1);
    for (const hen of barn.animals) hen.ready = 3;
    dawnAt('hen', barn, rng);
    const night = dawnAt('hen', barn, rng);
    expect([night.born.length, night.lost, barn.animals.length]).toEqual([0, 6, 2]);
    expect(barn.animals.map(({ ready }) => ready)).toEqual([0, 0]);
  });
});

describe('a life', () => {
  it.each(['hen', 'sheep', 'cow'] as const)('%s leave a family of the right size', (who) => {
    // With all the room there is: how many young ones a pair has before they are old.
    const barn = barnOf(who, 60, 2);
    const pair = [...barn.animals];
    const rng = new Rng(3);
    let born = 0;
    for (let night = 0; night < LIVESTOCK[who].life.ends; night++) {
      const due = pair.filter(({ carries }) => carries === 1).length;
      if (who === 'hen' && night % 7 === 0) pair[0]!.ready = 1;
      const { born: young } = dawnAt(who, barn, rng);
      // Only the children of this pair count, and two of them stay to take over.
      born += who === 'hen' ? young.length : due;
      barn.animals.splice(4);
      for (const child of barn.animals.slice(2)) child.age = 1;
    }
    expect(born).toBeGreaterThanOrEqual(6);
    expect(born).toBeLessThanOrEqual(8);
  });
  it.each([
    ['hen', 2],
    ['hen', 4],
    ['sheep', 2],
    ['cow', 2],
    ['cow', 5],
  ] as const)('%s never die out in a pen for %i', (who, room) => {
    const barn = barnOf(who, room, room);
    const rng = new Rng(4);
    let passed = 0;
    for (let night = 0; night < 900; night++) {
      if (who === 'hen') for (const hen of barn.animals) hen.ready = Math.max(hen.ready, 1);
      passed += dawnAt(who, barn, rng).passed.length;
      const grown = barn.animals.filter((one) => isGrown(who, one)).length;
      expect(grown, `night ${night}`).toBeGreaterThanOrEqual(Math.min(2, room));
      expect(barn.animals.length, `night ${night}`).toBeLessThanOrEqual(mostIn(who, barn));
    }
    expect(passed).toBeGreaterThan(room);
  });
  it('ends only when a grown child is there, who keeps some of the friendship', () => {
    const barn = barnOf('hen', 3, 1);
    const [old] = barn.animals;
    const rng = new Rng(1);
    Object.assign(old!, { age: LIVESTOCK.hen.life.ends + 9, pets: BOND.perHeart * 4 });
    expect(dawnAt('hen', barn, rng).passed).toHaveLength(0);
    const child = { ...newAnimal('hen', 0, barn.animals, rng), born: true };
    barn.animals.push(child);
    const { passed } = dawnAt('hen', barn, rng);
    expect(passed).toEqual([{ old, heir: child }]);
    expect(child.pets).toBe(BOND.perHeart * 2);
    expect(barn.animals).toEqual([child]);
  });
});

it('what they like best makes them happy, and changes nothing else', () => {
  const plain = barnOf('hen', 3, 2);
  const loved = barnOf('hen', 3, 2);
  fillTrough('hen', plain, 'carrot');
  fillTrough('hen', loved, LIVESTOCK.hen.loves);
  plain.feed = loved.feed;
  passBarn('hen', plain, 700);
  passBarn('hen', loved, 700);
  expect(loved.animals.every(({ happy }) => happy)).toBe(true);
  expect(plain.animals.some(({ happy }) => happy)).toBe(false);
  expect(loved.animals.map(({ ready }) => ready)).toEqual(plain.animals.map(({ ready }) => ready));
  expect(coinsFor('hen', { ...loved.animals[0]!, born: true })).toBe(LIVESTOCK.hen.coins);
});
