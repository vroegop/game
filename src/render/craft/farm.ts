import { ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, OctahedronGeometry } from 'three';
import { CROP_IDS, TIER, type CropId, type Tier } from '../../core/data';
import { Rng } from '../../core/rng';
import { bake, build, type Part } from '../engine/geometry';
import { palette } from '../palette';
import { block, shapes } from './block';

const { crops, soil, wood, woodEnd, post, stone } = palette;
const TURN = Math.PI * 2;
// A field has hundreds of plants, so they have as few corners as they can.
const leaf = new ConeGeometry(1, 1, 3, 1, true).translate(0, 0.5, 0);
const root = new ConeGeometry(1, 1, 5).rotateX(Math.PI);
const lump = new OctahedronGeometry(1);
const bush = new IcosahedronGeometry(1, 0);
const round = new IcosahedronGeometry(1, 1);
const stick = new CylinderGeometry(1, 1, 1, 4, 1, true).translate(0, 0.5, 0);
const disc = new CylinderGeometry(1, 1, 1, 14);
const bowlShape = new CylinderGeometry(1, 0.62, 1, 12);

/** Where the earth in a bed ends. */
export const EARTH = 0.2;
const ROWS = [-0.52, 0, 0.52] as const;

// ---------- Beds ----------

/** A bed with low planks around it, and earth that nobody worked yet. */
function bed(g: Group): void {
  for (const k of [-1, 1]) {
    block(g, shapes.box, { color: wood[0], at: [0, 0.12, k * 0.88], size: [1.86, 0.24, 0.1] });
    block(g, shapes.box, { color: wood[1], at: [k * 0.88, 0.12, 0], size: [0.1, 0.24, 1.7] });
  }
  for (const x of [-0.88, 0.88])
    for (const z of [-0.88, 0.88])
      block(g, shapes.box, { color: post, ends: woodEnd, at: [x, 0.15, z], size: [0.17, 0.32, 0.17] });
  block(g, shapes.box, { color: soil.dry, at: [0, 0.07, 0], size: [1.7, 0.16, 1.7] });
}
/** Grass and a pebble on earth that waits for a hoe. */
function weeds(g: Group): void {
  for (const [x, z] of [
    [-0.45, 0.35],
    [0.4, -0.4],
    [0.1, 0.1],
  ] as const)
    tuft(g, x, z, 0.24, 0.05, crops.weed, 0.13);
  block(g, lump, { color: stone[0], at: [0.48, 0.17, 0.42], size: [0.11, 0.07, 0.09] });
}
/** Loose earth with stones and leaves around it, under a wild crop. Without it nobody would see one in the grass. */
function mound(g: Group): void {
  block(g, new CylinderGeometry(0.72, 1, 1, 9), {
    color: soil.tilled[0],
    at: [0, 0.07, 0],
    size: [1, 0.16, 0.95],
  });
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3 + 0.4;
    const at = [Math.cos(a) * 0.95, 0.08, Math.sin(a) * 0.92] as const;
    if (i % 2) block(g, lump, { color: stone[i % 3]!, at, size: [0.16, 0.12, 0.13] });
    else tuft(g, at[0], at[2], 0.42, 0.09, crops.dark, 0.02);
  }
}
function ridges(g: Group, colors: readonly [string, string]): void {
  block(g, shapes.box, { color: colors[1], at: [0, 0.09, 0], size: [1.69, 0.16, 1.69] });
  for (const z of ROWS)
    block(g, new CylinderGeometry(1, 1, 1, 6), {
      color: colors[0],
      at: [0, 0.13, z],
      size: [0.21, 1.6, 0.21],
      turn: [Math.PI / 6, 0, Math.PI / 2],
    });
}
/** Leaves that come out of one point. */
function tuft(g: Group, x: number, z: number, height: number, width: number, color: string, y = 0.27): void {
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TURN + x * 5 + z * 3;
    const lean = 0.42;
    block(g, leaf, {
      color,
      at: [x, y, z],
      size: [width, height * (1 - i * 0.12), width],
      turn: [Math.cos(a) * lean, 0, Math.sin(a) * lean],
    });
  }
}

