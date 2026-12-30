import { ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry } from 'three';
import type { FishId } from '../../core/data';
import { bake, build, type Part } from '../engine/geometry';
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
  carp: [1, 1.45],
  eel: [1.5, 0.5],
  catfish: [1.3, 1.15],
  salmon: [1.25, 1.05],
  sunbream: [0.85, 1.6],
  icecod: [1.15, 1.05],
  petalfish: [0.75, 1.6],
  lanternfish: [0.75, 1.15],
  marlin: [1.6, 0.95],
  halibut: [1.1, 2],
  oarfish: [1.9, 0.6],
  mossback: [1.45, 1.6],
  sunscale: [1.4, 1.75],
  frostfang: [1.7, 1.25],
  petalqueen: [1.2, 2.1],
  deepking: [1.8, 1.7],
};
/** One kind of fish, in its own colors and shape. */
export function fishOf(id: FishId): Group {
  const one = fish(false, palette.fishes[id]);
  const [length, height] = SHAPES[id];
  one.scale.set(length, 1, height);
  return new Group().add(one);
}

/** A legend on a board, for on a wall. */
export function wallCatch(id: FishId): readonly Part[] {
  const g = new Group();
  const [light] = palette.medals[2];
  block(g, shapes.box, { color: light, at: [0, 1.42, 0], size: [1.62, 0.92, 0.1] });
  block(g, shapes.box, { color: palette.trophyWood, at: [0, 1.42, 0.03], size: [1.5, 0.8, 0.1] });
  const caught = fishOf(id);
  // It lies on its side, so it only has to be turned towards the room.
  caught.rotation.x = Math.PI / 2;
  const [length, height] = SHAPES[id];
  caught.scale.multiplyScalar(Math.min(1.3 / length, 1.5 / height) * 0.95);
  caught.position.set(0.04, 1.42, 0.06);
  g.add(caught);
  return bake(new Group().add(g));
}
/** A cage of slats that fish swim into. */
export function fishPot(): readonly Part[] {
  const g = new Group();
  const [, , dark] = palette.wood;
  for (const x of [-0.5, 0, 0.5])
    for (let i = 0; i < 7; i++) {
      const a = (i / 6) * Math.PI;
      block(g, shapes.box, {
        color: dark,
        at: [x, 0.12 + Math.sin(a) * 0.52, Math.cos(a) * 0.46],
        size: [0.08, 0.09, 0.28],
        turn: [Math.PI / 2 - a, 0, 0],
      });
    }
  for (let i = 0; i < 7; i++) {
    const a = (i / 6) * Math.PI;
    block(g, shapes.box, {
      color: i % 2 ? palette.potNet : palette.wood[0],
      at: [0, 0.12 + Math.sin(a) * 0.5, Math.cos(a) * 0.44],
      size: [1.08, 0.05, 0.05],
    });
  }
  block(g, shapes.box, { color: dark, at: [0, 0.06, 0], size: [1.12, 0.1, 0.96] });
  const inside = fish();
  inside.position.y = 0.12;
  inside.scale.setScalar(0.8);
  g.add(inside);
  return bake(g);
}
/** A worm that looks around. */
export function worm(): Group {
  const g = new Group();
  for (let i = 0; i < 8; i++) {
    const k = i / 7;
    block(g, round, {
      color: palette.worm[i % 2]!,
      at: [k * 0.62 - 0.31, 0.09 + Math.max(0, k - 0.6) * 0.65, Math.sin(k * 7) * 0.09],
      size: [0.08, 0.075, 0.075],
    });
  }
  return build(bake(g));
}
/** Two mushrooms that shine in the dark. */
export function glowcap(): Group {
  const g = new Group();
  const { stem, cap, spots } = palette.glowcap;
  for (const [x, z, size] of [
    [-0.08, 0, 1],
    [0.19, 0.08, 0.62],
  ] as const) {
    block(g, shapes.cylinder, {
      color: stem,
      at: [x, 0.17 * size, z],
      size: [0.06 * size, 0.34 * size, 0.06 * size],
    });
    block(g, round, {
      color: cap,
      at: [x, 0.36 * size, z],
      size: [0.23 * size, 0.15 * size, 0.23 * size],
    });
    for (const a of [0.4, 2.3, 4.4])
      block(g, shapes.ball, {
        color: spots,
        at: [x + Math.cos(a) * 0.13 * size, 0.46 * size, z + Math.sin(a) * 0.13 * size],
        size: [0.04 * size, 0.03 * size, 0.04 * size],
      });
  }
  return build(bake(g));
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
