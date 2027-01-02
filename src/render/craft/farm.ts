import {
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  OctahedronGeometry,
  type Object3D,
  TorusGeometry,
} from 'three';
import { CROP_IDS, TIER, type CropId, type Tier } from '../../core/data';
import { Rng } from '../../core/rng';
import { bake, build, type Part } from '../engine/geometry';
import type { Models } from '../engine/models';
import { dye, paint } from '../engine/paint';
import { palette } from '../palette';
import { block, faceted, shapes, smooth } from './block';
import { fieldShape, ROWS, type Earth } from './field';
import { bird, muttonLeg } from './game';
import { slab } from './cow';
import { cookedFish } from './fish';
import { sprig } from './leaves';

const { crops, soil, post, stone, woodEnd } = palette;
const TURN = Math.PI * 2;
// A field has hundreds of plants, so they have as few corners as they can.
const straw = new ConeGeometry(1, 1, 3, 1, true).translate(0, 0.5, 0);
const root = smooth(new ConeGeometry(1, 1, 5).rotateX(Math.PI));
const lump = smooth(new OctahedronGeometry(1));
const pebble = faceted(new OctahedronGeometry(1));
const bush = smooth(new IcosahedronGeometry(1, 0));
const round = new IcosahedronGeometry(1, 1);
const stick = new CylinderGeometry(1, 1, 1, 4, 1, true).translate(0, 0.5, 0);
const disc = new CylinderGeometry(1, 1, 1, 14);

/** What grows is made for earth this much higher than it lies. */
export const SINKS = 0.07;

// ---------- Earth ----------

