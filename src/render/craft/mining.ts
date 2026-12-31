import { type BufferGeometry, Group, Vector3 } from 'three';
import { ROCK_KINDS, type PropId, type RockKind } from '../../core/data';
import { Rng } from '../../core/rng';
import { bake, build, type Part } from '../engine/geometry';
import type { ModelId, Models } from '../engine/models';
import { dye } from '../engine/paint';
import { palette } from '../palette';
import { block, shapes } from './block';
import { crystalShards, starRays } from './crystal';
import { lantern } from './lantern';

/**
 * How a rock looks: `small` for one that breaks at once, 0 for a whole vein, one more for every part that is gone,
 * and `rubble` for what is left of an empty one.
 */
export type RockStep = 'small' | 0 | 1 | 2 | 3 | 'rubble';
export const ROCK_STEPS: readonly RockStep[] = ['small', 0, 1, 2, 3, 'rubble'];
export function stepOf({ loads, whole }: { loads: number; whole: number }): RockStep {
  if (whole === 1) return 'small';
  if (loads <= 0) return 'rubble';
  const left = loads / whole;
  return left > 0.75 ? 0 : left > 0.45 ? 1 : left > 0.15 ? 2 : 3;
}

/** Without a body it is a pile of broken pieces. */
type Body = readonly [model: ModelId, wide: number, high: number];
/** Broken stone, lower with every step. */
const OUTCROP: Record<RockStep, Body | null> = {
  small: ['outcropLow', 0.85, 1.15],
  0: ['outcrop', 0.8, 0.95],
  1: ['outcrop', 0.76, 0.68],
  2: ['outcropLow', 1, 1.05],
  3: ['outcropLow', 0.86, 0.72],
  rubble: null,
};
/** Blocks in steps, as in the cliffs that they stand against. */
const QUARRY: Record<RockStep, Body | null> = {
  small: ['quarryLow', 0.5, 0.4],
  0: ['quarry', 0.54, 0.56],
  1: ['quarryLow', 0.58, 0.42],
  2: ['quarryLow', 0.52, 0.26],
  3: null,
  rubble: null,
};
/** How many nuggets stick out. */
const NUGGETS: Record<RockStep, number> = { small: 3, 0: 11, 1: 8, 2: 5, 3: 2, rubble: 0 };
const SHARDS: Record<RockStep, number> = { small: 2, 0: 6, 1: 5, 2: 3, 3: 1, rubble: 0 };

/** One look of a rock, at size 1. */
export function rockParts(models: Models, kind: RockKind, step: RockStep): readonly Part[] {
  const colors = palette.veins[kind];
  const look = (kind === 'stone' ? QUARRY : OUTCROP)[step];
  const group = new Group();
  if (!look) return bake(new Group().add(pile(models, colors.rock, step === 3 ? PILE : RUBBLE)));
  const [model, wide, high] = look;
  const body = build(dye(models.parts(model), () => colors.rock));
  body.scale.set(wide, high, wide);
  group.add(body);
  const grown = SHARDS[step];
  if (kind === 'crystal' || kind === 'star') {
    const shards = kind === 'crystal' ? crystalShards(grown) : starRays(grown + 1);
    shards.position.y = high * 0.3;
    if (step === 'small') shards.scale.setScalar(0.6);
    group.add(shards);
  } else if (kind !== 'stone') {
    const nugget = dye(models.parts('chunk'), () => colors.metal);
    const rng = new Rng(17 + ROCK_KINDS.indexOf(kind));
    const [[shape]] = bake(new Group().add(body.clone())) as [Part];
    for (const { at, out } of outside(shape, NUGGETS[step], rng)) {
      const one = build(nugget);
      one.position.copy(at).addScaledVector(out, -0.05);
      one.rotation.set(rng.next() * 6, rng.next() * 6, rng.next() * 6);
      one.scale.setScalar(rng.range(1.5, 2.3));
      group.add(one);
    }
  }
  return bake(new Group().add(group));
}

const PILE = [12, 0.8, 0.5] as const;
const RUBBLE = [9, 1, 0.02] as const;
/** Pieces of broken stone, the largest in the middle. */
function pile(models: Models, color: string, [n, wide, high]: readonly [number, number, number]): Group {
  const g = new Group();
  const rng = new Rng(5);
  const piece = dye(models.parts('chunk'), () => color);
  for (let i = 0; i < n; i++) {
    const out = Math.sqrt(i / n);
    const one = build(piece);
    one.position.set(Math.cos(i * 2.4) * out * wide, 0.1 + high * (1 - out), Math.sin(i * 2.4) * out * wide);
    one.rotation.set(rng.next() * 6, rng.next() * 6, rng.next() * 6);
    one.scale.setScalar((2.9 - 1.5 * out) * (high < 0.1 ? 0.8 : 1));
    g.add(one);
  }
  return g;
}

