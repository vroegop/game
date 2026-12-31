import { describe, expect, it } from 'vitest';
import { between, type Frame, MapHand } from './mapHand';

const WHOLE: Frame = { x: 100, y: 50, half: 400 };
const close = () => {
  const hand = new MapHand(WHOLE, 30);
  hand.view = { x: 100, y: 50, half: 80 };
  return hand;
};
/** What lies under a finger. */
const under = ({ x, y, half }: Frame, at: { x: number; y: number }) => [x + at.x * half, y + at.y * half];

describe('fingers on the map', () => {
  it('keeps the place under the finger while it drags', () => {
    const hand = close();
    hand.down(1, 0, 0, 0);
    hand.move(1, 0.1, 0, 0.02);
    const place = under(hand.view, { x: 0.1, y: 0 });
    hand.move(1, -0.5, 0.4, 0.2);
    const now = under(hand.view, { x: -0.5, y: 0.4 });
    expect(now[0]).toBeCloseTo(place[0]!);
    expect(now[1]).toBeCloseTo(place[1]!);
    expect(hand.moved).toBe(true);
  });

  it('knows a tap from a drag, and a tap moves nothing', () => {
    const hand = close();
    const { view } = hand;
    hand.down(1, 0.2, 0.2, 0);
    hand.move(1, 0.22, 0.21, 0.05);
    hand.up(1, 0.1);
    expect(hand.moved).toBe(false);
    expect(hand.view).toEqual(view);
    expect(hand.glide(0.016)).toBe(false);
  });

  it('zooms around the place between two fingers', () => {
    const hand = close();
    hand.down(1, 0.1, 0.3, 0);
    hand.down(2, 0.5, 0.3, 0);
    const place = under(hand.view, { x: 0.3, y: 0.3 });
    hand.move(1, -0.1, 0.3, 0.1);
    hand.move(2, 0.7, 0.3, 0.1);
    expect(hand.view.half).toBeCloseTo(40);
    const now = under(hand.view, { x: 0.3, y: 0.3 });
    expect(now[0]).toBeCloseTo(place[0]!);
    expect(now[1]).toBeCloseTo(place[1]!);
    // One finger that stays goes on dragging, without a jump.
    const { view } = hand;
    hand.up(2, 0.2);
    expect(hand.view).toEqual(view);
    expect(hand.glide(0.016)).toBe(false);
  });

  it('never shows what lies beyond the map, and never comes too close', () => {
    const hand = close();
    hand.down(1, 0.9, 0, 0);
    for (let i = 0; i < 40; i++) {
      hand.move(1, -0.9, 0, i);
      hand.up(1, i);
      hand.down(1, 0.9, 0, i);
    }
    expect(hand.view.x + hand.view.half).toBeLessThanOrEqual(WHOLE.x + WHOLE.half);
    expect(hand.zoomed({ x: 0, y: 0 }, 100).half).toBe(30);
    expect(hand.zoomed({ x: 1, y: 1 }, 0.001)).toEqual(WHOLE);
  });

  it('glides on after a quick finger, but not after one that rested', () => {
    const throwIt = (rest: number) => {
      const hand = close();
      hand.down(1, 0.5, 0, 0);
      for (let i = 1; i <= 8; i++) hand.move(1, 0.5 - i * 0.06, 0, i * 0.016);
      hand.up(1, 8 * 0.016 + rest);
      const { x } = hand.view;
      let steps = 0;
      while (hand.glide(0.016) && steps < 1000) steps++;
      return { moved: hand.view.x - x, steps };
    };
    const thrown = throwIt(0.01);
    expect(thrown.moved).toBeGreaterThan(20);
    expect(thrown.steps).toBeLessThan(200);
    expect(throwIt(0.3).moved).toBe(0);
  });

  it('grows with the world', () => {
    const larger = { x: 0, y: 0, half: 600 };
    const hand = new MapHand(WHOLE, 30);
    hand.grow(larger);
    expect(hand.view).toEqual(larger);
    const looksCloser = close();
    looksCloser.grow(larger);
    expect(looksCloser.view).toEqual(close().view);
  });

  it('flies from one view to another', () => {
    const to = { x: 0, y: 0, half: 50 };
    expect(between(WHOLE, to, 0)).toEqual(WHOLE);
    const end = between(WHOLE, to, 1);
    expect(end.half).toBeCloseTo(50);
    expect(end.x).toBeCloseTo(0);
  });
});