// ---------- What grows ----------

/** Three rows of three, a little out of line. */
function each(
  seed: number,
  plant: (x: number, z: number, rng: Rng) => void,
  columns: readonly number[] = ROWS,
) {
  const rng = new Rng(seed);
  for (const z of ROWS) for (const x of columns) plant(x + rng.next() * 0.1 - 0.05, z, rng);
}
const PLANTS: Record<CropId, (g: Group, ripe: boolean) => void> = {
  carrot: (g, ripe) =>
    each(1, (x, z) => {
      if (ripe) block(g, root, { color: crops.carrot, at: [x, 0.3, z], size: [0.11, 0.22, 0.11] });
      tuft(g, x, z, ripe ? 0.52 : 0.36, 0.075, ripe ? crops.leaf : crops.young, ripe ? 0.38 : 0.27);
    }),
  potato: (g, ripe) =>
    each(2, (x, z, rng) => {
      const size = ripe ? 0.23 : 0.17;
      block(g, bush, {
        color: ripe ? crops.dark : crops.young,
        at: [x, 0.28 + size * 0.7, z],
        size: [size, size * 0.85, size],
        turn: [0, rng.next() * 3, 0],
      });
      if (!ripe) return;
      block(g, lump, { color: palette.white, at: [x + 0.03, 0.62, z], size: [0.06, 0.05, 0.06] });
      block(g, lump, { color: crops.potato, at: [x + 0.2, 0.31, z + 0.1], size: [0.11, 0.08, 0.09] });
    }),
  onion: (g, ripe) =>
    each(3, (x, z) => {
      if (ripe) block(g, bush, { color: crops.onion, at: [x, 0.34, z], size: [0.13, 0.12, 0.13] });
      tuft(g, x, z, ripe ? 0.58 : 0.4, 0.05, ripe ? crops.reed : crops.young, ripe ? 0.4 : 0.27);
    }),
  tomato: (g, ripe) =>
    each(
      4,
      (x, z, rng) => {
        const top = ripe ? 0.85 : 0.5;
        block(g, stick, { color: palette.stick, at: [x, 0.2, z], size: [0.025, top + 0.12, 0.025] });
        block(g, bush, {
          color: ripe ? crops.leaf : crops.young,
          at: [x, 0.25 + top / 2, z],
          size: [ripe ? 0.2 : 0.14, top / 2, ripe ? 0.2 : 0.14],
          turn: [0, rng.next() * 3, 0],
        });
        if (!ripe) return;
        for (const [a, y] of [
          [0.6, 0.45],
          [2.4, 0.62],
          [-1, 0.75],
        ] as const)
          block(g, lump, {
            color: crops.tomato,
            at: [x + Math.cos(a) * 0.2, y, z + Math.sin(a) * 0.2],
            size: [0.12, 0.12, 0.12],
          });
      },
      [-0.42, 0.42],
    ),
  wheat: (g, ripe) =>
    each(
      5,
      (x, z, rng) => {
        const color = ripe ? crops.wheat[0] : crops.young;
        const height = ripe ? 0.72 + rng.next() * 0.14 : 0.46;
        for (const k of [-1, 1]) {
          const at = [x + k * 0.06, 0.24, z + k * 0.09] as const;
          block(g, leaf, { color, at, size: [0.045, height, 0.045], turn: [k * 0.1, 0, -k * 0.08] });
          if (!ripe) continue;
          block(g, lump, {
            color: crops.wheat[1],
            at: [at[0] + k * 0.05, 0.24 + height, at[2] + k * 0.07],
            size: [0.055, 0.16, 0.055],
            turn: [k * 0.2, 0, -k * 0.16],
          });
        }
      },
      [-0.6, -0.2, 0.2, 0.6],
    ),
  pumpkin: (g, ripe) => {
    for (const [x, z, size] of [
      [-0.5, -0.42, 0.2],
      [0.55, -0.35, 0.17],
      [-0.52, 0.48, 0.18],
      [0.5, 0.5, 0.2],
    ] as const)
      block(g, bush, { color: crops.dark, at: [x, 0.32, z], size: [size * 1.4, size * 0.45, size * 1.4] });
    if (ripe) pumpkinShape(g, 0, 0.2, 0, 0.62);
    else {
      block(g, bush, { color: crops.young, at: [0, 0.4, 0], size: [0.24, 0.18, 0.24] });
      block(g, lump, { color: crops.wheat[1], at: [0.12, 0.58, 0.1], size: [0.1, 0.07, 0.1] });
    }
  },
};
/** Six ribs and a stalk. `y` is the ground. */
function pumpkinShape(g: Group, x: number, y: number, z: number, r: number): void {
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TURN;
    block(g, bush, {
      color: crops.pumpkin[i % 2]!,
      at: [x + Math.cos(a) * r * 0.45, y + r * 0.62, z + Math.sin(a) * r * 0.45],
      size: [r * 0.55, r * 0.68, r * 0.55],
      turn: [0, a, 0],
    });
  }
  block(g, shapes.cylinder, {
    color: crops.dark,
    at: [x, y + r * 1.38, z],
    size: [r * 0.12, r * 0.4, r * 0.12],
    turn: [0.2, 0, 0.25],
  });
}

