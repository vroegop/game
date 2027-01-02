import { BoxGeometry, BufferAttribute, BufferGeometry, Color, Group, Mesh } from 'three';
import { Rng } from '../../core/rng';
import { bake, type Part } from '../engine/geometry';
import type { Models } from '../engine/models';
import { paint } from '../engine/paint';
import { palette } from '../palette';
import { block, shapes, type Triple } from './block';
import type { HallThing } from './halls';
import { roundShield, shaded, Shape, sign } from './cellar';
import { blade } from './leaves';
import { between, sweep } from './sweep';

// What the Hollow Roots are made of: caves that grew and that nobody built.

export type RootThing =
  | ('signGuard' | 'signBook' | 'step' | 'lantern' | 'great' | 'shelf' | 'hedge' | 'tree' | 'heart' | 'bough')
  | ('aloft' | 'lofty' | 'thorn' | 'bridgeHalf' | 'causeway' | 'bloom' | 'bud' | 'leafing' | 'seed' | 'vein');

const ROOMY = 4;
/** Where trunks cross the line between two storeys, so that they go on above it. */
const LANES = [-1.72, -0.95, -0.1, 0.8, 1.55] as const;

interface Limb {
  path: readonly Triple[];
  wide: readonly number[];
  color: string;
  rings?: number;
  sides?: number;
  round?: boolean;
  /** How bright it is from its foot to its end. */
  light?: readonly [number, number];
}
/** One root. Its bark has a light and a dark side, so it never looks like a pipe. */
function limb({ path, wide, color, rings = 8, sides = 7, round = false, light = [0.8, 1.15] }: Limb): Mesh {
  const base = new Color(color);
  const thick = between(...wide);
  return sweep({
    ...{
      path,
      rings,
      sides,
      round,
      wide: thick,
      thick: (along) => thick(along) * 0.86,
      across: [1, 0, 0.15],
    },
    color: (along, around) =>
      base
        .clone()
        .multiplyScalar(
          (light[0] + (light[1] - light[0]) * along) *
            (0.9 + 0.2 * Math.cos(around * Math.PI * 6 + along * 5)),
        ),
  });
}
function slab(g: Group, color: string, at: Triple, size: Triple): void {
  const mesh = new Mesh(new BoxGeometry(...size), paint);
  block(g, mesh.geometry, { color, at, size: [1, 1, 1], worn: 0, fade: 0 });
}

const { earth, stone } = palette.halls.roots;
const [bark, darkBark] = palette.halls.roots.grows as readonly [string, string];
const deep = '#35253a';
const { glow, fungus, fungusDeep, moss, petal, petalDeep, leaf, thorny, thornTip } = palette.hollowRoots;

