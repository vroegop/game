import { describe, expect, it } from 'vitest';
import { LIVESTOCK, LIVESTOCK_IDS, type LivestockId } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { Rng } from '../rng';
import { snap } from '../rules/grid';
import { newAnimal, newBarn, roomIn } from '../rules/livestock';
import { middleOf, Pen, squareOf } from '../rules/pen';
import { defaultSave, parseSave } from '../save/schema';

const DT = 1 / 60;
function start(who: LivestockId = 'hen', change: (s: GameState) => void = () => undefined) {
  const state = newGame();
  state.home.loose = [];
  state.player.xp.farming = 9000;
  const barn = newBarn();
  for (let i = 0; i < 2; i++) barn.animals.push(newAnimal(who, 0, barn.animals, new Rng(1)));
  state.home.pieces.push({ id: LIVESTOCK[who].home, ...snap('thing', -5, -5, 0), barn });
  change(state);
  const game = new Game(state, new Rng(5), new Emitter<GameEvents>());
  const { home } = game;
  home.playing = true;
  const { pens, livestock } = home;
  const own = livestock.barns[0]!;
  return { game, home, pens, livestock, barn: own, pen: () => pens.of(own)! };
}

describe('the shape of a pen', () => {
  const home = { x: 1, z: 1 };
  it('has fences all around, and a gate in one of them', () => {
    const pen = new Pen(home, { squares: [[3, 1]], gate: 'e4,1' });
    expect(pen.fences).toHaveLength(6);
    expect(pen.gate).toMatchObject({ x: 4, z: 1, out: { x: 1, z: 0 } });
    expect(pen.covers({ x: 3.9, z: 1.9 })).toBe(true);
    expect(pen.covers({ x: 4.1, z: 1 })).toBe(false);
  });
  it('keeps somebody round inside, also around a corner that comes in', () => {
    const pen = new Pen(home, {
      squares: [
        [3, 1],
        [3, 3],
      ],
      gate: '',
    });
    for (let i = 0; i < 400; i++) {
      const at = { x: -2 + ((i * 37) % 80) / 10, z: -2 + ((i * 53) % 80) / 10 };
      pen.keepIn(at, 0.4);
      expect(pen.covers(at)).toBe(true);
      // The square that is not a part of it stays clear.
      expect(Math.hypot(Math.max(0, at.x - 2), Math.max(0, 2 - at.z))).toBeGreaterThan(0.38);
    }
  });
  it('may not fall apart', () => {
    const pen = new Pen(home, {
      squares: [
        [3, 1],
        [5, 1],
      ],
      gate: '',
    });
    expect(pen.holdsWithout([3, 1])).toBe(false);
    expect(pen.holdsWithout([5, 1])).toBe(true);
  });
});

describe('the pen of a home', () => {
  it.each(LIVESTOCK_IDS)('lays itself out for %s, with room for two and a gate to walk through', (who) => {
    const { home, pen, barn } = start(who);
    expect(roomIn(who, barn.barn)).toBeGreaterThanOrEqual(2);
    const { x, z, out } = pen().gate!;
    expect(home.isBlocked({ x: x + out.x, z: z + out.z }, 0.35)).toBe(false);
  });
  it('gets another square with a tap beside it, and loses one with a tap on it', () => {
    const { pens, barn, pen } = start();
    pens.open(barn);
    const before = pen().squares.length;
    expect(pens.extend()).toBe(true);
    expect(pen().squares).toHaveLength(before + 1);
    const last = middleOf(barn.barn.pen!.squares.at(-1)!);
    expect(pens.tap(last)).toBe('removed');
    expect(pens.tap(last)).toBe('added');
    expect(pens.tap({ x: barn.x + 30, z: barn.z })).toBeNull();
    expect(pens.problem).toBe('Tap a square beside the pen');
  });
  it('gets its gate where the player taps a fence, and keeps it when it grows', () => {
    const { pens, barn, pen } = start();
    pens.open(barn);
    const other = pen().fences.find((fence) => {
      if (fence.isGate) return false;
      return pens.tap(fence) === 'gate';
    })!;
    expect(pen().gate!.key).toBe(other.key);
    pens.extend();
    expect(pen().gate).not.toBeNull();
  });
  it('is as large as farming allows, and says which level gives more', () => {
    const { pens, barn } = start('hen', (s) => (s.player.xp.farming = 0));
    pens.open(barn);
    for (let i = 0; i < 20; i++) pens.extend();
    expect(barn.barn.pen!.squares).toHaveLength(LIVESTOCK.hen.pen.first);
    expect(pens.problem).toMatch(/Farming \d+ gives one more square/);
  });
  it('never gets smaller than its animals need', () => {
    const { pens, barn, pen } = start('cow');
    for (let i = 0; i < 4; i++) barn.barn.animals.push({ ...barn.barn.animals[0]! });
    pens.open(barn);
    for (const square of [...pen().squares]) pens.remove(barn, square);
    expect(roomIn('cow', barn.barn) * 2).toBeGreaterThanOrEqual(barn.barn.animals.length);
  });
  it('keeps the hero out, except through the gate', () => {
    const { game, home, pen } = start('sheep');
    const { gate, fences } = pen();
    const into = ({ x, z, out }: { x: number; z: number; out: { x: number; z: number } }) => {
      home.hero.place({ x: x + out.x * 0.9, z: z + out.z * 0.9 });
      Object.assign(home.input, { amount: 1, heading: Math.atan2(-out.x, -out.z) });
      for (let t = 0; t < 0.35; t += DT) game.step(DT);
      home.input.amount = 0;
      return pen().covers(home.hero.position);
    };
    expect(into(gate!)).toBe(true);
    const free = fences.find(
      ({ isGate, x, z, out }) => !isGate && !home.isBlocked({ x: x + out.x * 0.9, z: z + out.z * 0.9 }, 0.33),
    )!;
    expect(into(free)).toBe(false);
  });
  it('holds its animals, and moves along with their home', () => {
    const { game, home, livestock, barn, pen } = start('hen');
    const inside = () =>
      livestock.of(barn).every(({ body: { position }, radius }) => pen().fits(position, radius * 0.9));
    for (let t = 0; t < 20; t += DT) game.step(DT);
    expect(inside()).toBe(true);
    const before = barn.barn.pen!.squares.length;
    expect(home.movePiece(barn, snap('thing', 7, -3, 0))).toBeFalsy();
    game.step(DT);
    expect(pen().has(squareOf(barn))).toBe(true);
    expect(barn.barn.pen!.squares).toHaveLength(before);
    expect(inside()).toBe(true);
  });
  it('is no place to build on, and build mode says whose it is', () => {
    const { home, barn } = start();
    const [x, z] = barn.barn.pen!.squares[0]!;
    expect(home.problemOnSite('barrel', snap('thing', x, z, 0))).toBe('Your animals live here');
  });
  it('is saved, and homes from before get one when the game opens', () => {
    const { game, barn } = start();
    const save = defaultSave();
    Object.assign(save, game.save());
    const again = new Game(parseSave(JSON.parse(JSON.stringify(save))), new Rng(1));
    expect(again.home.livestock.barns[0]!.barn.pen).toEqual(barn.barn.pen);
  });
});
