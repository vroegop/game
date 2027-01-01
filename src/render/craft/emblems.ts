import { type BufferGeometry, Group, TorusGeometry } from 'three';
import type { CapeId } from '../../core/data';
import { palette } from '../palette';
import { block, shapes, smooth } from './block';

type Pair = readonly [number, number];
/** How thick a sign is, and how far its parts stand in front of each other. */
const THICK = 0.09;
const arc = (turn: number) => smooth(new TorusGeometry(1, 0.13, 5, 14, turn));
const bowed = arc(Math.PI * 0.95);
const whole = smooth(new TorusGeometry(1, 0.12, 5, 18));

/** Draws with flat blocks on a square of one by one pace, with its middle at 0. */
class Pen {
  readonly group = new Group();
  private readonly of: readonly [string, string, string];

  constructor(of: readonly [string, string, string]) {
    this.of = of;
  }
  /** `shade` is 0 for the sign itself, 1 for its darker parts and 2 for its light ones. */
  put(
    shape: BufferGeometry,
    [x, y]: Pair,
    [wide, high]: Pair,
    { turn = 0, shade = 0, front = 0 }: { turn?: number; shade?: 0 | 1 | 2; front?: number } = {},
  ): this {
    block(this.group, shape, {
      color: this.of[shade],
      at: [x, y, front * THICK * 0.6],
      size: [wide, high, THICK],
      turn: [0, 0, turn],
      fade: 0.05,
    });
    return this;
  }
  bar(at: Pair, size: Pair, look: Parameters<Pen['put']>[3] = {}): this {
    return this.put(shapes.box, at, size, look);
  }
  dot(at: Pair, size: Pair, look: Parameters<Pen['put']>[3] = {}): this {
    return this.put(shapes.ball, at, size, look);
  }
  tip(at: Pair, size: Pair, look: Parameters<Pen['put']>[3] = {}): this {
    return this.put(shapes.cone, at, size, look);
  }
}

