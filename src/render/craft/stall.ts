import { Group } from 'three';
import { bake, type Part } from '../engine/geometry';
import type { Models } from '../engine/models';
import { palette } from '../palette';
import { block, shapes } from './block';
import { sheet, type Point } from './sailboat';

const { post, wood, trader } = palette;
/** Half the width of the stall. */
const HALF = 1.35;
const STRIPES = 7;
/** The awning, from the back to the front: how far, and how high. */
const AWNING = [
  [-0.75, 2.72],
  [0.1, 2.56],
  [0.85, 2.25],
  [0.92, 1.98],
] as const;
/** Where its lantern hangs. */
export const STALL_LAMP = [-HALF + 0.12, 1.75, 0.95] as const;

/** The market stall of the trader: a counter under a striped awning, with goods all around. Customers stand at +z. */
/** Few kinds of models: every other texture would be a draw call. */
export function stall(models: Models): readonly Part[] {
  const g = new Group();
  for (const side of [-1, 1]) {
    const x = side * (HALF - 0.08);
    block(g, shapes.cylinder, { color: post, at: [x, 1.32, -0.68], size: [0.07, 2.64, 0.07] });
    block(g, shapes.cylinder, { color: post, at: [x, 1.12, 0.72], size: [0.07, 2.24, 0.07] });
  }
  block(g, shapes.box, { color: post, at: [0, 2.2, 0.76], size: [HALF * 2, 0.08, 0.08] });
  const whole = { at: [0, 0, 0], size: [1, 1, 1] } as const;
  for (let i = 0; i < STRIPES; i++) {
    const [left, right] = [i, i + 1].map((k) => -HALF - 0.12 + (k / STRIPES) * (HALF * 2 + 0.24));
    const color = trader.awning[i % 2]!;
    const rows: Point[][] = AWNING.map(([z, y]) => [
      [left!, y, z],
      [right!, y, z],
    ]);
    block(g, sheet(rows, true), { color, ...whole });
    // Every stripe ends in a round flap.
    const [z, y] = AWNING.at(-1)!;
    block(g, shapes.cylinder, {
      color,
      at: [(left! + right!) / 2, y, z],
      size: [(right! - left!) / 2, 0.03, 0.17],
      turn: [Math.PI / 2, 0, 0],
    });
  }
  // The counter, with a cloth over its middle.
  for (let i = 0; i < 6; i++)
    block(g, shapes.box, {
      color: wood[i % 3]!,
      at: [-HALF + 0.24 + i * ((HALF * 2 - 0.48) / 5), 0.42, 0.42],
      size: [0.44, 0.84, 0.12],
    });
  block(g, shapes.box, { color: trader.counter, at: [0, 0.89, 0.2], size: [HALF * 2, 0.1, 0.72] });
  block(g, shapes.box, { color: trader.cloth, at: [0.1, 0.72, 0.5], size: [0.86, 0.5, 0.05] });
  block(g, shapes.box, { color: trader.cloth, at: [0.1, 0.95, 0.2], size: [0.86, 0.03, 0.7] });
  // The lantern that calls customers in the evening.
  const [lx, ly, lz] = STALL_LAMP;
  block(g, shapes.box, { color: post, at: [lx, ly + 0.2, lz], size: [0.22, 0.06, 0.22] });
  block(g, shapes.box, { color: palette.lighthouse.glass, at: [lx, ly, lz], size: [0.16, 0.28, 0.16] });
  block(g, shapes.box, { color: post, at: [lx, ly - 0.17, lz], size: [0.2, 0.05, 0.2] });

  const put = (id: Parameters<Models['make']>[0], at: Point, size: number, turn = 0) => {
    const thing = models.make(id, size);
    thing.position.set(...at);
    thing.rotation.y = turn;
    g.add(thing);
  };
  put('textiles', [-1.9, 0, -0.55], 0.6, 0.3);
  put('barrel', [2, 0, -0.15], 0.42);
  put('crate', [1.95, 0, 0.75], 0.62, 0.35);
  put('plush', [-0.8, 0.94, 0.2], 0.62, 0.2);
  put('beacon', [0.98, 0.94, 0.15], 0.17, 0.3);
  return bake(g);
}