/** Grass and a pebble on earth that waits for a hoe. */
function weeds(g: Group): void {
  for (const [x, z] of [
    [-0.45, 0.35],
    [0.4, -0.4],
    [0.1, 0.1],
  ] as const)
    tuft(g, x, z, 0.24, 0.05, crops.weed, 0.13);
  block(g, pebble, { color: stone[0], at: [0.48, 0.17, 0.42], size: [0.11, 0.07, 0.09] });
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
    if (i % 2) block(g, pebble, { color: stone[i % 3]!, at, size: [0.16, 0.12, 0.13] });
    else tuft(g, at[0], at[2], 0.42, 0.09, crops.dark, 0.02);
  }
}
/** Leaves that come out of one point. */
function tuft(g: Group, x: number, z: number, height: number, width: number, color: string, y = 0.27): void {
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TURN + x * 5 + z * 3;
    const lean = 0.42;
    block(g, sprig, {
      color,
      at: [x, y, z],
      size: [width, height * (1 - i * 0.12), width],
      turn: [Math.cos(a) * lean, 0, Math.sin(a) * lean],
      fade: 0.25,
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
const PLANTS: Record<CropId, (g: Group, ripe: boolean, models: Models) => void> = {
  carrot: (g, ripe) =>
    each(1, (x, z) => {
      if (ripe) block(g, root, { color: crops.carrot, at: [x, 0.3, z], size: [0.11, 0.22, 0.11] });
      tuft(g, x, z, ripe ? 0.5 : 0.36, 0.09, ripe ? crops.leaf : crops.young, ripe ? 0.38 : 0.27);
    }),
  potato: (g, ripe) =>
    each(2, (x, z, rng) => {
      const [n, size] = ripe ? [5, 0.38] : [3, 0.27];
      const turn = rng.next() * 3;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TURN + turn;
        const lean = i % 2 ? 0.95 : 0.6;
        block(g, sprig, {
          color: ripe ? crops.potatoLeaf : crops.young,
          at: [x, 0.25, z],
          size: [size * 0.4, size, size * 0.4],
          turn: [Math.cos(a) * lean, 0, Math.sin(a) * lean],
          fade: 0.25,
        });
      }
      if (!ripe) return;
      block(g, lump, { color: palette.white, at: [x + 0.02, 0.58, z], size: [0.07, 0.055, 0.07] });
      block(g, lump, { color: crops.potato, at: [x + 0.2, 0.31, z + 0.1], size: [0.11, 0.08, 0.09] });
    }),
  onion: (g, ripe) =>
    each(3, (x, z) => {
      if (ripe) block(g, bush, { color: crops.onion, at: [x, 0.34, z], size: [0.13, 0.12, 0.13] });
      tuft(g, x, z, ripe ? 0.58 : 0.4, 0.055, ripe ? crops.reed : crops.young, ripe ? 0.4 : 0.27);
    }),
  cotton: (g, ripe) =>
    each(
      9,
      (x, z, rng) => {
        block(g, stick, { color: palette.stick, at: [x, 0.22, z], size: [0.03, ripe ? 0.5 : 0.24, 0.03] });
        block(g, bush, {
          color: ripe ? crops.dark : crops.young,
          at: [x, ripe ? 0.5 : 0.42, z],
          size: ripe ? [0.23, 0.2, 0.23] : [0.15, 0.14, 0.15],
          turn: [0, rng.next() * 3, 0],
        });
        if (!ripe) return;
        for (const [a, y, size] of [
          [0.5, 0.56, 0.125],
          [2.7, 0.64, 0.115],
          [4.4, 0.52, 0.11],
          [1.4, 0.78, 0.13],
        ] as const)
          block(g, lump, {
            color: crops.cotton,
            at: [x + Math.cos(a) * 0.17, y, z + Math.sin(a) * 0.17],
            size: [size, size, size],
            fade: 0.05,
          });
      },
      [-0.5, 0.5],
    ),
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
      [-0.5, 0.5],
    ),
  wheat: (g, ripe) =>
    each(
      5,
      (x, z, rng) => {
        const color = ripe ? crops.wheat[0] : crops.young;
        const height = ripe ? 0.72 + rng.next() * 0.14 : 0.46;
        for (const k of [-1, 1]) {
          const at = [x + k * 0.06, 0.24, z + k * 0.09] as const;
          block(g, straw, { color, at, size: [0.045, height, 0.045], turn: [k * 0.1, 0, -k * 0.08] });
          if (!ripe) continue;
          block(g, lump, {
            color: crops.wheat[1],
            at: [at[0] + k * 0.05, 0.24 + height, at[2] + k * 0.07],
            size: [0.055, 0.16, 0.055],
            turn: [k * 0.2, 0, -k * 0.16],
            fade: 0.2,
          });
        }
      },
      [-0.75, -0.25, 0.25, 0.75],
    ),
  pumpkin: (g, ripe, models) => {
    for (const [x, z, size] of [
      [-0.5, -0.42, 0.2],
      [0.55, -0.35, 0.17],
      [-0.52, 0.48, 0.18],
      [0.5, 0.5, 0.2],
    ] as const)
      block(g, bush, { color: crops.dark, at: [x, 0.32, z], size: [size * 1.4, size * 0.45, size * 1.4] });
    if (ripe) {
      const pumpkin = models.make('pumpkin', 1.25);
      pumpkin.position.y = 0.2;
      g.add(pumpkin);
    } else {
      block(g, bush, { color: crops.young, at: [0, 0.4, 0], size: [0.24, 0.18, 0.24] });
      block(g, lump, { color: crops.wheat[1], at: [0.12, 0.58, 0.1], size: [0.1, 0.07, 0.1] });
    }
  },
};
/** Everything that lies or stands on the earth, which is made in `field.ts`. */
export type FarmLook = 'mound' | 'weeds' | 'seeds' | 'sprouts' | `${CropId}Young` | `${CropId}Ripe`;
export function farmLooks(models: Models): [FarmLook, readonly Part[]][] {
  const made = (fill: (g: Group) => void) => {
    const g = new Group();
    fill(g);
    return bake(g);
  };
  return [
    ['mound', made(mound)],
    ['weeds', made(weeds)],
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
            block(g, sprig, {
              color: crops.young,
              at: [x, 0.31, z],
              size: [0.06, 0.2, 0.05],
              turn: [0, 0, k * 0.75],
            });
        }),
      ),
    ],
    ...CROP_IDS.flatMap((id): [FarmLook, readonly Part[]][] => [
      [`${id}Young`, made((g) => PLANTS[id](g, false, models))],
      [`${id}Ripe`, made((g) => PLANTS[id](g, true, models))],
    ]),
  ];
}

// ---------- Things to build ----------

export type FarmPiece = 'field' | 'well' | 'scarecrow';
const builtParts = new Map<FarmPiece, readonly Part[]>();
export function farmPiece(models: Models, id: FarmPiece): readonly Part[] {
  let parts = builtParts.get(id);
  if (!parts) {
    const g = new Group();
    if (id === 'field') g.add(earth('dry'));
    else if (id === 'scarecrow') scarecrow(g);
    else g.add(models.make('homeWell', 2.8));
    parts = bake(g);
    builtParts.set(id, parts);
  }
  return parts;
}
/** One patch of earth. */
const earth = (look: Earth) => new Mesh(fieldShape([{ x: 0, z: 0, earth: look, rise: 1 }]), paint);
/** A patch with carrots, for its picture. */
export function pictureOfField(models: Models): Group {
  const g = new Group();
  const plants = new Group();
  PLANTS.carrot(plants, true, models);
  plants.position.y = -SINKS;
  g.add(earth('tilled'), plants);
  return build(bake(g));
}

