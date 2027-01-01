import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { giveWay } from './edgeSign';

describe('signs at the edge of the screen', () => {
  beforeEach(() => vi.stubGlobal('window', { innerWidth: 430, innerHeight: 830 }));
  afterEach(() => vi.unstubAllGlobals());

  const moved = (sign: { x: number; y: number }, ...others: { x: number; y: number }[]) => {
    for (const other of others) giveWay(sign, other);
    return sign;
  };

  it('never lie over each other', () => {
    const quest = { x: 40, y: 300 };
    const news = moved({ x: 40, y: 310 }, quest);
    const scout = moved({ x: 40, y: 295 }, quest, news);
    for (const [a, b] of [
      [quest, news],
      [quest, scout],
      [news, scout],
    ] as const)
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(64);
  });
  it('move towards the middle of their side, and along the top and bottom', () => {
    expect(moved({ x: 390, y: 600 }, { x: 390, y: 620 })).toEqual({ x: 390, y: 556 });
    expect(moved({ x: 150, y: 188 }, { x: 140, y: 188 })).toEqual({ x: 204, y: 188 });
  });
  it('stay where they are when there is room', () => {
    expect(moved({ x: 40, y: 300 }, { x: 390, y: 300 })).toEqual({ x: 40, y: 300 });
  });
});
