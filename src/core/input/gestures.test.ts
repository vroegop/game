import { beforeEach, describe, expect, it } from 'vitest';
import { GestureRecognizer, type Gesture } from './gestures';

describe('GestureRecognizer', () => {
  let seen: Gesture[];
  let g: GestureRecognizer;
  const at = (x: number, y: number, time: number, id = 1) => ({ id, x, y, time });
  const types = () => seen.map((e) => e.type);

  beforeEach(() => {
    seen = [];
    g = new GestureRecognizer((e) => seen.push(e));
  });

  it('accepts a slightly shaky finger as a tap', () => {
    g.down(at(100, 100, 0));
    g.move(at(106, 104, 0.05));
    g.up(at(107, 105, 0.1));
    expect(seen).toEqual([{ type: 'tap', x: 107, y: 105 }]);
  });

  it('reports a slow drag without a tap or a swipe', () => {
    g.down(at(100, 100, 0));
    g.move(at(150, 100, 0.5));
    g.up(at(200, 100, 1));
    expect(types()).toEqual(['dragStart', 'drag', 'drag', 'dragEnd']);
  });

  it('reports a fast flick as a swipe', () => {
    g.down(at(200, 100, 0));
    g.up(at(80, 110, 0.1));
    expect(seen.at(-1)).toEqual({ type: 'swipe', direction: 'left' });
  });

  it('fires a hold once and then no tap', () => {
    g.down(at(10, 10, 0));
    g.tick(0.2);
    g.tick(0.5);
    g.tick(0.9);
    g.up(at(10, 10, 1));
    expect(types()).toEqual(['hold']);
  });

  it('still drags after the finger rested first', () => {
    g.down(at(10, 10, 0));
    g.tick(0.6);
    g.move(at(60, 10, 0.7));
    g.up(at(60, 10, 1.7));
    expect(types()).toEqual(['hold', 'dragStart', 'drag', 'drag', 'dragEnd']);
  });

  it('ignores a second finger', () => {
    g.down(at(10, 10, 0, 1));
    g.down(at(300, 300, 0.01, 2));
    g.up(at(300, 300, 0.05, 2));
    expect(seen).toEqual([]);
    g.up(at(10, 10, 0.1, 1));
    expect(types()).toEqual(['tap']);
  });

  it('works again after the system cancels a touch', () => {
    g.down(at(10, 10, 0));
    g.cancel(1);
    g.down(at(20, 20, 1, 5));
    g.up(at(20, 20, 1.1, 5));
    expect(types()).toEqual(['tap']);
  });
});