/** Earth with trunks in front of it. They meet those of the next storey, and lean in with it. */
function wall(seed: number, lean = 0, isHigh = false): Group {
  const g = new Group();
  const rng = new Rng(seed);
  slab(g, deep, [0, ROOMY / 2, -0.35 + lean * 0.3], [ROOMY + 0.1, ROOMY, 0.5]);
  const order = rng.shuffle([0, 1, 2, 3, 4]);
  LANES.forEach((x, i) => {
    const to = LANES[Math.abs(order[i]! - i) > 1 ? i : order[i]!]!;
    const r = 0.3 + ((i * 7) % 5) * 0.055;
    const out = 0.1 + (i % 2) * 0.16;
    g.add(
      limb({
        path: [
          [x, -0.1, out],
          [x + rng.range(-0.3, 0.3), 1.2, out + rng.range(0, 0.25)],
          [(x + to) / 2 + rng.range(-0.4, 0.4), 2.5, out + 0.1 + lean * 0.35],
          [to, 4.1, out + lean],
        ],
        wide: [r, r * rng.range(0.8, 1.1), r * rng.range(0.85, 1.15), r],
        color: i % 2 ? bark : darkBark,
        ...(isHigh ? { rings: 4, sides: 4 } : { rings: 6, sides: 6 }),
      }),
    );
  });
  // A thinner one that winds around the others.
  const side = rng.chance(0.5) ? 1 : -1;
  g.add(
    limb({
      path: [
        [-2 * side, rng.range(0.4, 1.4), 0.3],
        [-0.8 * side, rng.range(1.2, 2), 0.55],
        [0.6 * side, rng.range(1.8, 2.6), 0.6 + lean * 0.3],
        [2 * side, rng.range(2.6, 3.6), 0.3 + lean * 0.6],
      ],
      wide: [0.16, 0.14, 0.15, 0.12],
      color: moss,
      ...(isHigh ? { rings: 5, sides: 3 } : { rings: 7, sides: 5 }),
    }),
  );
  return g;
}
/** Shelves of mushrooms that give light. */
function fungi(g: Group, places: readonly (readonly [x: number, y: number, size: number])[]): void {
  for (const [x, y, size] of places) {
    block(g, shapes.ball, {
      color: fungusDeep,
      at: [x, y - 0.05 * size, 0.55],
      size: [0.42 * size, 0.1 * size, 0.36 * size],
      fade: 0,
    });
    block(g, shapes.ball, {
      color: fungus,
      at: [x, y + 0.03 * size, 0.55],
      size: [0.38 * size, 0.13 * size, 0.33 * size],
      fade: 0,
    });
  }
}
/** Two trunks that lean against each other above the way through. */
function gateway(): Group {
  const g = new Group();
  for (const side of [-1, 1]) slab(g, deep, [side * 1.62, 2, 0], [0.78, 4, 0.8]);
  slab(g, deep, [0, 3.5, 0], [4.05, 1.1, 0.8]);
  for (const z of [-0.45, 0.4])
    for (const side of [-1, 1]) {
      g.add(
        limb({
          path: [
            [side * 1.62, -0.1, z * 1.3],
            [side * 1.5, 1.5, z],
            [side * 1.2, 2.75, z],
            [side * -0.1, 3.3, z * 1.15],
            [side * -1.5, 3.75, z],
          ],
          wide: [0.48, 0.34, 0.33, 0.3, 0.2],
          color: side > 0 ? bark : darkBark,
          rings: 10,
        }),
      );
      g.add(
        limb({
          path: [
            [side * 1.95, -0.1, z * 1.2],
            [side * 1.85, 2, z],
            [side * 1.5, 4.1, z],
          ],
          wide: [0.3, 0.28, 0.32],
          color: darkBark,
          rings: 5,
          sides: 6,
        }),
      );
    }
  return g;
}
/** Three trunks that grew around each other. */
function column(): Group {
  const g = new Group();
  for (let i = 0; i < 3; i++) {
    const at = (y: number): Triple => {
      const a = (i / 3) * Math.PI * 2 + (y / 4) * ((Math.PI * 4) / 3);
      const far = 0.34;
      return [Math.cos(a) * far, y, Math.sin(a) * far];
    };
    g.add(
      limb({
        path: [at(-0.1), at(1), at(2), at(3), at(4.05)],
        wide: [0.52, 0.38, 0.34, 0.38, 0.5],
        color: [bark, darkBark, moss][i]!,
        rings: 9,
        sides: 6,
      }),
    );
  }
  return g;
}

