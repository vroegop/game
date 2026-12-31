import { Group } from 'three';
import { bake, build, type Part } from '../engine/geometry';
import { palette } from '../palette';
import { block, shapes } from './block';

const FLAT = Math.PI / 2;

/** A standing loom, with half a cloth in it and a roll of what is done. */
export function loom(): readonly Part[] {
  const g = new Group();
  const { frame, dark, thread, cloth, stripes } = palette.loom;
  for (const side of [1, -1]) {
    const x = side * 0.72;
    block(g, shapes.box, { color: frame, at: [x, 0.95, -0.12], size: [0.16, 1.9, 0.18], worn: 0.04 });
    block(g, shapes.box, { color: dark, at: [x, 0.09, 0.05], size: [0.2, 0.18, 0.95], worn: 0.05 });
    block(g, shapes.box, {
      color: frame,
      at: [x, 0.36, 0.2],
      size: [0.12, 0.62, 0.13],
      turn: [-0.65, 0, 0],
      worn: 0.03,
    });
  }
  // The beams that hold the threads.
  for (const [y, thick, color] of [
    [1.78, 0.1, dark],
    [0.36, 0.13, cloth],
  ] as const)
    block(g, shapes.cylinder, {
      color,
      at: [0, y, -0.06],
      size: [thick, 1.62, thick],
      turn: [0, 0, FLAT],
    });
  for (let i = 0; i < 9; i++)
    block(g, shapes.box, {
      color: thread,
      at: [(i / 8 - 0.5) * 1.12, 1.35, -0.03],
      size: [0.035, 0.84, 0.03],
      worn: 0,
    });
  block(g, shapes.box, { color: cloth, at: [0, 0.7, -0.02], size: [1.22, 0.6, 0.07], worn: 0.02 });
  for (const [i, y] of [0.52, 0.66, 0.8].entries())
    block(g, shapes.box, {
      color: stripes[i % 2]!,
      at: [0, y, 0.005],
      size: [1.23, 0.06, 0.07],
      worn: 0.01,
    });
  // What presses the threads together, and the shuttle.
  block(g, shapes.box, { color: frame, at: [0, 1.1, 0.02], size: [1.52, 0.1, 0.13], worn: 0.03 });
  block(g, shapes.box, {
    color: stripes[1],
    at: [0.28, 1.0, 0.08],
    size: [0.32, 0.07, 0.1],
    turn: [0, 0, 0.1],
    worn: 0.03,
  });
  block(g, shapes.cylinder, {
    color: stripes[0],
    ends: cloth,
    at: [0.1, 0.13, 0.42],
    size: [0.13, 0.9, 0.13],
    turn: [0, 0.25, FLAT],
  });
  return bake(g);
}

/** Folded, with a ribbon around it. */
export function foldedCloth(): Group {
  const g = new Group();
  const { cloth, fold, stripes } = palette.loom;
  for (const [i, [y, turn]] of (
    [
      [0.1, 0],
      [0.27, 0.05],
      [0.44, -0.04],
    ] as const
  ).entries())
    block(g, shapes.box, {
      color: i % 2 ? fold : cloth,
      at: [0, y, 0],
      size: [0.95 - i * 0.03, 0.18, 0.68],
      turn: [0, turn, 0],
      worn: 0.08,
    });
  block(g, shapes.box, { color: stripes[0], at: [0, 0.27, 0], size: [0.15, 0.56, 0.72], worn: 0.05 });
  return build(bake(g));
}