/** Everything that lies or stands in a bed. */
export type FarmLook =
  'mound' | 'weeds' | 'tilled' | 'wet' | 'seeds' | 'sprouts' | `${CropId}Young` | `${CropId}Ripe`;
export function farmLooks(): [FarmLook, readonly Part[]][] {
  const made = (fill: (g: Group) => void) => {
    const g = new Group();
    fill(g);
    return bake(g);
  };
  return [
    ['mound', made(mound)],
    ['weeds', made(weeds)],
    ['tilled', made((g) => ridges(g, soil.tilled))],
    ['wet', made((g) => ridges(g, soil.wet))],
    [
      'seeds',
      made((g) =>
        each(7, (x, z) =>
          block(g, lump, { color: crops.seed, at: [x, 0.335, z], size: [0.055, 0.04, 0.055] }),
        ),
      ),
    ],
    [
      'sprouts',
      made((g) =>
        each(8, (x, z) => {
          for (const k of [-1, 1])
            block(g, leaf, {
              color: crops.young,
              at: [x, 0.31, z],
              size: [0.06, 0.2, 0.035],
              turn: [0, 0, k * 0.75],
            });
        }),
      ),
    ],
    ...CROP_IDS.flatMap((id): [FarmLook, readonly Part[]][] => [
      [`${id}Young`, made((g) => PLANTS[id](g, false))],
      [`${id}Ripe`, made((g) => PLANTS[id](g, true))],
    ]),
  ];
}

// ---------- Things to build ----------

export type FarmPiece = 'field' | 'well' | 'scarecrow';
const builtParts = new Map<FarmPiece, readonly Part[]>();
export function farmPiece(id: FarmPiece): readonly Part[] {
  let parts = builtParts.get(id);
  if (!parts) {
    const g = new Group();
    ({ field: bed, well, scarecrow })[id](g);
    parts = bake(g);
    builtParts.set(id, parts);
  }
  return parts;
}
/** A bed with carrots, for its picture. */
export function pictureOfField(): Group {
  const g = new Group();
  bed(g);
  ridges(g, soil.tilled);
  PLANTS.carrot(g, true);
  return build(bake(g));
}

function well(g: Group): void {
  const rng = new Rng(3);
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 9; i++) {
      const a = ((i + (row % 2) / 2) / 9) * TURN;
      block(g, shapes.box, {
        color: stone[Math.floor(rng.next() * 3)]!,
        at: [Math.cos(a) * 0.62, 0.13 + row * 0.24, Math.sin(a) * 0.62],
        size: [0.24, 0.23, 0.42],
        turn: [0, -a, 0],
      });
    }
  block(g, disc, { color: palette.homeSea.shallow, at: [0, 0.52, 0], size: [0.54, 0.04, 0.54] });
  for (const x of [-0.72, 0.72])
    block(g, shapes.box, { color: post, at: [x, 0.95, 0], size: [0.13, 1.9, 0.13] });
  block(g, shapes.cylinder, {
    color: wood[2],
    ends: woodEnd,
    at: [0, 1.5, 0],
    size: [0.08, 1.7, 0.08],
    turn: [0, 0, Math.PI / 2],
  });
  const [tile, darker] = palette.styles.timber.roof;
  for (const k of [-1, 1])
    block(g, shapes.box, {
      color: k > 0 ? tile : darker,
      at: [0, 2.02, k * 0.34],
      size: [1.9, 0.1, 0.86],
      turn: [k * 0.62, 0, 0],
    });
  block(g, shapes.box, { color: palette.styles.timber.edge, at: [0, 2.26, 0], size: [1.96, 0.1, 0.16] });
  block(g, stick, { color: palette.binding, at: [0.1, 1, 0], size: [0.025, 0.5, 0.025] });
  block(g, bowlShape, { color: wood[0], ends: woodEnd, at: [0.1, 0.9, 0], size: [0.19, 0.28, 0.19] });
}

