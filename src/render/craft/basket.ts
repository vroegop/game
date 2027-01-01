import { Group, LatheGeometry, TorusGeometry, Vector2 } from 'three';
import type { GoodId } from '../../core/data';
import { bake, type Part } from '../engine/geometry';
import type { Models } from '../engine/models';
import { palette } from '../palette';
import { block, shapes, smooth } from './block';
import { goods } from './goods';

/** How high the handle arches over the edge, and how high the hand is over the foot. */
export const BASKET = { handle: 0.34, hand: 0.62 };
const HIGH = 0.3;
/** How far the sides lean out, from the foot to the edge. */
const radiusAt = (y: number) => 0.24 + 0.1 * Math.sqrt(y / HIGH);
const TUB = smooth(
  new LatheGeometry(
    [
      [0, 0],
      ...[0, 0.25, 0.5, 0.75, 1].map((k) => [radiusAt(k * HIGH), k * HIGH] as const),
      [radiusAt(HIGH) - 0.04, HIGH],
      [0.2, HIGH * 0.45],
      [0, HIGH * 0.45],
    ].map(([r, y]) => new Vector2(r, y)),
    18,
  ),
);
/** Rods in every band. Those of the next band lie between them. */
const RODS = 11;

/** Where things lie in it, and how large they are there. */
const HEAP: Partial<Record<GoodId, { size: number; n: number }>> = {
  egg: { size: 0.62, n: 1 },
  milk: { size: 0.5, n: 2 },
  pumpkin: { size: 0.55, n: 1 },
};
const AMONG = [
  [-0.11, 0.05],
  [0.12, 0.08],
  [0, -0.13],
] as const;

/** Shorn wool, before anybody made thread of it: a fluffy heap of tufts, in rings that get smaller to the top. */
const FLEECE = [
  { n: 7, out: 0.19, y: 0.95, r: 0.095 },
  { n: 5, out: 0.11, y: 1.25, r: 0.1 },
  { n: 1, out: 0.01, y: 1.5, r: 0.1 },
] as const;

/** A woven basket with an arched handle, and something in it. Its foot is at the ground. */
export function basket(models: Models, good: GoodId | null = null): readonly Part[] {
  const g = new Group();
  const { weave, rod, rim } = palette.basket;
  block(g, TUB, { color: weave, at: [0, 0, 0], size: [1, 1, 1], fade: 0.3 });
  for (let row = 0; row < 3; row++) {
    const y = HIGH * (0.2 + row * 0.27);
    for (let i = 0; i < RODS; i++) {
      const angle = ((i + (row % 2) / 2) / RODS) * Math.PI * 2;
      const r = radiusAt(y) + 0.004;
      block(g, shapes.box, {
        color: rod,
        at: [Math.sin(angle) * r, y, Math.cos(angle) * r],
        size: [0.125, 0.066, 0.05],
        turn: [0, angle, 0],
        worn: 0.016,
      });
    }
  }
  const edge = smooth(new TorusGeometry(radiusAt(HIGH) - 0.01, 0.036, 6, 20));
  block(g, edge, { color: rim, at: [0, HIGH, 0], size: [1, 1, 1], turn: [Math.PI / 2, 0, 0] });
  const handle = smooth(new TorusGeometry(radiusAt(HIGH) - 0.01, 0.032, 6, 16, Math.PI));
  block(g, handle, { color: rim, at: [0, HIGH, 0], size: [1, BASKET.handle / radiusAt(HIGH), 1] });
  if (good === 'wool')
    for (const { n, out, y, r } of FLEECE)
      for (let i = 0; i < n; i++) {
        const angle = (i / n) * Math.PI * 2 + y;
        const wide = r * (1 + 0.12 * Math.sin(i * 2.4));
        block(g, shapes.ball, {
          color: palette.wool.ball,
          at: [Math.sin(angle) * out, HIGH * y + 0.02 * Math.cos(i * 1.9), Math.cos(angle) * out],
          size: [wide, r, wide],
        });
      }
  else if (good) {
    const { size, n } = HEAP[good] ?? { size: 0.42, n: 3 };
    for (let i = 0; i < n; i++) {
      const thing = goods(models, good);
      const [x, z] = n === 1 ? [0, 0] : AMONG[i]!;
      thing.scale.multiplyScalar(size);
      thing.position.set(x, HIGH * 0.5 + i * 0.02, z);
      thing.rotation.y = i * 2.1;
      g.add(thing);
    }
  }
  return bake(g);
}