/** Books that roots hold together. */
function shelf(): Group {
  const g = new Group();
  const rng = new Rng(21);
  slab(g, deep, [0, 2, -0.3], [4.1, 4, 0.5]);
  const [wood, light] = palette.crateWood;
  const box = (color: string, at: Triple, size: Triple) => block(g, shapes.box, { color, at, size, worn: 0 });
  for (const y of [0.22, 1.16, 2.1, 3.04]) box(light, [0, y, 0.2], [3.1, 0.13, 0.75]);
  for (const x of [-1.56, 0, 1.56]) box(wood, [x, 1.6, 0.18], [0.14, 3, 0.78]);
  for (const y of [0.29, 1.23, 2.17])
    for (const half of [-1.48, 0.08]) {
      let x = half;
      while (x < half + 1.3) {
        const wide = rng.range(0.13, 0.24);
        const high = rng.range(0.5, 0.74);
        if (rng.chance(0.86))
          block(g, shapes.box, {
            color: rng.pick(palette.hollowRoots.books),
            at: [x + wide / 2, y + high / 2, 0.24],
            size: [wide * 0.94, high, 0.5],
            turn: [0, 0, rng.chance(0.15) ? 0.16 : 0],
            worn: 0,
          });
        x += wide;
      }
    }
  for (const side of [-1, 1])
    g.add(
      limb({
        path: [
          [side * 1.85, -0.1, 0.3],
          [side * 1.8, 2, 0.35],
          [side * 1.3, 3.5, 0.5],
          [side * -0.6, 4.05, 0.2],
        ],
        wide: [0.42, 0.28, 0.26, 0.24],
        color: side > 0 ? bark : darkBark,
      }),
    );
  return g;
}

/** A bulb that hangs from a root, with light in it. */
function bulb(): Group {
  const g = new Group();
  g.add(
    limb({
      path: [
        [0, 1.25, -2.1],
        [0, 1.45, -1],
        [0, 1.05, -0.1],
        [0, 0.42, 0],
      ],
      wide: [0.14, 0.11, 0.07, 0.05],
      color: bark,
      sides: 5,
    }),
  );
  block(g, shapes.ball, { color: fungus, at: [0, 0, 0], size: [0.27, 0.36, 0.27], fade: 0 });
  const wing = blade({ outline: [[0, 0.1], [0.4, 0.34], [0.8, 0.2], [1, 0]], droop: 0.55 }); // prettier-ignore
  for (let i = 0; i < 5; i++) {
    const turn = (i / 5) * Math.PI * 2;
    block(g, wing, { color: leaf, at: [0, 0.4, 0], size: [0.6, 0.75, 0.5], turn: [0, turn, 0], worn: 0 });
  }
  return g;
}

/** Roots with thorns. Nobody gets through, and everybody can look over them. */
function thorns(seed: number, colors: readonly [string, string], high: number): Group {
  const g = new Group();
  const rng = new Rng(seed);
  for (let i = 0; i < 4; i++) {
    const z = (i / 3 - 0.5) * 0.8;
    const flip = i % 2 ? 1 : -1;
    const path: Triple[] = [
      [-1.1 * flip, -0.1, z],
      [-0.55 * flip, high * rng.range(0.55, 1), z + rng.range(-0.15, 0.15)],
      [0.1 * flip, high * rng.range(0.3, 0.6), z],
      [0.6 * flip, high * rng.range(0.7, 1.05), z + rng.range(-0.15, 0.15)],
      [1.1 * flip, -0.1, z],
    ];
    g.add(limb({ path, wide: [0.24, 0.17, 0.2, 0.15, 0.22], color: colors[0], rings: 11, sides: 5 }));
    for (const k of [1, 2, 3]) {
      const [x, y, at] = path[k]!;
      for (const turn of [0, 1])
        block(g, shapes.cone, {
          color: colors[1],
          at: [x + (turn - 0.5) * 0.3, y + 0.24, at],
          size: [0.08, 0.38, 0.08],
          turn: [rng.range(-0.5, 0.5), 0, (0.5 - turn) * 1.3],
          worn: 0,
        });
    }
  }
  return g;
}