function scarecrow(g: Group): void {
  const { shirt, patch, straw, hat } = palette.scarecrow;
  block(g, shapes.cylinder, { color: post, at: [0, 0.8, 0], size: [0.07, 1.6, 0.07] });
  block(g, shapes.cylinder, {
    color: post,
    at: [0, 1.38, 0],
    size: [0.055, 1.7, 0.055],
    turn: [0, 0, Math.PI / 2],
  });
  block(g, new CylinderGeometry(0.72, 1, 1, 6), { color: shirt, at: [0, 1.16, 0], size: [0.33, 0.68, 0.22] });
  for (const k of [-1, 1]) {
    block(g, shapes.cylinder, {
      color: shirt,
      at: [k * 0.46, 1.38, 0],
      size: [0.12, 0.5, 0.12],
      turn: [0, 0, Math.PI / 2],
    });
    for (const a of [-0.5, 0, 0.5])
      block(g, leaf, {
        color: straw,
        at: [k * 0.68, 1.38, 0],
        size: [0.04, 0.26, 0.04],
        turn: [a, 0, -k * (Math.PI / 2)],
      });
    block(g, lump, { color: palette.dark, at: [k * 0.1, 1.86, 0.215], size: [0.045, 0.055, 0.03] });
  }
  for (const x of [-0.2, 0, 0.2])
    block(g, leaf, { color: straw, at: [x, 0.86, 0], size: [0.07, 0.24, 0.07], turn: [Math.PI, 0, x] });
  block(g, shapes.box, {
    color: patch,
    at: [0.1, 1.08, 0.225],
    size: [0.17, 0.17, 0.03],
    turn: [-0.1, 0, 0.2],
  });
  block(g, round, { color: palette.sands.golden, at: [0, 1.82, 0], size: [0.25, 0.25, 0.23] });
  block(g, shapes.box, { color: palette.dark, at: [0, 1.73, 0.21], size: [0.17, 0.025, 0.03] });
  block(g, disc, { color: hat, at: [0, 1.98, 0], size: [0.44, 0.05, 0.44], turn: [0.08, 0, 0.06] });
  block(g, new CylinderGeometry(0.62, 1, 1, 8), { color: hat, at: [0, 2.13, 0], size: [0.23, 0.28, 0.23] });
  block(g, disc, { color: patch, at: [0, 2.04, 0], size: [0.235, 0.07, 0.235] });
}

// ---------- Goods ----------

