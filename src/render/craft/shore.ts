import { ConeGeometry, CylinderGeometry, Group, TorusGeometry } from 'three';
import { Rng } from '../../core/rng';
import { bake, type Part } from '../engine/geometry';
import type { Models } from '../engine/models';
import { palette } from '../palette';
import { block, shapes } from './block';
import { sheet, type Point } from './sheet';

const { wood, woodEnd, post, sail, hole, cross } = palette;

/** What is left of a small ship, half in the sand. The sea is at +z. */
export function wreckage(): readonly Part[] {
  const g = new Group();
  const rng = new Rng(3);
  const hull = new Group();
  // The keel with ribs, and only some of the planks that were on them.
  block(hull, shapes.box, { color: post, at: [0, 0.05, 0], size: [3.7, 0.24, 0.26] });
  const RIBS = 6;
  const wide = (i: number) => [0.62, 0.95, 1.12, 1.1, 0.86, 0.45][i]!;
  for (let i = 0; i < RIBS; i++)
    for (const side of [-1, 1]) {
      const w = wide(i);
      const x = -1.6 + i * 0.64;
      const broken = side > 0 && i > 3 ? 0.45 : 1;
      block(hull, shapes.box, {
        color: post,
        at: [x, 0.12 + 0.16 * w, side * w * 0.45],
        size: [0.15, 0.15, w * 0.95],
        turn: [-side * 0.4, 0, 0],
      });
      block(hull, shapes.box, {
        color: post,
        at: [x, 0.35 + 0.42 * broken, side * w * 0.93],
        size: [0.15, 0.95 * broken, 0.14],
        turn: [side * 0.12, 0, 0],
      });
    }
  for (const side of [-1, 1])
    for (let row = 0; row < 4; row++)
      for (let i = 0; i < RIBS - 1; i++) {
        if (side > 0 ? row + i > 4 || (row > 1 && i === 1) : row === 3 && i > 2) continue;
        const [a, b] = [wide(i), wide(i + 1)];
        const out = 0.62 + Math.min(row, 2) * 0.17;
        const at = (w: number) => side * (w * out + (row > 0 ? 0.06 : 0));
        const mesh = block(hull, shapes.box, {
          color: row === 3 ? sail.stripe : wood[(row + i) % 3]!,
          at: [-1.28 + i * 0.64, 0.24 + row * 0.27, (at(a) + at(b)) / 2],
          size: [0.74, 0.25, 0.08],
        });
        mesh.rotation.y = -Math.atan2(at(b) - at(a), 0.64);
        mesh.rotation.z = rng.range(-0.04, 0.04);
      }
  // The mast broke off, and its top hangs over the side with what is left of the sail.
  block(hull, shapes.cylinder, {
    color: post,
    ends: woodEnd,
    at: [0.1, 0.8, 0],
    size: [0.13, 1.5, 0.13],
    turn: [0, 0, -0.08],
  });
  hull.rotation.set(-0.3, 0.42, 0.13);
  hull.position.set(0, -0.12, 0);
  g.add(hull);
  block(g, shapes.cylinder, {
    color: post,
    ends: woodEnd,
    at: [1.1, 0.7, -0.55],
    size: [0.1, 2.9, 0.1],
    turn: [0.25, 0.3, 1.18],
  });
  const row = (k: number): Point[] =>
    Array.from({ length: 5 }, (_, i) => {
      const u = i / 4;
      return [
        0.35 + u * 1.75,
        Math.max(0.05, (1.02 - u * 0.62) * (1 - k * 0.98)) + 0.05 * Math.sin(u * 9 + k * 4),
        -0.62 - k * (0.95 + 0.25 * Math.sin(u * 5)),
      ];
    });
  const rag = [0, 1, 2, 3, 4].map((k) => row(k / 4));
  const colors = [sail.cloth, sail.stripe, sail.cloth, sail.stripe];
  block(g, sheet(rag, { twoSided: true, colors }), { color: sail.cloth, at: [0, 0, 0], size: [1, 1, 1] });
  // Loose planks and a rope.
  for (let i = 0; i < 6; i++)
    block(g, shapes.box, {
      color: rng.pick(wood),
      at: [rng.range(-2.6, 2.4), 0.06, rng.range(-1.7, 0.4)],
      size: [rng.range(0.7, 1.5), 0.08, 0.24],
      turn: [rng.range(-0.05, 0.05), rng.range(0, 3), rng.range(-0.06, 0.06)],
    });
  block(g, new TorusGeometry(0.26, 0.07, 5, 10), {
    color: sail.rope,
    at: [-1.8, 0.08, -0.9],
    size: [1, 1, 1],
    turn: [Math.PI / 2, 0, 0],
  });
  return bake(g);
}

/** The chest and its lid. The lid turns around the edge at its back. */
export function trunk(models: Models, size: number) {
  const body = new Group().add(models.make('trunk'));
  const lid = new Group().add(models.make('trunkLid'));
  lid.position.set(0, 0.5, -0.765);
  body.add(lid);
  body.scale.setScalar(size);
  return { body, lid };
}
/** How far a lid is turned back when it is open. */
export const LID_OPEN = -1.9;

/** The cross that marks a buried treasure: two stripes of paint, with stones around it. */
export function crossMark(): readonly Part[] {
  const g = new Group();
  for (const turn of [Math.PI / 4 + 0.08, -Math.PI / 4]) {
    const stripe = new Group();
    stripe.rotation.y = turn;
    for (let i = 0; i < 5; i++)
      block(stripe, shapes.box, {
        color: cross,
        at: [(i - 2) * 0.32, 0.03 + (turn > 0 ? 0.012 : 0), Math.sin(i * 2.1) * 0.03],
        size: [0.35, 0.05, 0.25 + Math.sin(i * 1.7 + turn) * 0.04],
        turn: [0, Math.sin(i * 3) * 0.08, 0],
      });
    g.add(stripe);
  }
  return bake(g);
}
/** A hole with a ring of earth around it, one pace wide. */
export function pit(): readonly Part[] {
  const g = new Group();
  const rng = new Rng(9);
  block(g, new CylinderGeometry(1, 1, 1, 12), { color: hole[0], at: [0, 0.03, 0], size: [0.62, 0.05, 0.62] });
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2;
    const s = rng.range(0.17, 0.3);
    block(g, shapes.lump, {
      color: hole[1 + (i % 2)]!,
      at: [Math.cos(a) * 0.74, 0.05, Math.sin(a) * 0.74],
      size: [s, s * 0.7, s],
      turn: [0, a, 0],
    });
  }
  // What came out of it lies on one side.
  block(g, new ConeGeometry(1, 1, 9), { color: hole[2], at: [-0.95, 0.24, -0.75], size: [0.62, 0.5, 0.55] });
  return bake(g);
}
