import { CylinderGeometry, ExtrudeGeometry, Group, Shape, Vector2 } from 'three';
import type { SpellId } from '../../core/data';
import { bake, build, type Part } from '../engine/geometry';
import { palette } from '../palette';
import { block, faceted, shapes, smooth } from './block';

const drop = smooth(new CylinderGeometry(0.12, 1, 1, 9).translate(0, 0.5, 0));
const shard = faceted(new CylinderGeometry(0, 1, 1, 6));

/** A flame of three drops, one in the other. */
function fire(g: Group): void {
  const [outer, middle, inner] = palette.spells.fire;
  for (const [color, size, x, z] of [
    [outer, 1, 0, 0],
    [middle, 0.7, 0.03, 0.16],
    [inner, 0.42, 0.02, 0.3],
  ] as const) {
    block(g, shapes.ball, {
      color,
      at: [x, 0.36 * size, z],
      size: [0.36 * size, 0.36 * size, 0.33 * size],
      fade: 0,
    });
    block(g, drop, {
      color,
      at: [x, 0.42 * size, z],
      size: [0.345 * size, 0.78 * size, 0.31 * size],
      turn: [0, 0, -0.12],
      fade: 0,
    });
  }
  block(g, drop, {
    color: outer,
    at: [-0.24, 0.34, 0],
    size: [0.15, 0.46, 0.14],
    turn: [0, 0, 0.34],
    fade: 0,
  });
}
/** A star of six shards. */
function ice(g: Group): void {
  const [deep, light] = palette.spells.ice;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const long = i % 3 ? 0.5 : 0.62;
    block(g, shard, {
      color: i % 2 ? deep : light,
      at: [Math.sin(a) * long * 0.62, 0.62 + Math.cos(a) * long * 0.62, 0],
      size: [0.13, long, 0.13],
      turn: [0, 0, -a],
      fade: 0.1,
    });
  }
  block(g, shapes.lump, { color: light, at: [0, 0.62, 0.03], size: [0.18, 0.18, 0.16], fade: 0.1 });
}
/** The outline of a bolt, `wide` around its middle. */
const BOLT = [
  [0.16, 1.24],
  [-0.3, 0.56],
  [-0.05, 0.56],
  [-0.18, 0],
  [0.32, 0.74],
  [0.06, 0.74],
  [0.36, 1.24],
] as const;
function bolt(edge: number): ExtrudeGeometry {
  const shape = new Shape(BOLT.map(([x, y]) => new Vector2(x, y)));
  const depth = 0.12 - edge * 0.6;
  return new ExtrudeGeometry(shape, {
    depth,
    bevelSize: 0.015 + edge,
    bevelThickness: 0.025,
    bevelSegments: 1,
  }).translate(0, 0, -depth / 2);
}
const [inner, rim] = [bolt(0), bolt(0.075)];
function lightning(g: Group): void {
  const [deep, light] = palette.spells.lightning;
  block(g, rim, { color: deep, at: [0, 0.02, 0], size: [1, 1, 1], fade: 0 });
  block(g, inner, { color: light, at: [0, 0.02, 0], size: [1, 1, 1], fade: 0 });
}
const MARKS: Record<SpellId, (g: Group) => void> = { fire, ice, lightning };
/** What a spell looks like, as its sign and as it flies. */
export function spellParts(id: SpellId): readonly Part[] {
  const g = new Group();
  MARKS[id](g);
  return bake(g);
}
export const spellMark = (id: SpellId): Group => build(spellParts(id));

/** Flat stones with a sign that glows. */
export function runes(): Group {
  const g = new Group();
  const { stones, sign } = palette.rune;
  for (const [i, [x, y, z, lean, turn]] of (
    [
      [-0.3, 0.3, -0.08, 0.2, 0.25],
      [0.3, 0.31, -0.12, -0.2, -0.2],
      [0, 0.27, 0.22, 0.04, -0.35],
    ] as const
  ).entries()) {
    const one = new Group();
    block(one, shapes.box, {
      color: stones[i]!,
      at: [0, 0, 0],
      size: [0.4, 0.58, 0.14],
      worn: 0.07,
    });
    // An upright with a branch on one or both sides.
    block(one, shapes.box, { color: sign, at: [0, 0, 0.075], size: [0.055, 0.38, 0.03], worn: 0, fade: 0 });
    for (const [side, high] of [
      [1, 0.1],
      [i === 1 ? 1 : -1, i === 2 ? 0.1 : -0.06],
    ] as const)
      block(one, shapes.box, {
        color: sign,
        at: [side * 0.065, high, 0.075],
        size: [0.05, 0.17, 0.03],
        turn: [0, 0, -side * 0.8],
        worn: 0,
        fade: 0,
      });
    one.position.set(x, y, z);
    one.rotation.set(turn, 0, lean);
    g.add(one);
  }
  return build(bake(g));
}