/** Places on the sides and the top of a shape, as far from each other as possible. */
function outside(shape: BufferGeometry, n: number, rng: Rng): { at: Vector3; out: Vector3 }[] {
  const position = shape.getAttribute('position');
  const index = shape.index!;
  const corner = (i: number) => new Vector3().fromBufferAttribute(position, index.getX(i));
  const places: { at: Vector3; out: Vector3 }[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [corner(i), corner(i + 1), corner(i + 2)];
    const out = b.clone().sub(a).cross(c.clone().sub(a));
    const area = out.length() / 2;
    out.normalize();
    // Not beneath an edge, and not on a splinter.
    if (area < 0.03 || out.y < -0.1) continue;
    const k = rng.range(0.25, 0.45);
    const at = a
      .multiplyScalar(1 - 2 * k)
      .addScaledVector(b, k)
      .addScaledVector(c, k);
    if (at.y > 0.16) places.push({ at, out });
  }
  const chosen: typeof places = [];
  while (chosen.length < n && places.length) {
    const far = (p: (typeof places)[number]) =>
      Math.min(3, ...chosen.map((other) => other.at.distanceTo(p.at))) + p.at.y * 0.12;
    places.sort((p, q) => far(q) - far(p));
    chosen.push(places.shift()!);
  }
  return chosen;
}

// ---------- What miners left ----------

/** Height of the light above the ground, and how far it hangs from the middle. */
export const LAMP = { height: 1.9, out: 0.42 } as const;

export function propParts(models: Models, id: PropId, kind: RockKind): readonly Part[] {
  const { rock, metal } = palette.veins[kind];
  const g = new Group();
  const load = (at: readonly [number, number, number], size: number, turn: number, color: string) => {
    const one = build(dye(models.parts('chunk'), () => color));
    one.position.set(...at);
    one.rotation.set(turn, turn * 2, turn * 3);
    one.scale.setScalar(size);
    g.add(one);
  };
  if (id === 'adit') {
    // The way into the hill. Its back is inside the rock.
    block(g, shapes.box, {
      color: palette.dark,
      at: [0, 0.98, -0.3],
      size: [1.9, 1.96, 0.9],
      worn: 0,
      fade: 0,
    });
    const frame = models.make('support');
    frame.scale.set(0.36, 0.54, 0.3);
    g.add(frame);
    const inner = models.make('support');
    inner.scale.set(0.31, 0.47, 0.24);
    inner.position.z = -0.34;
    g.add(inner);
    for (const [x, turn, size] of [
      [-1.45, 0.4, 0.55],
      [1.5, 2.2, 0.62],
    ] as const) {
      const stone = build(dye(models.parts('outcropLow'), () => rock));
      stone.position.set(x, 0, 0.1);
      stone.rotation.y = turn;
      stone.scale.setScalar(size);
      g.add(stone);
    }
  }
  if (id === 'barrow') {
    g.add(models.make('barrow', 0.92));
    for (let i = 0; i < 9; i++) {
      const [x, z] = [((i % 3) - 1) * 0.22, (Math.floor(i / 3) - 1) * 0.28 + 0.2];
      load([x, 0.78 + (1 - Math.abs(x) - Math.abs(z - 0.2)) * 0.2, z], 1.5, i * 1.3, i % 3 ? metal : rock);
    }
  }
  if (id === 'keg') g.add(models.make('minersKeg', 0.95));
  if (id === 'heap') {
    g.add(pile(models, rock, [14, 0.75, 0.5]));
    if (kind !== 'stone')
      for (let i = 0; i < 4; i++)
        load([Math.cos(i * 1.7) * 0.42, 0.42 + (i % 2) * 0.16, Math.sin(i * 1.7) * 0.4], 1.7, i, metal);
  }
  if (id === 'gravel') {
    const rng = new Rng(31);
    for (let i = 0; i < 15; i++) {
      const [angle, d, size] = [rng.next() * 6.3, rng.range(1.5, 3), rng.range(0.07, 0.17)];
      block(g, shapes.lump, {
        color: i % 4 ? rock : metal,
        at: [Math.cos(angle) * d, size * 0.3, Math.sin(angle) * d],
        size: [size * 1.3, size, size],
        turn: [angle, d, 0],
      });
    }
  }
  if (id === 'lamp') {
    block(g, shapes.cylinder, { color: palette.wood[0], at: [0, 1.15, 0], size: [0.09, 2.3, 0.09] });
    block(g, shapes.box, { color: palette.wood[0], at: [0, 2.16, LAMP.out / 2], size: [0.1, 0.1, 0.7] });
    g.add(lantern(models, [0, 2.1, LAMP.out], 0.55));
    for (const [x, z, size] of [
      [0.16, 0.08, 0.34],
      [-0.14, 0.12, 0.28],
      [0, -0.18, 0.36],
    ] as const)
      load([x, 0.06, z], size * 4, x * 9, rock);
  }
  return bake(new Group().add(g));
}