function scarecrow(g: Group): void {
  const { shirt, patch, straw: hay, hat } = palette.scarecrow;
  block(g, shapes.cylinder, { color: post, at: [0, 0.8, 0], size: [0.07, 1.6, 0.07] });
  block(g, shapes.cylinder, {
    color: post,
    at: [0, 1.38, 0],
    size: [0.055, 1.7, 0.055],
    turn: [0, 0, Math.PI / 2],
  });
  block(g, new CylinderGeometry(0.72, 1, 1, 9), { color: shirt, at: [0, 1.16, 0], size: [0.33, 0.68, 0.22] });
  for (const k of [-1, 1]) {
    block(g, shapes.cylinder, {
      color: shirt,
      at: [k * 0.46, 1.38, 0],
      size: [0.12, 0.5, 0.12],
      turn: [0, 0, Math.PI / 2],
    });
    for (const a of [-0.5, 0, 0.5])
      block(g, straw, {
        color: hay,
        at: [k * 0.68, 1.38, 0],
        size: [0.04, 0.26, 0.04],
        turn: [a, 0, -k * (Math.PI / 2)],
      });
    block(g, lump, { color: palette.dark, at: [k * 0.09, 1.85, 0.22], size: [0.045, 0.055, 0.03] });
  }
  for (const x of [-0.2, 0, 0.2])
    block(g, straw, { color: hay, at: [x, 0.86, 0], size: [0.07, 0.24, 0.07], turn: [Math.PI, 0, x] });
  block(g, shapes.box, {
    color: patch,
    at: [0.1, 1.08, 0.225],
    size: [0.17, 0.17, 0.03],
    turn: [-0.1, 0, 0.2],
  });
  block(g, round, { color: palette.sands.golden, at: [0, 1.82, 0], size: [0.25, 0.25, 0.23] });
  block(g, shapes.box, { color: palette.dark, at: [0, 1.73, 0.21], size: [0.17, 0.025, 0.03] });
  block(g, disc, { color: hat, at: [0, 2.02, -0.02], size: [0.44, 0.05, 0.44], turn: [-0.08, 0, 0.06] });
  block(g, new CylinderGeometry(0.62, 1, 1, 8), {
    color: hat,
    at: [0, 2.17, -0.03],
    size: [0.23, 0.28, 0.23],
  });
  block(g, disc, { color: patch, at: [0, 2.08, -0.03], size: [0.235, 0.07, 0.235] });
}

// ---------- Goods ----------