/** Half of a bridge, from its foot at the origin to the middle of the gap along +z. */
function weave(long: number): Group {
  const g = new Group();
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 0.42;
    g.add(
      limb({
        path: [
          [x * 1.35, -0.75, -0.3],
          [x * 1.1, -0.18, 0.5],
          [x, -0.13 + (i % 2) * 0.03, long * 0.6],
          [x, -0.12, long + 0.12],
        ],
        wide: [0.34, 0.25, 0.23, 0.22],
        color: i % 2 ? bark : darkBark,
        rings: 7,
        sides: 6,
        light: [0.85, 1.2],
      }),
    );
  }
  for (const z of [0.9, 2])
    g.add(
      limb({
        path: [
          [-1.5, -0.05, z],
          [-0.5, 0.07, z + 0.15],
          [0.5, 0.06, z - 0.12],
          [1.5, -0.05, z + 0.1],
        ],
        wide: [0.1, 0.11, 0.11, 0.09],
        color: moss,
        rings: 6,
        sides: 5,
      }),
    );
  return g;
}
/** A bridge of stone, along z around the origin. */
function causeway(long: number): Group {
  const g = new Group();
  const rng = new Rng(5);
  const rows = Math.round(long / 1.1);
  for (let i = 0; i < rows; i++)
    for (const x of [-1.05, 0, 1.05])
      block(g, shapes.box, {
        color: `#${shaded(stone, rng.range(0.85, 1.1)).getHexString()}`,
        at: [x, -0.32, (i - (rows - 1) / 2) * (long / rows)],
        size: [1.02, 0.64, long / rows - 0.04],
      });
  return g;
}

const petalShape = blade({
  outline: [
    [0, 0.07],
    [0.3, 0.26],
    [0.62, 0.34],
    [0.88, 0.2],
    [1, 0],
  ],
  rise: 1.15,
  droop: 0.55,
  fold: 0.35,
});
const leafShape = blade({
  outline: [
    [0, 0.08],
    [0.35, 0.3],
    [0.7, 0.22],
    [1, 0],
  ],
  rise: 0.9,
  droop: 0.9,
  fold: 0.3,
});
/** A flower as high as the hero's shoulder. Open it holds a light, and shut it waits for one. */
function flower(isOpen: boolean): Group {
  const g = new Group();
  g.add(
    limb({
      path: [
        [0, -0.05, 0],
        [0.06, 0.3, 0.04],
        [0, 0.66, 0],
      ],
      wide: [0.17, 0.1, 0.13],
      color: leaf,
      rings: 5,
      sides: 6,
    }),
  );
  for (let i = 0; i < 5; i++)
    block(g, leafShape, {
      color: i % 2 ? leaf : moss,
      at: [0, 0.03, 0],
      size: [0.85, 0.5, 0.85],
      turn: [0, (i / 5) * Math.PI * 2 + 0.3, 0],
      worn: 0,
    });
  const ring = (count: number, color: string, size: Triple, tilt: number, shift: number) => {
    for (let i = 0; i < count; i++) {
      const one = new Group();
      block(one, petalShape, { color, at: [0, 0, 0], size, turn: [0, 0, tilt], worn: 0 });
      one.rotation.y = ((i + shift) / count) * Math.PI * 2;
      one.position.y = 0.64;
      g.add(one);
    }
  };
  if (isOpen) {
    ring(6, petalDeep, [0.78, 0.5, 0.8], 0, 0);
    ring(6, petal, [0.6, 0.62, 0.66], 0.35, 0.5);
  } else {
    ring(5, petalDeep, [0.68, 0.28, 0.75], 0.95, 0);
    ring(4, petal, [0.6, 0.2, 0.6], 1.05, 0.5);
  }
  return g;
}
function seed(): Group {
  const g = new Group();
  block(g, shapes.ball, { color: glow, at: [0, 0, 0], size: [0.24, 0.27, 0.24], fade: 0 });
  return g;
}

