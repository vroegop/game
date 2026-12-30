import { Group } from 'three';
import { DOCK } from '../../core/home/sea';
import { Rng } from '../../core/rng';
import { bake, type Part } from '../engine/geometry';
import { palette } from '../palette';
import { block, shapes } from './block';

const { wood, woodEnd, post, sail } = palette;
/** Along the dock, in paces. */
export const PLANK = 0.52;
export const PLANKS = Math.floor(DOCK.length / PLANK);
/** Height of the planks: they slope up from the beach. */
export const plankHeight = (along: number) => DOCK.height * Math.min(1, Math.max(0, along / 2.5)) - 0.06;

/** One plank, across the dock. */
export function plank(): readonly Part[] {
  const g = new Group();
  block(g, shapes.box, {
    color: wood[0],
    ends: wood[2],
    at: [0, 0, 0],
    size: [DOCK.half * 2 + 0.2, 0.12, PLANK * 0.9],
  });
  return bake(g);
}
/** The posts, which stand there from the start: something was here before. +z runs into the sea. */
export function posts(): readonly Part[] {
  const g = new Group();
  const rng = new Rng(8);
  for (let along = 2.4; along <= DOCK.length; along += 2.6)
    for (const side of [-1, 1]) {
      const height = 2.5 + rng.range(-0.12, 0.2);
      block(g, shapes.cylinder, {
        color: post,
        ends: woodEnd,
        at: [side * (DOCK.half + 0.16), height / 2 - 1.55, along],
        size: [0.17, height, 0.17],
        turn: [rng.range(-0.05, 0.05), 0, rng.range(-0.05, 0.05)],
      });
    }
  return bake(g);
}
/** What makes it a harbor: beams, a lantern post, rope, and crates that wait for a ship. */
export function harbor(): readonly Part[] {
  const g = new Group();
  for (const side of [-1, 1])
    block(g, shapes.box, {
      color: post,
      at: [side * (DOCK.half - 0.1), DOCK.height - 0.24, DOCK.length / 2 + 1.1],
      size: [0.16, 0.2, DOCK.length - 2.4],
    });
  const crate = (x: number, z: number, size: number, turn: number, y: number = DOCK.height) => {
    const inner = new Group();
    inner.position.set(x, y, z);
    inner.rotation.y = turn;
    block(inner, shapes.box, { color: wood[2], at: [0, size / 2, 0], size: [size, size, size] });
    for (const k of [0.08, 0.92])
      block(inner, shapes.box, {
        color: post,
        at: [0, size * k, 0],
        size: [size * 1.08, size * 0.14, size * 1.08],
      });
    g.add(inner);
  };
  crate(-DOCK.half + 0.28, 4.4, 0.62, 0.15);
  crate(-DOCK.half + 0.26, 5.2, 0.5, -0.2);
  crate(-DOCK.half + 0.3, 4.5, 0.4, 0.5, DOCK.height + 0.62);
  block(g, shapes.cylinder, {
    color: sail.rope,
    at: [DOCK.half - 0.2, DOCK.height + 0.08, 10],
    size: [0.26, 0.16, 0.26],
  });
  // The lamp at the end shows the way home at night.
  const [x, z] = [DOCK.half + 0.16, DOCK.length - 0.25];
  block(g, shapes.cylinder, { color: post, ends: woodEnd, at: [x, 1.5, z], size: [0.11, 2.6, 0.11] });
  block(g, shapes.box, { color: post, at: [x - 0.25, 2.72, z], size: [0.75, 0.1, 0.1] });
  block(g, shapes.box, {
    color: palette.lighthouse.glass,
    at: [x - 0.52, 2.38, z],
    size: [0.26, 0.34, 0.26],
  });
  block(g, shapes.box, { color: post, at: [x - 0.52, 2.6, z], size: [0.36, 0.1, 0.36] });
  return bake(g);
}
/** Where the lamp hangs, seen from the start of the dock. */
export const LAMP = { along: DOCK.length - 0.25, right: DOCK.half - 0.36, height: 2.4 } as const;

/** The finished dock, for its picture. */
export function dock(): Part[] {
  const planks = new Group();
  for (let i = 0; i < PLANKS; i++) {
    const at = (i + 0.5) * PLANK;
    block(planks, shapes.box, {
      color: wood[i % 3]!,
      at: [0, plankHeight(at), at],
      size: [DOCK.half * 2 + 0.2, 0.12, PLANK * 0.9],
    });
  }
  return [...bake(planks), ...posts(), ...harbor()];
}