const made = (fill: (g: Group) => void): Group => {
  const g = new Group();
  fill(g);
  return new Group().add(build(bake(g)));
};
type Triple = readonly [number, number, number];
/** A KayKit model somewhere in a group. */
function add(g: Group, model: Object3D, at: Triple, turn: Triple = [0, 0, 0]): void {
  model.position.set(...at);
  model.rotation.set(...turn);
  g.add(model);
}
const GOODS: Record<CropId | 'flour', (g: Group, models: Models) => void> = {
  carrot: (g, models) => add(g, models.make('carrot', 0.72), [-0.02, 0.19, 0], [0, 0.4, -Math.PI / 2 - 0.05]),
  potato(g, models) {
    add(g, models.make('potato', 0.68), [-0.13, 0.22, 0.05], [Math.PI / 2, 0.2, 1.1]);
    add(g, models.make('potato', 0.5), [0.27, 0.16, -0.12], [Math.PI / 2, 0.3, -0.5]);
  },
  onion: (g, models) => add(g, models.make('onion', 0.72), [0, 0, 0]),
  cotton(g) {
    for (const [x, z, size, lean] of [
      [-0.2, 0.05, 1, 0.2],
      [0.27, -0.08, 0.8, -0.35],
    ] as const) {
      const one = new Group();
      block(one, stick, { color: crops.husk, at: [0, 0, 0], size: [0.035, 0.24, 0.035] });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TURN + 0.5;
        block(one, sprig, {
          color: crops.husk,
          at: [0, 0.2, 0],
          size: [0.13, 0.36, 0.1],
          turn: [Math.cos(a) * 0.85, 0, Math.sin(a) * 0.85],
        });
        block(one, round, {
          color: crops.cotton,
          at: [Math.cos(a + 0.8) * 0.13, 0.42, Math.sin(a + 0.8) * 0.13],
          size: [0.18, 0.17, 0.18],
          fade: 0.08,
        });
      }
      block(one, round, { color: crops.cotton, at: [0, 0.54, 0], size: [0.17, 0.16, 0.17], fade: 0.08 });
      one.scale.setScalar(size);
      one.rotation.z = lean;
      one.position.set(x, 0, z);
      g.add(one);
    }
  },
  tomato(g, models) {
    add(g, models.make('tomato', 0.66), [-0.16, 0, 0.04]);
    add(g, models.make('tomato', 0.52), [0.27, 0, -0.1], [0.12, 1, -0.16]);
  },
  wheat(g) {
    const rng = new Rng(12);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TURN;
      const [x, z] = [Math.cos(a) * 0.05 * (i % 3), Math.sin(a) * 0.05 * (i % 3)];
      const lean = 0.12 + rng.next() * 0.2;
      const [tx, tz] = [Math.cos(a) * lean, Math.sin(a) * lean];
      block(g, stick, {
        color: crops.wheat[0],
        at: [x, 0, z],
        size: [0.028, 0.62, 0.028],
        turn: [tz, 0, -tx],
      });
      block(g, lump, {
        color: crops.wheat[1],
        at: [x + tx * 0.72, 0.74, z + tz * 0.72],
        size: [0.07, 0.2, 0.07],
        turn: [tz, 0, -tx],
        fade: 0.2,
      });
      for (const k of [-1, 1])
        block(g, straw, {
          color: crops.wheat[1],
          at: [x + tx * 0.76, 0.76, z + tz * 0.76],
          size: [0.014, 0.28, 0.014],
          turn: [tz + k * 0.18, 0, -tx + k * 0.12],
        });
    }
    block(g, shapes.cylinder, { color: palette.scarecrow.patch, at: [0, 0.32, 0], size: [0.15, 0.09, 0.15] });
  },
  pumpkin: (g, models) => add(g, models.make('pumpkin', 0.95), [0, 0, 0]),
  flour(g, models) {
    const { sack } = palette.flour;
    add(g, build(dye(models.parts('sack'), () => sack)), [0, 0, 0.02]);
    block(g, lump, { color: crops.wheat[0], at: [0, 0.25, 0.235], size: [0.06, 0.12, 0.025] });
    for (const k of [-1, 1])
      block(g, lump, {
        color: crops.wheat[1],
        at: [k * 0.06, 0.2, 0.235],
        size: [0.035, 0.085, 0.022],
        turn: [0, 0, -k * 0.5],
      });
  },
};
export const harvestGood = (models: Models, id: CropId | 'flour'): Group => made((g) => GOODS[id](g, models));

/** A small open bag of seeds. What grows out of them looks over its edge. */
export function cropSeeds(models: Models, id: CropId): Group {
  const { cloth } = palette.seedBag;
  const crop = harvestGood(models, id);
  crop.scale.setScalar(0.66);
  const lies = id === 'carrot';
  return made((g) => {
    const bag = build(dye(models.parts('sack'), () => cloth));
    bag.scale.setScalar(1.12);
    g.add(bag);
    add(g, crop, [0, lies ? 0.8 : id === 'wheat' ? 0.32 : 0.52, 0], [0, 0, lies ? Math.PI / 2 - 0.25 : 0]);
    for (const [x, z] of [
      [0.42, 0.22],
      [0.3, 0.36],
      [-0.4, 0.3],
    ] as const)
      block(g, lump, {
        color: crops.seed,
        at: [x, 0.05, z],
        size: [0.085, 0.05, 0.055],
        turn: [0, x * 5, 0],
      });
  });
}

// ---------- Meals ----------

/** A wooden bowl with something in it. */
function bowl(g: Group, models: Models, color: string): void {
  const empty = build(dye(models.parts('bowl'), () => palette.mealBowl));
  empty.scale.setScalar(1.12);
  g.add(empty);
  block(g, disc, { color, at: [0, 0.26, 0], size: [0.45, 0.05, 0.45] });
}
const float = (g: Group, color: string, x: number, z: number, size: Triple) =>
  block(g, round, { color, at: [x, 0.305, z], size, turn: [0.3, x * 9, 0.2] });
/** A leaf that lies on top. */
const herb = (g: Group, x: number, z: number, long: number, y = 0.31) =>
  block(g, sprig, {
    color: crops.leaf,
    at: [x, y, z],
    size: [long * 0.3, long, long * 0.2],
    turn: [Math.PI / 2 - 0.2, 0, x * 9 + z * 5],
  });