/** How high the heart of the tree hangs, and how far it lies inside. */
export const HEART = { high: 6.3, out: 1.1 } as const;
/** The foot of the tree that all of this belongs to, with a hollow in it. It stands in the wall and looks to +z. */
function tree(): Group {
  const g = new Group();
  const rng = new Rng(17);
  // The dark inside.
  block(g, shapes.ball, { color: '#2a1418', at: [0, HEART.high, -0.9], size: [3.2, 4.1, 1.6], fade: 0 });
  slab(g, deep, [0, 6, -1.7], [13, 15, 0.6]);
  // Trunks on both sides of the hollow, which close above and below it.
  for (const side of [-1, 1])
    for (let i = 0; i < 5; i++) {
      const out = 2.2 + i * 1.05;
      const wide = 1.05 - i * 0.07;
      g.add(
        limb({
          path: [
            [side * (out + 2.6 + i * 0.5), -0.3, 2.3 - i * 0.35],
            [side * (out + 0.9), 1.3, 1.4 - i * 0.25],
            [side * out, 4.4, 1.1 - i * 0.3],
            [side * (out + 0.1), 7.6, 1.2 - i * 0.3],
            [side * (out * 0.72), 11, 1.3 - i * 0.2],
            [side * (out * 0.86), 15, 1.8 - i * 0.2],
          ],
          wide: [0.35, wide * 0.9, wide, wide * 0.95, wide * 0.9, wide],
          color: i % 2 ? darkBark : bark,
          rings: 15,
          sides: 8,
          light: [0.95, 0.75],
        }),
      );
    }
  // Roots that cross in front of the hollow.
  for (const [from, to, high, wide] of [
    [-3.2, 2.6, 2.6, 0.5],
    [3.4, -2.8, 2, 0.42],
    [-2.8, 3.2, 10, 0.6],
    [2.6, -3.2, 10.9, 0.5],
  ] as const)
    g.add(
      limb({
        path: [
          [from, high - 0.9, 0.9],
          [from * 0.3, high + rng.range(-0.1, 0.3), 1.7],
          [to * 0.4, high + 0.3, 1.6],
          [to, high + 0.9, 0.9],
        ],
        wide: [wide, wide * 0.8, wide * 0.8, wide],
        color: moss,
        rings: 9,
      }),
    );
  for (const [x, y, z, size] of [
    [-3.1, 3.3, 2, 1.5],
    [-3.6, 2.5, 2.1, 1.1],
    [3.3, 4.6, 2, 1.3],
    [3.9, 3.8, 1.9, 0.9],
    [-4.4, 6.9, 1.7, 1.2],
    [4.7, 7.6, 1.6, 1.4],
  ] as const)
    for (const [dy, color, flat] of [
      [-0.06, fungusDeep, 0.1],
      [0.03, fungus, 0.13],
    ] as const)
      block(g, shapes.ball, {
        color,
        at: [x, y + dy, z],
        size: [0.5 * size, flat * size, 0.42 * size],
        fade: 0,
      });
  return g;
}
/** What beats inside: buds of light that grew together. */
function heart(): Group {
  const g = new Group();
  const rng = new Rng(2);
  const big = new Group();
  block(big, shapes.ball, {
    color: palette.hollowRoots.heart,
    at: [0, 0, 0],
    size: [1.25, 1.5, 1.05],
    fade: 0,
  });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    block(big, shapes.ball, {
      color: i % 2 ? palette.hollowRoots.heartDeep : palette.hollowRoots.heart,
      at: [Math.cos(a) * 0.85, Math.sin(a) * 1.05 + rng.range(-0.1, 0.1), rng.range(0, 0.45)],
      size: [0.62, 0.68, 0.55],
      fade: 0,
    });
  }
  g.add(big);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.2;
    g.add(
      limb({
        path: [
          [Math.cos(a) * 1, Math.sin(a) * 1.2, 0],
          [Math.cos(a) * 1.9, Math.sin(a) * 2.2, 0.35],
          [Math.cos(a) * 2.9, Math.sin(a) * 3.3, 0],
        ],
        wide: [0.2, 0.13, 0.2],
        color: palette.hollowRoots.heartDeep,
        sides: 5,
        rings: 5,
      }),
    );
  }
  return g;
}
/** A branch from the tree over the whole hall, from the origin up and along +z. */
function bough(): Group {
  const g = new Group();
  g.add(
    limb({
      path: [
        [0, -4, 0.2],
        [0.3, 0, 1],
        [-0.4, 2.6, 5],
        [0.4, 3.2, 10],
        [0, 2.4, 15],
      ],
      wide: [0.75, 0.8, 0.6, 0.45, 0.25],
      color: darkBark,
      rings: 14,
      sides: 7,
    }),
  );
  for (const [side, z] of [
    [1, 5],
    [-1, 7.5],
    [1, 10.5],
  ] as const)
    g.add(
      limb({
        path: [
          [0, 2.9, z],
          [side * 1.5, 2.9, z + 1],
          [side * 2.3, 1.7, z + 1.5],
          [side * 2.4, 0.2, z + 1.6],
        ],
        wide: [0.25, 0.17, 0.11, 0.05],
        color: bark,
        rings: 8,
        sides: 5,
      }),
    );
  return g;
}
/** A root in the floor through which light runs, 1 long from the origin along +z. */
function vein(): Group {
  const g = new Group();
  block(g, shapes.box, { color: glow, at: [0, 0.02, 0.5], size: [0.16, 0.05, 1], worn: 0, fade: 0 });
  return g;
}

