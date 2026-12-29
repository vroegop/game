import { expect, it } from 'vitest';
import { Stick, STICK_RADIUS } from './stick';

const read = (stick: Stick) => {
  const out = { x: 0, y: 0, amount: 0 };
  stick.read(out);
  return out;
};

it('starts where the thumb lands and ignores a trembling thumb', () => {
  const stick = new Stick();
  stick.down(100, 200);
  stick.move(104, 203);
  expect(read(stick)).toEqual({ x: 0, y: 0, amount: 0 });
  stick.move(100, 200 + STICK_RADIUS / 2);
  expect(read(stick)).toEqual({ x: 0, y: 0.5, amount: 0.5 });
  stick.up();
  expect(read(stick).amount).toBe(0);
});
it('follows a thumb that slides far, so turning back is quick', () => {
  const stick = new Stick();
  stick.down(0, 0);
  stick.move(300, 0);
  expect(read(stick)).toMatchObject({ x: 1, amount: 1 });
  stick.move(300 - STICK_RADIUS * 2, 0);
  expect(read(stick).x).toBeLessThan(0);
});
it('takes keys, and walks no faster diagonally', () => {
  const stick = new Stick();
  stick.keys.add('up').add('right');
  const { x, y, amount } = read(stick);
  expect(Math.hypot(x, y)).toBeCloseTo(1);
  expect(amount).toBe(1);
});
