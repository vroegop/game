import { Group, TorusGeometry } from 'three';
import { bake, build, type Part } from '../engine/geometry';
import { palette } from '../palette';
import { block, shapes, smooth } from './block';

const { string, barns } = palette;
const THICK = 0.035;

/** A rope in a coil, with its loop ready to throw. */
export function lasso(): Group {
  const g = new Group();
  const ring = (r: number, y: number, x: number, z: number, lean: number, color: string, thick = 0.05) =>
    block(g, smooth(new TorusGeometry(r, thick, 6, 22)), {
      color,
      at: [x, y, z],
      size: [1, 1, 1],
      turn: [Math.PI / 2 + lean, lean * 0.6, 0],
      fade: 0.05,
    });
  for (let i = 0; i < 5; i++)
    ring(0.3 + (i % 2) * 0.022, 0.05 + i * 0.075, (i % 3) * 0.012, 0, (i - 2) * 0.03, string[i % 2]!);
  // The loop stands up behind the coil.
  block(g, smooth(new TorusGeometry(0.36, 0.046, 6, 24)), {
    color: string[0],
    at: [0.06, 0.74, -0.12],
    size: [1.12, 0.92, 1],
    turn: [-0.28, 0.25, 0],
    fade: 0.05,
  });
  block(g, shapes.box, {
    color: barns.leg,
    at: [-0.02, 0.41, -0.02],
    size: [0.15, 0.13, 0.15],
    turn: [0, 0.3, 0.1],
    worn: 0.03,
  });
  return build(bake(g));
}
/** The loop that flies, and that lies around a neck. One pace wide. */
export function loop(): readonly Part[] {
  const g = new Group();
  block(g, smooth(new TorusGeometry(0.5, THICK, 5, 18)), {
    color: string[0],
    at: [0, 0, 0],
    size: [1, 1, 1],
    turn: [Math.PI / 2, 0, 0],
    fade: 0.05,
  });
  return bake(g);
}