function signBook(): readonly Part[] {
  return sign((g) => {
    const box = (color: string, at: Triple, size: Triple, turn: Triple = [0, 0, 0]) =>
      block(g, shapes.box, { color, at, size, turn, worn: 0.02 });
    const { book, page, line } = palette.hollowRoots;
    for (const side of [-1, 1]) {
      box(book, [side * 0.38, 0, 0.12], [0.8, 1.12, 0.08], [0, side * -0.16, 0]);
      box(page, [side * 0.37, 0.02, 0.19], [0.7, 0.98, 0.1], [0, side * -0.2, 0]);
      for (const y of [0.28, 0.08, -0.12, -0.32])
        box(line, [side * 0.38, y, 0.25], [0.44, 0.07, 0.04], [0, side * -0.2, 0]);
    }
  });
}
function step(): Group {
  const g = new Group();
  block(g, shapes.cylinder, {
    color: bark,
    at: [0, -0.22, 0],
    size: [0.27, 3.6, 0.3],
    turn: [0, 0, Math.PI / 2],
    ends: palette.crateWood[1],
  });
  slab(g, earth, [0, -0.4, 0.1], [3.5, 0.5, 0.56]);
  return g;
}

/** How long half of a bridge of roots is. */
export const HALF_BRIDGE = 2.55;
/** All of them, made once. */
export const rootParts = (models: Models): ReadonlyMap<HallThing, readonly Part[]> =>
  (made ??= new Map(makeAll(models)));
let made: Map<HallThing, readonly Part[]> | undefined;
function makeAll(models: Models): [HallThing, readonly Part[]][] {
  const lit = (g: Group, places: Parameters<typeof fungi>[1]) => (fungi(g, places), g);
  const withMushrooms = () => {
    const g = wall(9);
    for (const [x, size] of [
      [-1.1, 1.9],
      [-0.5, 1.2],
      [0.9, 1.5],
    ] as const) {
      const one = models.make('mushroom', size);
      one.position.set(x, 0, 0.95);
      g.add(one);
    }
    return g;
  };
  const { cloth } = palette.halls.cellar;
  return [
    ['wall', bake(wall(3))],
    ['window', bake(wall(8))],
    ['arch', bake(withMushrooms())],
    ['niche', bake(lit(wall(14), [[-0.9, 1.5, 1.3], [-0.4, 2.1, 1], [-1.2, 2.5, 0.8], [1.1, 1.1, 0.9]]))], // prettier-ignore
    // Storeys above the first, where nobody comes close.
    ['aloft', bake(wall(3, 0, true))],
    ['lofty', bake(wall(5, 1.7, true))],
    ['door', bake(gateway())],
    ['post', bake(column())],
    ['shelf', bake(shelf())],
    ['lantern', bake(bulb())],
    ['hedge', bake(thorns(4, [darkBark, thornTip], 1.7))],
    ['thorn', bake(thorns(6, [thorny, thornTip], 1.9))],
    ['bridgeHalf', bake(weave(HALF_BRIDGE))],
    ['causeway', bake(causeway(6.2))],
    ['bloom', bake(flower(true))],
    ['bud', bake(flower(false))],
    ['seed', bake(seed())],
    ['tree', bake(tree())],
    ['heart', bake(heart())],
    ['bough', bake(bough())],
    ['vein', bake(vein())],
    ['step', bake(step())],
    ['signGuard', sign((g) => roundShield(g, 0.72, 0.12, [cloth[0], cloth[1]]))],
    ['signBook', signBook()],
    [
      'shield',
      bake(
        (() => {
          const g = new Group();
          roundShield(g, 0.95, 0, [cloth[0], cloth[1]]);
          return g;
        })(),
      ),
    ],
  ];
}