const SIGNS: Record<CapeId, (pen: Pen) => void> = {
  woodcutting: (pen) =>
    pen
      .bar([-0.02, -0.05], [0.11, 0.9], { turn: -0.6, shade: 1 })
      .bar([0.2, 0.2], [0.26, 0.3], { turn: -0.6, front: 1 })
      .bar([0.32, 0.1], [0.14, 0.44], { turn: -0.6, front: 1, shade: 2 }),
  mining: (pen) =>
    pen
      .bar([-0.04, -0.08], [0.11, 0.86], { turn: -0.7, shade: 1 })
      .put(bowed, [-0.06, -0.06], [0.42, 0.42], { turn: -0.7, front: 1 })
      .bar([0.21, 0.25], [0.18, 0.18], { turn: -0.7, front: 2, shade: 2 }),
  smelting: (pen) =>
    pen
      .dot([0, -0.16], [0.32, 0.3])
      .tip([0.02, 0.2], [0.27, 0.62])
      .tip([-0.22, 0.02], [0.13, 0.42], { turn: 0.25 })
      .dot([0, -0.2], [0.17, 0.19], { shade: 2, front: 1 })
      .tip([0.02, 0], [0.13, 0.34], { shade: 2, front: 1 }),
  smithing: (pen) =>
    pen
      .bar([0.06, 0.16], [0.62, 0.22])
      .tip([-0.34, 0.17], [0.1, 0.3], { turn: Math.PI / 2 })
      .bar([0.04, -0.06], [0.26, 0.28], { shade: 1 })
      .bar([0.04, -0.28], [0.56, 0.16])
      .bar([0.06, 0.25], [0.62, 0.06], { shade: 2, front: 1 }),
  building: (pen) =>
    pen
      .bar([0, -0.16], [0.56, 0.44])
      .bar([-0.2, 0.18], [0.6, 0.15], { turn: 0.72, shade: 1, front: 1 })
      .bar([0.2, 0.18], [0.6, 0.15], { turn: -0.72, shade: 1, front: 1 })
      .bar([0, 0.1], [0.34, 0.24])
      .bar([0, -0.24], [0.18, 0.28], { shade: 1, front: 1 }),
  farming: (pen) => {
    pen.bar([0, -0.2], [0.06, 0.6], { shade: 1 }).dot([0, 0.38], [0.085, 0.15], { shade: 2 });
    for (const [i, y] of [0.22, 0.05, -0.12].entries())
      for (const side of [1, -1])
        pen.dot([side * 0.14, y], [0.085, 0.16], { turn: -side * 0.6, shade: i % 2 ? 2 : 0, front: 1 });
  },
  fishing: (pen) =>
    pen
      .dot([-0.08, 0], [0.34, 0.21])
      .tip([0.3, 0], [0.2, 0.28], { turn: Math.PI / 2 })
      .tip([0, 0.2], [0.13, 0.16], { shade: 1 })
      .dot([-0.27, 0.05], [0.05, 0.05], { shade: 1, front: 2 })
      .put(bowed, [-0.24, 0], [0.14, 0.14], { turn: -Math.PI / 2 - 0.05, shade: 2, front: 1 }),
  hunting: (pen) => {
    pen
      .tip([0, -0.22], [0.13, 0.36], { turn: Math.PI })
      .dot([0, -0.1], [0.15, 0.17])
      .dot([0, -0.35], [0.065, 0.05], { shade: 1, front: 1 });
    for (const side of [1, -1])
      pen
        .dot([side * 0.2, -0.02], [0.11, 0.05], { turn: side * 0.35, shade: 1 })
        .dot([side * 0.07, -0.1], [0.025, 0.03], { shade: 1, front: 2 })
        .bar([side * 0.14, 0.14], [0.065, 0.3], { turn: -side * 0.75, shade: 2 })
        .bar([side * 0.28, 0.3], [0.06, 0.32], { turn: side * 0.12, shade: 2 })
        .bar([side * 0.14, 0.27], [0.05, 0.24], { turn: side * 0.1, shade: 2 })
        .bar([side * 0.36, 0.22], [0.05, 0.2], { turn: -side * 0.9, shade: 2 });
  },
  cooking: (pen) =>
    pen
      .bar([0, -0.14], [0.62, 0.42])
      .bar([0, 0.1], [0.74, 0.1], { shade: 2, front: 1 })
      .bar([0, 0.2], [0.46, 0.1], { shade: 1 })
      .dot([0, 0.3], [0.08, 0.08], { shade: 2 })
      .bar([-0.38, -0.06], [0.12, 0.1], { shade: 1 })
      .bar([0.38, -0.06], [0.12, 0.1], { shade: 1 }),
  carrying: (pen) => {
    pen.bar([0, 0], [0.9, 0.1], { shade: 1 });
    for (const side of [1, -1])
      pen
        .bar([side * 0.27, 0], [0.13, 0.62], { front: 1 })
        .bar([side * 0.4, 0], [0.1, 0.4], { shade: 2, front: 1 });
  },
  crafting: (pen) =>
    pen
      .bar([-0.12, 0.3], [0.5, 0.13], { shade: 1 })
      .bar([-0.12, -0.3], [0.5, 0.13], { shade: 1 })
      .bar([-0.12, 0], [0.38, 0.5])
      .bar([-0.12, 0.1], [0.4, 0.06], { shade: 2, front: 1, turn: 0.12 })
      .bar([-0.12, -0.1], [0.4, 0.06], { shade: 2, front: 1, turn: 0.12 })
      .bar([0.32, 0], [0.06, 0.8], { turn: -0.2, shade: 2, front: 2 }),
  combat: (pen) =>
    pen
      .dot([-0.17, 0.13], [0.23, 0.21])
      .dot([0.17, 0.13], [0.23, 0.21])
      .tip([0, -0.13], [0.385, 0.52], { turn: Math.PI })
      .dot([-0.2, 0.2], [0.07, 0.06], { shade: 2, front: 1 }),
  swords: (pen) =>
    pen
      .bar([0, 0.1], [0.16, 0.6], { shade: 2 })
      .tip([0, 0.47], [0.08, 0.16], { shade: 2 })
      .bar([0, -0.22], [0.5, 0.1], { front: 1 })
      .bar([0, -0.34], [0.1, 0.2], { shade: 1 })
      .dot([0, -0.46], [0.08, 0.08]),
  archery: (pen) =>
    pen
      .put(bowed, [-0.02, 0], [0.42, 0.42], { turn: -Math.PI / 2 - 0.05 })
      .bar([-0.02, 0], [0.035, 0.82], { shade: 2 })
      .bar([0.02, 0], [0.8, 0.06], { shade: 1, front: 1 })
      .tip([0.43, 0], [0.1, 0.18], { turn: -Math.PI / 2, shade: 2, front: 1 })
      .bar([-0.35, 0], [0.16, 0.16], { turn: Math.PI / 4, shade: 2, front: 1 }),
  magic: (pen) => {
    for (const k of [0, 1, 2, 3])
      pen.tip([Math.sin(k * 1.5708) * 0.19, Math.cos(k * 1.5708) * 0.19], [0.12, 0.44], {
        turn: -k * 1.5708,
      });
    pen
      .dot([0, 0], [0.15, 0.15], { shade: 2, front: 1 })
      .dot([0.3, 0.3], [0.07, 0.07], { shade: 2 })
      .dot([-0.31, -0.28], [0.055, 0.055], { shade: 2 });
  },
  collector: (pen) => {
    pen.bar([0, -0.02], [0.84, 0.56], { shade: 1 });
    for (const side of [1, -1])
      pen
        .bar([side * 0.2, 0.02], [0.38, 0.52], { front: 1, turn: side * 0.06, shade: 2 })
        .bar([side * 0.2, 0.13], [0.24, 0.05], { front: 2, turn: side * 0.06, shade: 1 })
        .bar([side * 0.2, 0], [0.24, 0.05], { front: 2, turn: side * 0.06, shade: 1 });
  },
  keeper: (pen) =>
    pen
      .put(whole, [0, 0], [0.44, 0.44], { shade: 1 })
      .dot([0, -0.1], [0.22, 0.2])
      .tip([0.01, 0.15], [0.18, 0.44])
      .tip([-0.15, 0.03], [0.09, 0.3], { turn: 0.25 })
      .dot([0, -0.13], [0.11, 0.12], { shade: 2, front: 1 })
      .tip([0.01, 0], [0.08, 0.2], { shade: 2, front: 1 }),
};

/** The sign of a skill as relief, about one pace high. It looks to the front. */
export function emblem(id: CapeId): Group {
  const pen = new Pen(palette.capes[id].sign);
  SIGNS[id](pen);
  return pen.group;
}
