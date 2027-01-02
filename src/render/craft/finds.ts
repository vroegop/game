import { Color, CylinderGeometry, Group, LatheGeometry, Vector2 } from 'three';
import { bake, type Part } from '../engine/geometry';
import type { Models } from '../engine/models';
import { palette } from '../palette';
import { block, shapes, smooth } from './block';
import { between, sweep } from './sweep';

const { finds } = palette;
const random = (seed: number) => {
  let n = seed;
  return () => ((n = (n * 16807) % 2147483647) & 0xffff) / 0xffff;
};
/** One ring of a hive, round on its outside. */
const coil = smooth(
  new LatheGeometry(
    [
      [0.01, -0.5],
      [0.82, -0.5],
      [1, -0.18],
      [1, 0.18],
      [0.82, 0.5],
      [0.01, 0.5],
    ].map(([x, y]) => new Vector2(x, y)),
    14,
  ),
);

/** It hangs from its top, which is at 0. */
export function beesNest(): readonly Part[] {
  const g = new Group();
  block(g, shapes.cylinder, { color: finds.twigs[1], at: [0, -0.02, 0], size: [0.07, 0.26, 0.07] });
  const rings = [0.2, 0.33, 0.42, 0.46, 0.43, 0.34, 0.2];
  rings.forEach((r, i) =>
    block(g, coil, {
      color: finds.comb[i % 2]!,
      at: [0, -0.16 - i * 0.145, 0],
      size: [r, 0.17, r],
      turn: [0, i, 0],
      fade: 0.1,
    }),
  );
  block(g, shapes.ball, { color: finds.hollow[0], at: [0, -0.72, 0.4], size: [0.13, 0.13, 0.07] });
  // Honey that runs over the edge, and hangs in a drop.
  for (const [x, y, z, long] of [
    [0.17, -0.94, 0.3, 0.2],
    [-0.12, -1.0, 0.24, 0.13],
  ] as const) {
    block(g, shapes.ball, { color: finds.honey, at: [x, y, z], size: [0.055, long, 0.05], fade: 0.25 });
    block(g, shapes.ball, { color: finds.comb[2], at: [x, y - long * 0.8, z], size: [0.075, 0.085, 0.07] });
  }
  return bake(g);
}
/** As large as a thumb, or nobody would see it. */
export function bee(): readonly Part[] {
  const g = new Group();
  const { body, stripe, wing } = finds.bee;
  [
    [-0.1, 0.06, stripe],
    [-0.05, 0.085, body],
    [0, 0.1, stripe],
    [0.05, 0.1, body],
    [0.1, 0.08, stripe],
    [0.15, 0.065, body],
  ].forEach(([z, r, color]) =>
    block(g, shapes.ball, {
      color: color as string,
      at: [0, 0, z as number],
      size: [r as number, r as number, 0.045],
    }),
  );
  for (const side of [-1, 1])
    block(g, shapes.ball, {
      color: wing,
      at: [side * 0.11, 0.1, -0.01],
      size: [0.11, 0.015, 0.06],
      turn: [0, side * 0.4, side * 0.5],
    });
  return bake(g);
}

/** Twigs around a bowl, with eggs that are a little too large. */
export function birdsNest(): readonly Part[] {
  const g = new Group();
  const chance = random(77);
  const bowl = new LatheGeometry(
    [
      [0.01, 0.02],
      [0.3, 0.05],
      [0.46, 0.2],
      [0.5, 0.32],
      [0.4, 0.33],
      [0.28, 0.2],
      [0.01, 0.14],
    ].map(([x, y]) => new Vector2(x, y)),
    14,
  );
  block(g, smooth(bowl), { color: finds.twigs[1], at: [0, 0, 0], size: [1, 1, 1] });
  for (let i = 0; i < 42; i++) {
    const a = i * 2.4;
    const k = i / 42;
    const r = 0.4 + k * 0.09 + chance() * 0.03;
    block(g, twig, {
      color: finds.twigs[i % 3]!,
      at: [Math.sin(a) * r, 0.1 + k * 0.24, Math.cos(a) * r],
      size: [0.028, 0.34 + chance() * 0.16, 0.028],
      turn: [0, a, Math.PI / 2 + (chance() - 0.5) * 0.5],
    });
  }
  finds.eggs.forEach((color, i) => {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    block(g, shapes.ball, {
      color,
      at: [Math.sin(a) * 0.16, 0.3, Math.cos(a) * 0.16],
      size: [0.13, 0.18, 0.13],
      turn: [Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35],
      fade: 0.2,
    });
  });
  return bake(g);
}
const twig = new CylinderGeometry(0.7, 1, 1, 5, 1);

/** A hole at the foot of a tree, with a thick lip of bark. Something shines in it. Its front is +z. */
export function hollowTrunk(models: Models): readonly Part[] {
  const g = new Group();
  const [dark, bark, light] = finds.hollow.map((c) => new Color(c)) as [Color, Color, Color];
  const color = new Color();
  const arch = Array.from({ length: 11 }, (_, i) => {
    const t = -0.25 + (i / 10) * (Math.PI + 0.5);
    return [Math.cos(t) * 0.3, 0.36 + Math.sin(t) * (Math.sin(t) > 0 ? 0.46 : 1.1), 0.03] as const;
  });
  g.add(
    sweep({
      path: arch,
      wide: between(0.15, 0.1, 0.11, 0.1, 0.15),
      across: [0, 0, 1],
      rings: 14,
      sides: 7,
      color: (_, around) => color.copy(bark).lerp(light, 0.5 + 0.5 * Math.sin(around * Math.PI * 2)),
    }),
  );
  block(g, shapes.ball, {
    color: `#${dark.getHexString()}`,
    at: [0, 0.38, -0.03],
    size: [0.3, 0.45, 0.07],
    fade: 0,
  });
  const coins = models.make('coins', 0.5);
  coins.position.set(0.02, 0, 0.14);
  g.add(coins);
  return bake(g);
}
