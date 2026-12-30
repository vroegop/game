import { ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry } from 'three';
import type { FishId } from '../../core/data';
import { bake, build } from '../engine/geometry';
import { palette } from '../palette';
import { block, shapes } from './block';

const round = new IcosahedronGeometry(1, 1);
const disc = new CylinderGeometry(1, 0.8, 1, 14);
const point = new ConeGeometry(1, 1, 4);

interface FishColors {
  back: string;
  belly: string;
  fin: string;
}
/** KayKit has fish in a barrel, but no loose one. This one lies on its side, as long as a log is wide. */
export function fish(cooked = false, colors: FishColors = cooked ? palette.grilled : palette.fish): Group {
  const { back, belly, fin } = colors;
  const { eye } = palette.fish;
  const g = new Group();
  block(g, round, { color: back, at: [0, 0.13, 0], size: [0.4, 0.12, 0.19] });
  block(g, round, { color: belly, at: [0.03, 0.115, 0.06], size: [0.33, 0.105, 0.16] });
  block(g, point, {
    color: fin,
    at: [-0.47, 0.13, 0],
    size: [0.2, 0.26, 0.05],
    turn: [Math.PI / 2, 0, -Math.PI / 2],
  });
  block(g, point, {
    color: fin,
    at: [-0.02, 0.13, -0.21],
    size: [0.13, 0.16, 0.04],
    turn: [-Math.PI / 2, 0, 0.5],
  });
  block(g, shapes.ball, { color: palette.white, at: [0.25, 0.21, -0.03], size: [0.055, 0.045, 0.055] });
  block(g, shapes.ball, { color: eye, at: [0.262, 0.245, -0.028], size: [0.03, 0.025, 0.03] });
  if (cooked)
    for (const x of [-0.16, -0.02, 0.12])
      block(g, shapes.box, {
        color: palette.grilled.stripe,
        at: [x, 0.235, 0],
        size: [0.035, 0.03, 0.2],
        turn: [0, 0.4, 0],
      });
  return build(bake(g));
}

/** How long and how high each kind is, next to the usual fish. */
const SHAPES: Record<FishId, readonly [length: number, height: number]> = {
  perch: [0.85, 1.05],
  bream: [0.85, 1.5],
  trout: [1, 1],
  pike: [1.4, 0.8],
  goldenCarp: [1, 1.35],
  herring: [0.9, 0.7],
  mackerel: [1.05, 0.8],
  seaBass: [1.1, 1.15],
  tuna: [1.35, 1.35],
  moonfish: [0.9, 1.9],
};
/** One kind of fish, in its own colors and shape. */
export function fishOf(id: FishId): Group {
  const one = fish(false, palette.fishes[id]);
  const [length, height] = SHAPES[id];
  one.scale.set(length, 1, height);
  return new Group().add(one);
}

/** Grilled fish on a wooden board. */
export function grilledFish(): Group {
  const g = new Group();
  block(g, shapes.cylinder, {
    color: palette.wood[2],
    ends: palette.woodEnd,
    at: [0, 0.04, 0],
    size: [0.52, 0.08, 0.36],
  });
  const board = build(bake(g));
  const meal = fish(true);
  meal.position.y = 0.05;
  return new Group().add(board, meal);
}

const plate = (g: Group) => {
  block(g, disc, {
    color: palette.plate[1],
    ends: palette.plate[0],
    at: [0, 0.05, 0],
    size: [0.62, 0.1, 0.52],
  });
  block(g, disc, {
    color: palette.plate[1],
    ends: palette.plate[1],
    at: [0, 0.101, 0],
    size: [0.47, 0.01, 0.38],
  });
};
/** Something green beside the fish. */
const herbs = (g: Group, x: number, z: number) =>
  palette.sproutLeaves.forEach((color, i) =>
    block(g, round, {
      color,
      at: [x + i * 0.09, 0.15, z - i * 0.05],
      size: [0.1, 0.05, 0.05],
      turn: [0, 0.6 + i * 1.3, 0.2],
    }),
  );
/** Two fish side by side on a plate. */
export function fishPlatter(): Group {
  const g = new Group();
  plate(g);
  herbs(g, 0.32, 0.3);
  const meal = new Group().add(build(bake(g)));
  for (const [z, turn, size] of [
    [-0.13, 0.15, 0.82],
    [0.15, -0.1, 0.76],
  ] as const) {
    const one = fish(true);
    one.position.set(-0.02, 0.06, z);
    one.rotation.y = turn;
    one.scale.setScalar(size);
    meal.add(one);
  }
  return meal;
}
/** A large fish between petals. */
export function blossomRoast(): Group {
  const g = new Group();
  plate(g);
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2;
    block(g, round, {
      color: palette.styles.blossom.petals[i % 3]!,
      at: [Math.cos(angle) * 0.47, 0.13, Math.sin(angle) * 0.38],
      size: [0.1, 0.045, 0.075],
      turn: [0, -angle, 0.3],
    });
  }
  const large = fish(true);
  large.position.y = 0.08;
  large.scale.set(0.98, 1.35, 1.15);
  return new Group().add(build(bake(g)), large);
}
