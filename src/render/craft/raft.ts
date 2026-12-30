import { BoxGeometry, Group } from 'three';
import { bake, type Part } from '../engine/geometry';
import { palette } from '../palette';
import { block, shapes } from './block';

/** Height of the top of the logs in the model. */
export const RAFT_TOP = 0.42;
const { wood, woodEnd, post, sail, binding } = palette;

/** Logs tied together, with a mast behind the hero. The front points to +z. */
export function raft(): readonly Part[] {
  const g = new Group();
  const widths = [-1.28, -0.77, -0.26, 0.26, 0.77, 1.28];
  widths.forEach((x, i) => {
    const length = 4.1 + [0, 0.5, 0.25, 0.4, 0.15, 0.55][i]!;
    block(g, shapes.cylinder, {
      color: wood[i % 3]!,
      ends: woodEnd,
      at: [x, 0.17, i % 2 ? 0.08 : -0.06],
      size: [0.27, length, 0.27],
      turn: [Math.PI / 2, 0, 0],
    });
    for (const z of [-1.35, 1.35])
      block(g, shapes.box, { color: binding, at: [x, 0.31, z], size: [0.34, 0.3, 0.1] });
  });
  for (const z of [-1.35, 1.35])
    block(g, shapes.cylinder, {
      color: post,
      ends: woodEnd,
      at: [0, 0.44, z],
      size: [0.1, 3, 0.1],
      turn: [0, 0, Math.PI / 2],
    });
  // Mast, yard and sail.
  block(g, shapes.cylinder, { color: post, ends: woodEnd, at: [0, 1.95, -1], size: [0.1, 3.5, 0.1] });
  for (const [y, half] of [
    [3.35, 1.3],
    [1.5, 1.15],
  ] as const)
    block(g, shapes.cylinder, {
      color: wood[1],
      ends: woodEnd,
      at: [0, y, -0.9],
      size: [0.06, half * 2, 0.06],
      turn: [0, 0, Math.PI / 2],
    });
  const cloth = (from: number, to: number, color: string) => {
    const shape = new BoxGeometry(1, 1, 1, 6, 3);
    const p = shape.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const [x, y] = [p.getX(i), from + (p.getY(i) + 0.5) * (to - from)];
      // The wind blows it out in the middle.
      const swell = Math.cos(x * Math.PI) * Math.sin(((y - 1.5) / 1.85) * Math.PI) * 0.5;
      p.setXYZ(i, x * (2.6 - (3.35 - y) * 0.16), y, -0.84 + swell + p.getZ(i) * 0.05);
    }
    shape.computeVertexNormals();
    block(g, shape, { color, at: [0, 0, 0], size: [1, 1, 1] });
  };
  cloth(1.5, 2.05, sail.cloth);
  cloth(2.05, 2.55, sail.stripe);
  cloth(2.55, 3.35, sail.cloth);
  block(g, shapes.box, { color: sail.stripe, at: [0.25, 3.62, -1], size: [0.46, 0.22, 0.03] });
  // A small chest of supplies and a coil of rope.
  block(g, shapes.box, {
    color: wood[2],
    at: [-0.95, 0.64, -1.2],
    size: [0.6, 0.45, 0.5],
    turn: [0, 0.2, 0],
  });
  block(g, shapes.box, { color: post, at: [-0.95, 0.88, -1.2], size: [0.66, 0.08, 0.56], turn: [0, 0.2, 0] });
  block(g, shapes.cylinder, { color: sail.rope, at: [1, 0.5, -1.05], size: [0.28, 0.16, 0.28] });
  return bake(g);
}