const made = (fill: (g: Group) => void): Group => {
  const g = new Group();
  fill(g);
  return new Group().add(build(bake(g)));
};
const GOODS: Record<CropId | 'flour', (g: Group) => void> = {
  carrot(g) {
    const turn = [0, 0.4, Math.PI / 2 + 0.05] as const;
    block(g, new ConeGeometry(1, 1, 8), {
      color: crops.carrot,
      at: [-0.12, 0.17, 0],
      size: [0.17, 0.75, 0.17],
      turn,
    });
    for (const k of [-1, 0, 1])
      block(g, leaf, {
        color: k ? crops.leaf : crops.dark,
        at: [0.22, 0.17, -0.14],
        size: [0.07, 0.42, 0.07],
        turn: [k * 0.4, 0.4, -Math.PI / 2 + k * 0.3],
      });
  },
  potato(g) {
    block(g, round, {
      color: crops.potato,
      at: [-0.12, 0.19, 0.05],
      size: [0.3, 0.19, 0.22],
      turn: [0, 0.4, 0],
    });
    block(g, round, {
      color: crops.potatoDark,
      at: [0.26, 0.15, -0.12],
      size: [0.21, 0.15, 0.17],
      turn: [0, 1, 0],
    });
    for (const [x, z] of [
      [-0.2, 0.22],
      [0.0, 0.16],
    ] as const)
      block(g, lump, { color: palette.stick, at: [x, 0.28, z], size: [0.03, 0.02, 0.03] });
  },
  onion(g) {
    block(g, round, { color: crops.onion, at: [0, 0.24, 0], size: [0.27, 0.24, 0.27] });
    block(g, new ConeGeometry(1, 1, 6), {
      color: crops.onionTip,
      at: [0, 0.53, 0],
      size: [0.09, 0.26, 0.09],
    });
    block(g, lump, { color: crops.seed, at: [0, 0.02, 0], size: [0.09, 0.04, 0.09] });
  },
  tomato(g) {
    for (const [x, z, r] of [
      [-0.16, 0.04, 0.25],
      [0.24, -0.1, 0.2],
    ] as const) {
      block(g, round, { color: crops.tomato, at: [x, r * 0.9, z], size: [r, r * 0.9, r] });
      for (let i = 0; i < 4; i++)
        block(g, leaf, {
          color: crops.leaf,
          at: [x, r * 1.72, z],
          size: [0.045, r * 0.75, 0.03],
          turn: [Math.cos((i / 4) * TURN) * 1.3, 0, Math.sin((i / 4) * TURN) * 1.3],
        });
    }
  },
  wheat(g) {
    const rng = new Rng(12);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TURN;
      const [x, z] = [Math.cos(a) * 0.05 * (i % 3), Math.sin(a) * 0.05 * (i % 3)];
      const lean = 0.12 + rng.next() * 0.16;
      const [tx, tz] = [Math.cos(a) * lean, Math.sin(a) * lean];
      block(g, stick, { color: crops.wheat[0], at: [x, 0, z], size: [0.03, 0.62, 0.03], turn: [tz, 0, -tx] });
      block(g, lump, {
        color: crops.wheat[1],
        at: [x + tx * 0.72, 0.74, z + tz * 0.72],
        size: [0.075, 0.2, 0.075],
        turn: [tz, 0, -tx],
      });
    }
    block(g, disc, { color: palette.binding, at: [0, 0.32, 0], size: [0.16, 0.09, 0.16] });
  },
  pumpkin: (g) => pumpkinShape(g, 0, 0, 0, 0.42),
  flour(g) {
    const { sack, tie } = palette.flour;
    block(g, round, { color: sack, at: [0, 0.27, 0], size: [0.3, 0.29, 0.24] });
    block(g, new CylinderGeometry(1, 0.55, 1, 7), {
      color: sack,
      at: [0, 0.62, 0],
      size: [0.17, 0.16, 0.15],
    });
    block(g, disc, { color: tie, at: [0, 0.54, 0], size: [0.125, 0.06, 0.115] });
    block(g, lump, { color: crops.wheat[1], at: [0, 0.29, 0.225], size: [0.07, 0.12, 0.03] });
  },
};
export const harvestGood = (id: CropId | 'flour'): Group => made(GOODS[id]);

/** A small open bag of seeds. What grows out of them looks over its edge. */
export function cropSeeds(id: CropId): Group {
  const { cloth, rim, inside } = palette.seedBag;
  const all = made((g) => {
    block(g, round, { color: cloth, at: [0, 0.24, 0], size: [0.38, 0.27, 0.34] });
    block(g, new CylinderGeometry(1, 0.72, 1, 9), {
      color: cloth,
      at: [0, 0.48, 0],
      size: [0.36, 0.2, 0.32],
    });
    block(g, new CylinderGeometry(1, 0.9, 1, 9), { color: rim, at: [0, 0.6, 0], size: [0.4, 0.09, 0.36] });
    block(g, disc, { color: inside, at: [0, 0.645, 0], size: [0.32, 0.02, 0.28] });
    for (const [x, z] of [
      [0.46, 0.22],
      [0.34, 0.4],
      [-0.42, 0.32],
    ] as const)
      block(g, lump, { color: crops.seed, at: [x, 0.05, z], size: [0.09, 0.055, 0.06] });
  });
  const crop = harvestGood(id);
  crop.scale.setScalar(0.8);
  crop.rotation.z = id === 'carrot' ? 0.9 : 0;
  crop.position.set(0, id === 'carrot' ? 0.62 : 0.56, 0);
  return new Group().add(build(bake(new Group().add(all, crop))));
}

