import { expect, it } from 'vitest';
import { Pinch } from './pinch';

/** Two fingers, 300 pixels apart. */
const start = (isOut = false) => {
  const pinch = new Pinch();
  pinch.down(1, 50, 400, isOut);
  pinch.down(2, 350, 400, isOut);
  return pinch;
};

it('goes out when the fingers come together, and stays there', () => {
  const pinch = start();
  pinch.move(2, 335, 400);
  expect(pinch.zoom).toBe(0);
  pinch.move(2, 200, 400);
  expect(pinch.zoom).toBeGreaterThan(0.8);
  expect(pinch.isOut).toBe(true);
  pinch.up(2);
  expect(pinch.zoom).toBeNull();
});
it('comes back when the fingers part', () => {
  const pinch = start(true);
  pinch.move(2, 335, 400);
  expect(pinch.zoom).toBe(1);
  pinch.move(2, 450, 400);
  expect(pinch.zoom).toBeLessThan(0.8);
  expect(pinch.isOut).toBe(false);
});
it('goes back to where it was after a small pinch', () => {
  const pinch = start();
  pinch.move(2, 335, 400);
  pinch.move(2, 320, 400);
  expect(pinch.zoom).toBeGreaterThan(0);
  expect(pinch.isOut).toBe(false);
});
it('lets the first thumb walk while another finger only rests', () => {
  const pinch = start();
  pinch.move(1, 120, 300);
  pinch.move(2, 353, 402);
  expect(pinch.zoom).toBeNull();
});
it('needs two new touches after one finger left', () => {
  const pinch = start();
  pinch.move(2, 200, 400);
  pinch.up(1);
  pinch.move(2, 100, 400);
  expect(pinch.zoom).toBeNull();
  pinch.down(3, 300, 400, true);
  pinch.move(3, 500, 400);
  expect(pinch.zoom).toBe(1);
  pinch.move(3, 900, 400);
  expect(pinch.isOut).toBe(false);
});