const ring = new TorusGeometry(1, 0.17, 6, 20).rotateX(Math.PI / 2);
function pie(g: Group, models: Models, filling: string): void {
  const { crust, crustLight } = palette.meals;
  g.add(models.make('plate', 1.28));
  block(g, new CylinderGeometry(1, 0.8, 1, 18), { color: crust, at: [0, 0.18, 0], size: [0.5, 0.24, 0.5] });
  block(g, ring, { color: crustLight, at: [0, 0.3, 0], size: [0.45, 0.42, 0.45] });
  block(g, new CylinderGeometry(1, 1, 1, 18), { color: filling, at: [0, 0.3, 0], size: [0.42, 0.05, 0.42] });
  // Where thumbs pressed the edge.
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TURN;
    block(g, bush, {
      color: crustLight,
      at: [Math.cos(a) * 0.47, 0.315, Math.sin(a) * 0.47],
      size: [0.085, 0.07, 0.085],
    });
  }
}
const MEALS = {
  carrotsoup: (g: Group, models: Models) => {
    bowl(g, models, palette.meals.carrotsoup);
    add(g, models.make('carrotSlices', 0.62), [0.05, 0.245, 0], [0.1, 0.6, 0]);
    herb(g, 0.14, 0.1, 0.17);
    herb(g, 0.16, 0.12, 0.14);
  },
  minerstew: (g: Group, models: Models) => {
    bowl(g, models, palette.meals.stew);
    float(g, crops.potato, -0.16, 0.08, [0.13, 0.09, 0.1]);
    float(g, crops.potato, 0.17, -0.1, [0.12, 0.09, 0.1]);
    float(g, crops.onion, 0.12, 0.17, [0.09, 0.07, 0.09]);
    float(g, crops.carrot, -0.06, -0.18, [0.08, 0.06, 0.07]);
    herb(g, -0.02, -0.04, 0.17);
  },
  tomatosoup: (g: Group, models: Models) => {
    bowl(g, models, crops.tomato);
    // A swirl of cream.
    for (let i = 0; i < 8; i++) {
      const a = i * 0.85;
      const r = 0.04 + i * 0.028;
      block(g, bush, {
        color: palette.plate[0],
        at: [Math.cos(a) * r, 0.285, Math.sin(a) * r],
        size: [0.085 - i * 0.004, 0.016, 0.05],
        turn: [0, -a - Math.PI / 2, 0],
      });
    }
    herb(g, -0.22, -0.14, 0.17);
    herb(g, -0.2, -0.16, 0.14);
  },
  fisherpie: (g: Group, models: Models) => {
    pie(g, models, crops.potato);
    const top = cookedFish();
    top.scale.set(0.72, 0.6, 0.72);
    add(g, top, [0.02, 0.27, 0], [0, 0.35, 0]);
  },
  pumpkinpie: (g: Group, models: Models) => {
    pie(g, models, crops.pumpkin[0]);
    const [cream] = palette.plate;
    for (const [y, r] of [
      [0.35, 0.16],
      [0.42, 0.115],
      [0.485, 0.07],
    ] as const)
      block(g, round, { color: cream, at: [0, y, 0], size: [r, r * 0.55, r] });
    block(g, sprig, { color: cream, at: [0, 0.48, 0], size: [0.05, 0.13, 0.05], turn: [0.3, 0, 0.2] });
  },
  steak: (g: Group, models: Models) => {
    const [meat, grilled] = palette.meals.steak;
    g.add(models.make('cuttingBoard', 0.76));
    const cut = slab(g, meat, 0.17, 1);
    cut.position.set(0, 0.09, 0);
    for (const x of [-0.2, -0.02, 0.16])
      block(g, shapes.box, {
        color: grilled,
        at: [x, 0.272, 0.01 - x * 0.1],
        size: [0.05, 0.02, 0.4 - Math.abs(x) * 0.5],
        turn: [0, 0.5, 0],
        worn: 0,
      });
    herb(g, 0.36, 0.24, 0.2, 0.12);
    herb(g, 0.4, 0.2, 0.17, 0.12);
  },
  venisonroast: (g: Group, models: Models) => {
    const [light, dark] = palette.meals.venison;
    g.add(models.make('plate', 1.28));
    block(g, shapes.ball, { color: light, at: [-0.05, 0.28, 0], size: [0.3, 0.17, 0.2] });
    for (const x of [-0.2, -0.05, 0.1])
      block(g, shapes.cylinder, {
        color: dark,
        at: [x, 0.285, 0],
        size: [0.172 - Math.abs(x + 0.05) * 0.2, 0.03, 0.205 - Math.abs(x + 0.05) * 0.2],
        turn: [0, 0, Math.PI / 2],
        worn: 0,
      });
    block(g, shapes.cylinder, {
      color: palette.venison.fat,
      at: [0.31, 0.3, 0],
      size: [0.035, 0.24, 0.035],
      turn: [0, 0, Math.PI / 2],
    });
    for (const z of [-0.03, 0.03])
      block(g, shapes.ball, { color: palette.venison.fat, at: [0.44, 0.31, z], size: [0.045, 0.045, 0.045] });
    float(g, crops.potato, -0.1, 0.3, [0.1, 0.08, 0.09]);
    float(g, crops.potato, 0.14, 0.27, [0.09, 0.07, 0.08]);
    float(g, crops.carrot, 0.1, -0.28, [0.13, 0.06, 0.06]);
    herb(g, -0.3, 0.2, 0.17, 0.2);
  },
  roastchicken: (g: Group, models: Models) => {
    const [light, dark] = palette.meals.chicken;
    g.add(models.make('plate', 1.28));
    add(g, bird(models, light, dark), [-0.02, 0.09, 0.02], [0, 0.45, 0]);
    float(g, crops.potato, -0.3, 0.27, [0.1, 0.08, 0.09]);
    float(g, crops.potato, -0.14, 0.36, [0.09, 0.07, 0.08]);
    float(g, crops.carrot, 0.1, -0.35, [0.13, 0.06, 0.06]);
    herb(g, -0.38, 0.08, 0.17, 0.16);
  },
  chickensoup: (g: Group, models: Models) => {
    const [light] = palette.meals.chicken;
    bowl(g, models, palette.meals.broth);
    for (const [x, z, turn] of [
      [-0.14, 0.05, 0.4],
      [0.1, -0.15, 1.2],
    ] as const)
      block(g, shapes.box, {
        color: light,
        at: [x, 0.3, z],
        size: [0.2, 0.09, 0.12],
        turn: [0.1, turn, 0.12],
        worn: 0.04,
        fade: 0.3,
      });
    float(g, crops.carrot, 0.13, 0.14, [0.09, 0.05, 0.08]);
    float(g, crops.carrot, -0.08, -0.2, [0.08, 0.05, 0.07]);
    float(g, crops.onion, 0.24, -0.02, [0.07, 0.05, 0.07]);
    herb(g, 0, 0.04, 0.16, 0.32);
  },
  muttonstew: (g: Group, models: Models) => {
    bowl(g, models, palette.meals.mutton);
    const bone = muttonLeg(models, palette.meals.stewed);
    bone.scale.setScalar(0.44);
    add(g, bone, [0.1, 0.24, 0.02], [0, 0.3, 0.3]);
    float(g, crops.potato, -0.16, 0.16, [0.12, 0.08, 0.1]);
    float(g, crops.potato, -0.2, -0.1, [0.1, 0.08, 0.1]);
    float(g, crops.onion, 0.02, 0.24, [0.07, 0.05, 0.07]);
    herb(g, -0.04, -0.22, 0.17, 0.3);
  },
  gamepie: (g: Group, models: Models) => {
    const { crustLight, gravy } = palette.meals;
    pie(g, models, gravy);
    // A lid of pastry with antlers on it.
    block(g, disc, { color: crustLight, at: [0, 0.33, 0], size: [0.4, 0.05, 0.4] });
    for (const side of [-1, 1])
      for (const [x, z, long, turn] of [
        [0.12, 0, 0.17, 0.9],
        [0.17, 0.05, 0.08, -0.3],
        [0.21, -0.1, 0.08, -0.2],
      ] as const)
        block(g, shapes.ball, {
          color: gravy,
          at: [x * side, 0.36, z],
          size: [long * 0.9, 0.022, 0.028],
          turn: [0, turn * side, 0],
          fade: 0,
        });
  },
  creamsoup: (g: Group, models: Models) => {
    bowl(g, models, palette.meals.creamsoup);
    float(g, crops.potato, -0.14, 0.06, [0.13, 0.09, 0.11]);
    float(g, crops.potato, 0.15, 0.13, [0.11, 0.08, 0.1]);
    float(g, crops.potato, 0.06, -0.17, [0.12, 0.08, 0.1]);
    herb(g, 0, 0.02, 0.18);
    herb(g, 0.03, 0.05, 0.15);
  },
  beefstew: (g: Group, models: Models) => {
    const [meat] = palette.meals.steak;
    bowl(g, models, palette.meals.beefstew);
    for (const [x, z, turn] of [
      [-0.17, 0.02, 0.3],
      [0.05, 0.17, 1.1],
      [0.13, -0.12, 0.7],
    ] as const)
      block(g, shapes.box, {
        color: meat,
        at: [x, 0.31, z],
        size: [0.17, 0.12, 0.15],
        turn: [0.2, turn, 0.15],
        worn: 0.04,
        fade: 0.3,
      });
    float(g, crops.carrot, -0.06, -0.2, [0.09, 0.06, 0.08]);
    float(g, crops.carrot, 0.25, 0.07, [0.08, 0.06, 0.07]);
    float(g, crops.potato, -0.13, 0.23, [0.1, 0.08, 0.09]);
    herb(g, -0.01, 0, 0.16, 0.34);
  },
  pancakes: (g: Group, models: Models) => {
    const [top, side] = palette.meals.pancake;
    const { butter, syrup } = palette.meals;
    g.add(models.make('plate', 1.2));
    for (let i = 0; i < 4; i++)
      block(g, shapes.cylinder, {
        color: side,
        ends: top,
        at: [Math.sin(i * 2.1) * 0.025, 0.12 + i * 0.085, Math.cos(i * 2.1) * 0.025],
        size: [0.4 - i * 0.008, 0.085, 0.4 - i * 0.008],
        worn: 0.03,
      });
    block(g, disc, { color: syrup, at: [0, 0.425, 0], size: [0.25, 0.02, 0.23] });
    for (const [a, long] of [
      [0.5, 0.13],
      [2.2, 0.07],
      [4.1, 0.1],
    ] as const) {
      const [x, z] = [Math.sin(a), Math.cos(a)];
      block(g, round, { color: syrup, at: [x * 0.3, 0.415, z * 0.3], size: [0.1, 0.02, 0.1] });
      block(g, round, {
        color: syrup,
        at: [x * 0.375, 0.425 - long, z * 0.375],
        size: [0.042, long, 0.042],
      });
    }
    block(g, shapes.box, {
      color: butter,
      at: [0.02, 0.475, 0],
      size: [0.17, 0.09, 0.17],
      turn: [0, 0.5, 0.06],
      worn: 0.025,
    });
  },
  bread: (g: Group, models: Models) => {
    const { crust, crustLight } = palette.meals;
    g.add(models.make('cuttingBoard', 0.76));
    const loaf = new Group();
    block(loaf, new IcosahedronGeometry(1, 2), {
      color: crust,
      at: [0, 0.27, 0],
      size: [0.44, 0.19, 0.24],
      fade: 0.25,
    });
    for (const x of [-0.24, -0.08, 0.08, 0.24])
      block(loaf, round, {
        color: crustLight,
        at: [x, 0.435 - x * x * 0.85, 0],
        size: [0.035, 0.03, 0.13],
        turn: [0, 0.5, -x * 1.2],
      });
    loaf.rotation.y = 0.15;
    g.add(loaf);
  },
  omelette: (g: Group, models: Models) => {
    const { white, yolk } = palette.egg;
    const { omelette } = palette.meals;
    g.add(models.make('plate', 1.2));
    // Folded over, with an egg on it.
    block(g, disc, { color: omelette[1], at: [0, 0.13, 0], size: [0.38, 0.07, 0.33], turn: [0, 0.4, 0] });
    block(g, round, {
      color: omelette[0],
      at: [-0.02, 0.17, -0.06],
      size: [0.37, 0.12, 0.23],
      turn: [0, 0.3, 0],
    });
    block(g, round, {
      color: white,
      at: [0.03, 0.285, -0.02],
      size: [0.2, 0.035, 0.17],
      turn: [0, 0.5, 0.04],
    });
    block(g, round, { color: white, at: [0.13, 0.27, 0.04], size: [0.11, 0.03, 0.1] });
    block(g, round, { color: yolk, at: [0.03, 0.315, -0.02], size: [0.085, 0.055, 0.085], fade: 0.2 });
    block(g, round, { color: crops.tomato, at: [-0.27, 0.19, 0.2], size: [0.075, 0.07, 0.075] });
    block(g, round, { color: crops.tomato, at: [-0.14, 0.18, 0.27], size: [0.065, 0.06, 0.065] });
    herb(g, 0.24, 0.17, 0.17, 0.16);
    herb(g, 0.27, 0.13, 0.14, 0.16);
  },
  cake: (g: Group, models: Models) => {
    const { cake, pancake } = palette.meals;
    const [cream] = palette.plate;
    g.add(models.make('plate', 1.2));
    for (const [i, y] of [0.18, 0.36].entries()) {
      block(g, shapes.cylinder, {
        color: pancake[0],
        at: [0, y, 0],
        size: [0.37 - i * 0.01, 0.13, 0.37 - i * 0.01],
        worn: 0.025,
      });
      block(g, disc, {
        color: cream,
        at: [0, y + 0.09, 0],
        size: [0.395 - i * 0.01, 0.06, 0.395 - i * 0.01],
      });
    }
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const [x, z] = [Math.cos(a) * 0.37, Math.sin(a) * 0.37];
      block(g, round, { color: cream, at: [x, 0.42 - (i % 3) * 0.03, z], size: [0.055, 0.075, 0.055] });
      if (i % 2) continue;
      block(g, round, { color: cake, at: [x * 0.66, 0.53, z * 0.66], size: [0.075, 0.07, 0.075] });
    }
    block(g, round, { color: cream, at: [0, 0.51, 0], size: [0.12, 0.07, 0.12] });
    block(g, round, { color: cake, at: [0, 0.6, 0], size: [0.09, 0.085, 0.09] });
  },
  mushroomsoup: (g: Group, models: Models) => {
    bowl(g, models, palette.meals.creamsoup);
    for (const [x, z, size, lean] of [
      [-0.14, 0.05, 0.95, 0.5],
      [0.14, 0.12, 0.75, -0.6],
      [0.05, -0.17, 0.8, 0.9],
    ] as const)
      add(g, models.make('mushroom', size), [x, 0.22, z], [0.3, x * 9, lean]);
    herb(g, 0.02, 0.0, 0.17);
    herb(g, -0.2, -0.13, 0.14);
  },
  honeycake: (g: Group, models: Models) => {
    const { crust, crustLight } = palette.meals;
    const { honey, light } = palette.honeyPot;
    g.add(models.make('plate', 1.2));
    block(g, shapes.cylinder, {
      color: crust,
      ends: crustLight,
      at: [0, 0.25, 0],
      size: [0.4, 0.28, 0.4],
      worn: 0.06,
    });
    block(g, disc, { color: honey, at: [0, 0.4, 0], size: [0.34, 0.045, 0.34] });
    for (const [a, long] of [
      [0.3, 0.14],
      [1.2, 0.08],
      [-0.6, 0.1],
      [2.9, 0.12],
    ] as const)
      block(g, round, {
        color: light,
        at: [Math.sin(a) * 0.385, 0.38 - long * 0.6, Math.cos(a) * 0.385],
        size: [0.06, long, 0.05],
      });
    // A piece of comb on top, and a bee of almonds.
    for (const [x, z] of [
      [0, 0],
      [0.14, 0.08],
      [-0.14, 0.08],
      [0, 0.16],
      [0, -0.16],
      [0.14, -0.08],
      [-0.14, -0.08],
    ] as const)
      block(g, new CylinderGeometry(1, 1, 1, 6), {
        color: x === 0 && z === 0 ? light : honey,
        at: [x, 0.455, z],
        size: [0.074, 0.07, 0.074],
      });
  },
  waffles: (g: Group, models: Models) => {
    const [top, side] = palette.meals.pancake;
    const { butter } = palette.meals;
    const { syrup } = palette;
    g.add(models.make('plate', 1.2));
    for (const [y, x, turn] of [
      [0.13, -0.05, 0.25],
      [0.25, 0.05, -0.15],
    ] as const) {
      const one = new Group();
      block(one, shapes.box, { color: side, at: [0, 0, 0], size: [0.66, 0.07, 0.56], worn: 0.03 });
      for (let i = 0; i < 4; i++) {
        block(one, shapes.box, {
          color: top,
          at: [-0.255 + i * 0.17, 0.045, 0],
          size: [0.055, 0.06, 0.56],
          worn: 0.015,
        });
        if (i < 4)
          block(one, shapes.box, {
            color: top,
            at: [0, 0.046, -0.21 + i * 0.14],
            size: [0.66, 0.06, 0.05],
            worn: 0.015,
          });
      }
      add(g, one, [x, y, 0], [0, turn, 0]);
    }
    block(g, round, { color: syrup.light, at: [0.06, 0.325, 0.02], size: [0.21, 0.025, 0.17] });
    for (const [x, z, long] of [
      [0.14, 0.27, 0.1],
      [-0.07, 0.26, 0.06],
    ] as const)
      block(g, round, { color: syrup.light, at: [x, 0.31 - long * 0.6, z], size: [0.05, long, 0.045] });
    block(g, shapes.box, {
      color: butter,
      at: [0.05, 0.375, 0],
      size: [0.15, 0.08, 0.15],
      turn: [0, 0.6, 0.06],
      worn: 0.025,
    });
  },
} satisfies Record<string, (this: void, g: Group, models: Models) => void>;
export type HarvestMeal = keyof typeof MEALS;
export const harvestMeal = (models: Models, id: HarvestMeal): Group => made((g) => MEALS[id](g, models));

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