// ---------- Meals ----------

function bowl(g: Group, color: string): void {
  block(g, bowlShape, { color: wood[2], ends: post, at: [0, 0.17, 0], size: [0.46, 0.34, 0.46] });
  block(g, disc, { color: wood[0], at: [0, 0.34, 0], size: [0.48, 0.05, 0.48] });
  block(g, disc, { color, at: [0, 0.362, 0], size: [0.4, 0.03, 0.4] });
}
const float = (g: Group, color: string, x: number, z: number, size: readonly [number, number, number]) =>
  block(g, bush, { color, at: [x, 0.39, z], size, turn: [0.3, x * 9, 0.2] });
function pie(g: Group, filling: string): void {
  const { crust, crustLight } = palette.meals;
  block(g, disc, {
    color: palette.plate[1],
    ends: palette.plate[0],
    at: [0, 0.04, 0],
    size: [0.6, 0.07, 0.6],
  });
  block(g, new CylinderGeometry(1, 0.84, 1, 14), { color: crust, at: [0, 0.18, 0], size: [0.5, 0.24, 0.5] });
  block(g, disc, { color: filling, at: [0, 0.3, 0], size: [0.44, 0.03, 0.44] });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TURN;
    block(g, bush, {
      color: crustLight,
      at: [Math.cos(a) * 0.46, 0.31, Math.sin(a) * 0.46],
      size: [0.11, 0.07, 0.11],
    });
  }
}
const MEALS = {
  carrotsoup: (g: Group) => {
    bowl(g, palette.meals.carrotsoup);
    for (const [x, z] of [
      [-0.15, 0.1],
      [0.16, 0.14],
      [0.02, -0.16],
    ] as const)
      block(g, disc, { color: crops.carrot, at: [x, 0.39, z], size: [0.085, 0.04, 0.085] });
    float(g, crops.leaf, 0.05, 0.02, [0.09, 0.03, 0.05]);
  },
  minerstew: (g: Group) => {
    bowl(g, palette.meals.stew);
    float(g, crops.potato, -0.16, 0.08, [0.13, 0.09, 0.1]);
    float(g, crops.potato, 0.17, -0.08, [0.12, 0.09, 0.1]);
    float(g, crops.onion, 0.1, 0.19, [0.09, 0.07, 0.09]);
    float(g, crops.leaf, -0.04, -0.17, [0.08, 0.03, 0.05]);
  },
  tomatosoup: (g: Group) => {
    bowl(g, crops.tomato);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.15;
      block(g, disc, {
        color: palette.plate[0],
        at: [Math.cos(a) * (0.05 + i * 0.04), 0.385, Math.sin(a) * (0.05 + i * 0.04)],
        size: [0.06, 0.02, 0.06],
      });
    }
    float(g, crops.leaf, -0.18, -0.12, [0.1, 0.035, 0.06]);
    float(g, crops.dark, -0.09, -0.17, [0.09, 0.035, 0.05]);
  },
  fisherpie: (g: Group) => {
    pie(g, crops.potato);
    const { back, fin } = palette.grilled;
    block(g, round, { color: back, at: [0.04, 0.35, 0], size: [0.2, 0.05, 0.1], turn: [0, 0.4, 0] });
    block(g, new ConeGeometry(1, 1, 3), {
      color: fin,
      at: [-0.2, 0.35, 0.1],
      size: [0.1, 0.14, 0.04],
      turn: [Math.PI / 2, 0, -Math.PI / 2 - 0.4],
    });
  },
  pumpkinpie: (g: Group) => {
    pie(g, crops.pumpkin[0]);
    block(g, bush, { color: palette.plate[0], at: [0, 0.37, 0], size: [0.15, 0.1, 0.15] });
    block(g, lump, { color: palette.plate[0], at: [0, 0.48, 0], size: [0.07, 0.09, 0.07] });
  },
  bread: (g: Group) => {
    const { crust, crustLight } = palette.meals;
    block(g, shapes.box, { color: wood[2], ends: woodEnd, at: [0, 0.03, 0], size: [1.05, 0.06, 0.66] });
    block(g, round, { color: crust, at: [0, 0.2, 0], size: [0.46, 0.2, 0.25] });
    for (const x of [-0.2, 0, 0.2])
      block(g, shapes.box, {
        color: crustLight,
        at: [x, 0.385 - Math.abs(x) * 0.15, 0],
        size: [0.06, 0.05, 0.24],
        turn: [0, 0.45, 0],
      });
  },
} satisfies Record<string, (this: void, g: Group) => void>;
export type HarvestMeal = keyof typeof MEALS;
export const harvestMeal = (id: HarvestMeal): Group => made(MEALS[id]);

