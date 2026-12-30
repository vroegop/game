import { Group, TorusGeometry } from 'three';
import { bake, build } from '../engine/geometry';
import { palette } from '../palette';
import { block } from './block';

const loop = new TorusGeometry(1, 0.26, 6, 14);

/** A coil of string with a loose end. KayKit has none that lies on the ground. */
export function coil(): Group {
  const g = new Group();
  for (let i = 0; i < 4; i++)
    block(g, loop, {
      color: palette.string[i % 2]!,
      at: [i % 2 ? 0.02 : -0.02, 0.07 + i * 0.075, i % 2 ? -0.015 : 0.015],
      size: [0.25 - (i % 2) * 0.02, 0.25 - (i % 2) * 0.02, 0.2],
      turn: [Math.PI / 2, 0, i],
    });
  block(g, loop, {
    color: palette.string[1],
    at: [0.36, 0.05, 0.12],
    size: [0.13, 0.13, 0.17],
    turn: [Math.PI / 2, 0, 0],
  });
  return build(bake(g));
}