// ---------- The ground ----------

interface Soil {
  /** Paces from the middle to its edges, or a radius. */
  wide: number;
  deep: number;
  r?: number;
  /** Open ground from one side to the other, as a range of z. */
  gap?: readonly [from: number, to: number];
  /** Flat stones from the door to the next, as places. */
  path: readonly (readonly [x: number, z: number])[];
  seed: number;
}
const STEP = 1;
/** How deep it is under the bridges. */
const PIT = 6.5;
/** Earth with moss on it, and old flat stones in it. */
export function soil({ wide, deep: long, r, gap, path, seed: from }: Soil): readonly Part[] {
  const g = new Group();
  const rng = new Rng(from);
  const shape = new Shape();
  const [ground, green] = [new Color(earth), new Color(moss)];
  const at = (x: number, z: number): Color => {
    // Moss in patches, and bare earth where people walk.
    const patch =
      Math.sin(x * 0.55 + from) * Math.cos(z * 0.47 + from * 2) + Math.sin(x * 0.23 - z * 0.31 + from) * 0.8;
    const walked = path.some(([px, pz]) => Math.hypot(px - x, pz - z) < 1.6) ? 0.55 : 0;
    const k = Math.min(0.85, Math.max(0, patch * 0.75 + 0.15 - walked));
    return ground.clone().multiplyScalar(0.78).lerp(green, k);
  };
  const regions = gap
    ? ([
        [-long / 2, gap[0]],
        [gap[1], long / 2],
      ] as const)
    : ([[-long / 2, long / 2]] as const);
  const halfAt = (z: number) => (r ? Math.sqrt(Math.max(0, r * r - z * z)) : wide / 2);
  // One skin with colors that run into each other, so that nobody sees the squares it is made of.
  const points: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  for (const [z0, z1] of regions) {
    const rows = Math.max(1, Math.round((z1 - z0) / STEP));
    const count = Math.round(wide / STEP);
    const first = points.length / 3;
    for (let i = 0; i <= rows; i++) {
      const z = z0 + ((z1 - z0) * i) / rows;
      const half = halfAt(z);
      for (let k = 0; k <= count; k++) {
        const x = ((k / count) * 2 - 1) * half;
        const { r: red, g: greens, b: blue } = at(x, z).multiplyScalar(rng.range(0.93, 1.07));
        points.push(x, -0.02, z);
        colors.push(red, greens, blue);
        if (!i || !k) continue;
        const here = first + i * (count + 1) + k;
        const above = here - count - 1;
        index.push(above - 1, here - 1, here, above - 1, here, above);
      }
    }
  }
  const skin = new BufferGeometry();
  skin.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  skin.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  skin.setIndex(index);
  skin.computeVertexNormals();
  g.add(new Mesh(skin, paint));
  // Old stones on the way, sunk into the moss.
  for (const [x, z] of path) {
    const size = rng.range(0.5, 0.85);
    const sides = rng.int(6, 8);
    const turn = rng.range(0, 6);
    const [px, pz] = [x + rng.range(-0.35, 0.35), z + rng.range(-0.3, 0.3)];
    const corner = (i: number, k: number, y: number): Triple => {
      const a = turn - (i / sides) * Math.PI * 2;
      const far = size * k * (0.86 + 0.14 * Math.sin(i * 2.3 + turn));
      return [px + Math.cos(a) * far, y, pz + Math.sin(a) * far];
    };
    const color = shaded(palette.halls.roots.floor, rng.range(0.8, 1.02));
    shape.fan(
      Array.from({ length: sides }, (_, i) => corner(i, 0.9, 0.035)),
      color,
    );
    for (let i = 0; i < sides; i++)
      shape.quad(
        corner(i, 0.9, 0.035),
        corner(i, 1, -0.03),
        corner(i + 1, 1, -0.03),
        corner(i + 1, 0.9, 0.035),
        color.clone().multiplyScalar(0.6),
      );
  }
  if (gap) pit(shape, gap, r ?? wide / 2, rng);
  g.add(new Mesh(shape.done(), paint));
  return bake(g);
}
/** Earth that goes down into the dark, with something that gives light far below. */
function pit(shape: Shape, [z0, z1]: readonly [number, number], r: number, rng: Rng): void {
  const rows = [-0.02, -0.5, -1.6, -3.4, -PIT] as const;
  const shade = [0.72, 0.5, 0.28, 0.14, 0.1] as const;
  for (const [z, way] of [
    [z0, 1],
    [z1, -1],
  ] as const) {
    const count = Math.ceil(r * 2);
    const bulge = (i: number, row: number) =>
      z + way * (row ? Math.sin(i * 1.7 + row * 2) * 0.16 + 0.05 * row : 0);
    for (let i = 0; i < count; i++)
      for (let row = 0; row < rows.length - 1; row++) {
        const [x0, x1] = [-r + (i / count) * 2 * r, -r + ((i + 1) / count) * 2 * r];
        const color = shaded(earth, shade[row]! * rng.range(0.88, 1.12));
        const a: Triple = [x0, rows[row]!, bulge(i, row)];
        const b: Triple = [x1, rows[row]!, bulge(i + 1, row)];
        const c: Triple = [x1, rows[row + 1]!, bulge(i + 1, row + 1)];
        const d: Triple = [x0, rows[row + 1]!, bulge(i, row + 1)];
        if (way > 0) shape.quad(a, d, c, b, color);
        else shape.quad(a, b, c, d, color);
      }
  }
  // And the earth under the walls where it ends.
  for (const x of [-r, r])
    for (let row = 0; row < rows.length - 1; row++) {
      const [high, low] = [rows[row]! + (row ? 0 : 0.3), rows[row + 1]!];
      const color = shaded(earth, shade[row]! * 0.8);
      const [a, b] = x < 0 ? [z1 + 0.5, z0 - 0.5] : [z0 - 0.5, z1 + 0.5];
      shape.quad([x, high, a], [x, low, a], [x, low, b], [x, high, b], color);
    }
  const low = new Color(palette.hollowRoots.below);
  shape.quad([-r, -PIT, z0 - 0.5], [-r, -PIT, z1 + 0.5], [r, -PIT, z1 + 0.5], [r, -PIT, z0 - 0.5], low);
  // Mushrooms on the bottom.
  for (let i = 0; i < 46; i++) {
    const [x, z] = [rng.range(-r, r), rng.range(z0 + 0.4, z1 - 0.4)];
    const size = rng.range(0.12, 0.42);
    shape.fan(
      Array.from({ length: 7 }, (_, k): Triple => {
        const a = (-k / 7) * Math.PI * 2;
        return [x + Math.cos(a) * size, -PIT + 0.3 + size, z + Math.sin(a) * size];
      }),
      shaded(i % 3 ? fungusDeep : fungus, rng.range(0.7, 1.4)),
    );
  }
}