// ---------- Tools ----------

const METAL: Partial<Record<Tier, readonly [string, string]>> = {
  [TIER.copper]: palette.blade.copper,
  [TIER.bronze]: palette.blade.bronze,
  [TIER.steel]: palette.blade.steel,
  [TIER.froststeel]: [palette.crystal[0], palette.crystal[1]],
  [TIER.embersteel]: palette.blade.embersteel,
  [TIER.starmetal]: palette.blade.starmetal,
};
/** The blade points to +x, the side that hits. */
export function hoe(tier: Tier): Group {
  const [light, dark] = METAL[tier] ?? palette.blade.iron;
  return made((g) => {
    block(g, shapes.cylinder, {
      color: palette.stick,
      ends: woodEnd,
      at: [0, 0.32, 0],
      size: [0.05, 1.5, 0.05],
    });
    block(g, shapes.box, { color: palette.grip, at: [0, -0.1, 0], size: [0.12, 0.22, 0.12] });
    block(g, shapes.box, { color: dark, at: [0.05, 1.03, 0], size: [0.24, 0.13, 0.13] });
    block(g, shapes.box, { color: dark, at: [0.24, 1.0, 0], size: [0.24, 0.07, 0.09], turn: [0, 0, -0.35] });
    block(g, shapes.box, { color: light, at: [0.38, 0.84, 0], size: [0.07, 0.34, 0.4], turn: [0, 0, 0.12] });
    if (tier >= TIER.steel) block(g, lump, { color: light, at: [0, 1.17, 0], size: [0.08, 0.1, 0.08] });
  });
}
/** Held by the handle on top, with the spout to +x. */
export function wateringCan(): Group {
  const { body, rim } = palette.can;
  return made((g) => {
    block(g, new CylinderGeometry(0.86, 1, 1, 10), {
      color: body,
      at: [0, -0.32, 0],
      size: [0.24, 0.4, 0.24],
    });
    block(g, disc, { color: rim, at: [0, -0.12, 0], size: [0.225, 0.05, 0.225] });
    block(g, disc, { color: rim, at: [0, -0.5, 0], size: [0.255, 0.05, 0.255] });
    for (const [x, turn] of [
      [-0.15, 0.35],
      [0.15, -0.35],
    ] as const)
      block(g, shapes.box, { color: rim, at: [x, -0.02, 0], size: [0.05, 0.24, 0.07], turn: [0, 0, -turn] });
    block(g, shapes.box, { color: rim, at: [0, 0.08, 0], size: [0.26, 0.05, 0.08] });
    block(g, shapes.cylinder, {
      color: body,
      at: [0.36, -0.24, 0],
      size: [0.05, 0.48, 0.05],
      turn: [0, 0, -0.85],
    });
    block(g, new CylinderGeometry(1, 0.4, 1, 8), {
      color: rim,
      at: [0.56, -0.07, 0],
      size: [0.12, 0.12, 0.12],
      turn: [0, 0, -0.85],
    });
  });
}
