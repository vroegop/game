import { Group } from 'three';
import { palette } from '../palette';
import { block, shapes } from './block';
import { square, type Sail } from './sails';

/** Height of the top of the logs in the model. */
export const RAFT_TOP = 0.42;
const { wood, woodEnd, post, sail, binding } = palette;

/** Logs tied together, with a mast behind the hero. The front points to +z. */
export function raft(): { hull: Group; sails: Sail[] } {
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
  // The mast.
  block(g, shapes.cylinder, { color: post, ends: woodEnd, at: [0, 1.95, -1], size: [0.1, 3.5, 0.1] });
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
  const sails = [square(sail, { at: [0, 3.45, -1], wide: 2.6, drop: 1.75, wood: wood[1], most: 0.95 })];
  return { hull: g, sails };
}
