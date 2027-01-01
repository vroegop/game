import { BoxGeometry, Group } from 'three';
import type { StoneId } from '../../core/data';
import { bake, type Part } from '../engine/geometry';
import { palette } from '../palette';
import { block, faceted, shapes } from './block';
import { addStone } from './stones';

/** How high the heap in the cart is, from nothing to over the edge. */
export type CartFill = 0 | 1 | 2 | 3;

/** Wider at the top than at the foot. */
const tub = (() => {
  const box = new BoxGeometry(1, 1, 1);
  const position = box.getAttribute('position');
  for (let i = 0; i < position.count; i++)
    if (position.getY(i) < 0) position.setXYZ(i, position.getX(i) * 0.74, -0.5, position.getZ(i) * 0.8);
  return faceted(box);
})();
const PIECES = [
  [-0.22, 0, -0.3, 0.29],
  [0.2, 0, 0.28, 0.3],
  [0, 0.05, 0.02, 0.33],
  [-0.24, 0, 0.34, 0.29],
  [0.24, 0, -0.34, 0.3],
  [0.02, 0.26, -0.2, 0.26],
  [-0.03, 0.24, 0.24, 0.27],
] as const;

/** A cart on the rails of a mine, which run along z. `shines` are the stones that lie on top. */
export function mineCart(fill: CartFill, shines: readonly StoneId[] = []): readonly Part[] {
  const g = new Group();
  const { wood } = palette;
  const { iron, dark, rim } = palette.mineCart;
  const long = 1.5;
  block(g, tub, { color: wood[1], at: [0, 0.74, 0], size: [1.1, 0.72, long], fade: 0.22 });
  // Planks are only lines on the sides, and iron holds them together.
  for (const z of [-long / 2, long / 2])
    for (const x of [-0.5, 0.5])
      block(g, shapes.box, {
        color: iron,
        at: [x * 0.96, 0.75, z * 0.94],
        size: [0.13, 0.78, 0.13],
        turn: [(z > 0 ? 1 : -1) * 0.1, 0, (x > 0 ? -1 : 1) * 0.18],
      });
  for (const [x, z, w, l] of [
    [0, -long / 2, 1.22, 0.12],
    [0, long / 2, 1.22, 0.12],
    [-0.55, 0, 0.12, long],
    [0.55, 0, 0.12, long],
  ] as const)
    block(g, shapes.box, { color: rim, at: [x, 1.1, z], size: [w, 0.11, l] });
  block(g, shapes.box, { color: dark, at: [0, 0.34, 0], size: [0.72, 0.12, long * 0.92] });
  for (const x of [-0.42, 0.42])
    for (const z of [-0.45, 0.45]) {
      const turn = [0, 0, Math.PI / 2] as const;
      block(g, shapes.cylinder, { color: iron, at: [x, 0.25, z], size: [0.24, 0.12, 0.24], turn });
      block(g, shapes.cylinder, { color: dark, at: [x * 1.16, 0.25, z], size: [0.09, 0.08, 0.09], turn });
    }
  // Without a load one looks into it.
  const top = [1, 1.02, 1.05, 1.12][fill]!;
  block(g, shapes.box, {
    color: dark,
    at: [0, 1.115, 0],
    size: [0.98, 0.02, long - 0.12],
    worn: 0,
    fade: 0,
  });
  if (fill) {
    const { stone, ore } = palette.mineCart;
    PIECES.slice(0, fill === 1 ? 3 : fill === 2 ? 5 : 7).forEach(([x, y, z, size], i) =>
      block(g, shapes.lump, {
        color: i % 3 === 2 ? ore : stone[i % 2]!,
        at: [x, top + y + 0.06, z],
        size: [size, size * 0.85, size],
        turn: [i, i * 2, 0],
      }),
    );
  }
  shines
    .slice(0, 3)
    .forEach((id, i) =>
      addStone(g, id, [[-0.2, 0.24, 0][i]!, top + 0.36, [0.12, 0.1, -0.3][i]!], 0.17, [-0.9, i * 0.9, 0.2]),
    );
  return bake(g);
}

/** The wheel over the shaft and the bucket that hangs from it, for its picture. */
export function mineLift(): readonly Part[] {
  const g = new Group();
  const { wood } = palette;
  const { iron, dark, rim } = palette.mineCart;
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      block(g, shapes.box, {
        color: wood[0],
        at: [x * 0.62, 1.05, z * 0.3],
        size: [0.17, 2.2, 0.17],
        turn: [-z * 0.14, 0, x * 0.16],
      });
  block(g, shapes.box, { color: wood[1], at: [0, 2.12, 0], size: [1.25, 0.18, 0.46] });
  block(g, shapes.box, { color: wood[1], at: [0, 0.08, 0], size: [1.9, 0.16, 1.1] });
  // The wheel stands in front of the beam, so its rim shows.
  const flat = [Math.PI / 2, 0, 0] as const;
  block(g, shapes.cylinder, { color: iron, at: [0, 2.1, 0.34], size: [1.02, 0.16, 1.02], turn: flat });
  block(g, shapes.cylinder, { color: wood[1], at: [0, 2.1, 0.4], size: [0.8, 0.14, 0.8], turn: flat });
  block(g, shapes.cylinder, { color: rim, at: [0, 2.1, 0.46], size: [0.24, 0.16, 0.24], turn: flat });
  block(g, shapes.cylinder, { color: dark, at: [0, 1.2, 0.34], size: [0.07, 0.9, 0.07] });
  block(g, shapes.cylinder, { color: wood[1], at: [0, 0.58, 0.34], size: [0.58, 0.56, 0.58] });
  for (const y of [0.42, 0.76])
    block(g, shapes.cylinder, { color: iron, at: [0, y, 0.34], size: [0.63, 0.09, 0.63] });
  return bake(g);
}
