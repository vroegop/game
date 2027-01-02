import { Box3, BufferAttribute, Color, Group, type Object3D, TorusGeometry, Vector3 } from 'three';
import { BOOK_PAGE_IDS, type BookPageId } from '../../core/data';
import { bake, build, coarse, type Part } from '../engine/geometry';
import type { Models, Trinket } from '../engine/models';
import { palette } from '../palette';
import { eggs } from './barns';
import { block, shapes, smooth } from './block';
import { harvestGood, harvestMeal } from './farm';
import { beesNest } from './finds';
import { fishOf } from './fish';
import { itemModel } from './gear';
import { goods } from './goods';
import { heart } from './greatFire';
import { mammothHead } from './oldBones';
import { garment } from './outfit';
import { looseStone } from './stones';

const { wood, gold, stone } = palette;
/** Gold in the shade. */
const goldDeep = palette.blade.gold[1];
type Triple = readonly [number, number, number];

// ---------- The collector's cabinet ----------

/** Three steps, so that whoever looks from above sees what stands on every one. */
const STEPS = [
  { y: 0.56, z: 0.4 },
  { y: 1.08, z: 0.02 },
  { y: 1.6, z: -0.36 },
] as const;
const DEEP = 0.4;
const WIDE = 1.86;
const PLACES = 5;

export function cabinet(): readonly Part[] {
  const g = new Group();
  const { cloth } = palette.cabinet;
  const box = (color: string, at: Triple, size: Triple, worn?: number) =>
    block(g, shapes.box, { color, at, size, worn });
  for (const { y, z } of STEPS) {
    box(wood[1], [0, y / 2, z], [WIDE - 0.1, y, DEEP - 0.02]);
    box(wood[2], [0, y, z + 0.01], [WIDE, 0.09, DEEP + 0.03]);
    box(cloth, [0, y + 0.05, z], [WIDE - 0.16, 0.025, DEEP - 0.1], 0);
    box(goldDeep, [0, y - 0.14, z + DEEP / 2], [WIDE - 0.3, 0.05, 0.03], 0);
  }
  for (const side of [-1, 1]) {
    for (const { y, z } of STEPS)
      box(wood[0], [side * (WIDE / 2), y / 2 + 0.08, z], [0.1, y + 0.16, DEEP + 0.05]);
    block(g, shapes.ball, { color: gold, at: [side * (WIDE / 2), 2.2, -0.57], size: [0.09, 0.09, 0.09] });
  }
  // The back, with a head like the one of an old cupboard.
  box(wood[0], [0, 1.05, -0.58], [WIDE + 0.1, 2.1, 0.1]);
  box(wood[2], [0, 2.1, -0.57], [WIDE + 0.2, 0.12, 0.16]);
  block(g, shapes.cylinder, {
    color: wood[2],
    at: [0, 2.16, -0.57],
    size: [0.42, 0.12, 0.24],
    turn: [Math.PI / 2, 0, 0],
  });
  block(g, shapes.cylinder, {
    color: gold,
    at: [0, 2.26, -0.5],
    size: [0.17, 0.1, 0.17],
    turn: [Math.PI / 2, 0, 0],
  });
  // Small plates of brass for the names.
  for (const { y, z } of STEPS)
    for (let i = 0; i < PLACES; i++)
      box(gold, [spotOn(i), y - 0.02, z + DEEP / 2 + 0.02], [0.15, 0.07, 0.03], 0);
  return bake(g);
}
const spotOn = (i: number) => (i - (PLACES - 1) / 2) * 0.352;

/** What a full page puts on its place. */
const EXHIBITS: Record<BookPageId, (models: Models) => Object3D> = {
  fish: () => {
    const g = new Group();
    const fish = fishOf('goldenCarp');
    fish.rotation.set(0, -0.5, Math.PI / 2 - 0.2);
    return g.add(fish);
  },
  crops: (models) => harvestGood(models, 'pumpkin'),
  meals: (models) => harvestMeal(models, 'pumpkinpie'),
  animals: () => eggs(),
  materials: (models) => goods(models, 'goldbar'),
  stones: () => looseStone('sapphire'),
  gear: (models) => itemModel(models, 'helmet4'),
  home: () => {
    const g = new Group();
    const { styles } = palette;
    block(g, shapes.box, { color: wood[2], at: [0, 0.35, 0], size: [1, 0.7, 0.8] });
    for (const side of [-1, 1])
      block(g, shapes.box, {
        color: styles.blossom.petals[0],
        at: [side * 0.3, 0.9, 0],
        size: [0.85, 0.14, 1],
        turn: [0, 0, -side * 0.75],
      });
    block(g, shapes.box, { color: wood[2], at: [0, 0.8, 0], size: [0.5, 0.4, 0.78] });
    block(g, shapes.box, { color: wood[0], at: [0, 0.26, 0.4], size: [0.26, 0.5, 0.06] });
    block(g, shapes.box, { color: palette.lamp, at: [0, 0.86, 0.4], size: [0.2, 0.2, 0.05], fade: 0 });
    return g;
  },
  trophies: () => {
    const g = new Group();
    block(g, shapes.cylinder, { color: wood[0], at: [0, 0.09, 0], size: [0.3, 0.18, 0.3] });
    block(g, shapes.cylinder, { color: goldDeep, at: [0, 0.32, 0], size: [0.07, 0.36, 0.07] });
    block(g, shapes.ball, { color: gold, at: [0, 0.68, 0], size: [0.32, 0.3, 0.32] });
    block(g, shapes.cylinder, { color: gold, at: [0, 0.84, 0], size: [0.34, 0.24, 0.34], ends: goldDeep });
    for (const side of [-1, 1])
      block(g, hoop, { color: goldDeep, at: [side * 0.36, 0.8, 0], size: [0.15, 0.17, 0.5] });
    return g;
  },
  places: () => {
    const g = new Group();
    block(g, shapes.cylinder, { color: wood[0], at: [0, 0.06, 0], size: [0.3, 0.12, 0.3] });
    block(g, shapes.cylinder, { color: gold, at: [0, 0.2, 0], size: [0.06, 0.3, 0.06] });
    block(g, shapes.ball, { color: palette.cabinet.sea, at: [0, 0.78, 0], size: [0.46, 0.46, 0.46] });
    for (const [x, y, z, size] of [
      [0.18, 0.95, 0.3, 0.2],
      [-0.28, 0.7, 0.3, 0.17],
      [0.34, 0.62, 0.16, 0.14],
      [-0.05, 1.17, 0.05, 0.17],
    ] as const)
      block(g, shapes.ball, { color: palette.cabinet.land, at: [x, y, z], size: [size, size * 0.8, size] });
    block(g, hoop, { color: gold, at: [0, 0.78, 0], size: [0.56, 0.56, 0.56], turn: [0, 0.6, 0] });
    return g;
  },
  woods: () => build(beesNest()),
  deep: () => mammothHead(),
  smithy: () => littleAnvil(),
  friends: () => build(heart()),
  fires: () => {
    const g = new Group();
    block(g, shapes.cylinder, { color: gold, at: [0, 0.06, 0], size: [0.34, 0.12, 0.34] });
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        block(g, shapes.box, { color: goldDeep, at: [x * 0.24, 0.48, z * 0.24], size: [0.07, 0.8, 0.07] });
    block(g, shapes.cone, { color: gold, at: [0, 1.06, 0], size: [0.44, 0.36, 0.44] });
    const [, middle, , light] = palette.greatFire.home.flames;
    block(g, shapes.ball, { color: middle, at: [0, 0.38, 0], size: [0.19, 0.2, 0.19], fade: 0 });
    block(g, shapes.cone, { color: middle, at: [0, 0.6, 0], size: [0.17, 0.5, 0.17], fade: 0 });
    block(g, shapes.cone, { color: light, at: [0.04, 0.48, 0.1], size: [0.1, 0.3, 0.1], fade: 0 });
    return g;
  },
};
const hoop = smooth(new TorusGeometry(1, 0.06, 4, 14));
function littleAnvil(): Group {
  const g = new Group();
  const { gold: bright } = palette.orders;
  block(g, shapes.box, { color: goldDeep, at: [0, 0.09, 0], size: [0.66, 0.18, 0.46] });
  block(g, shapes.box, { color: gold, at: [0, 0.28, 0], size: [0.34, 0.26, 0.3] });
  block(g, shapes.box, { color: bright, at: [-0.04, 0.5, 0], size: [0.86, 0.22, 0.42] });
  block(g, shapes.cone, {
    color: bright,
    at: [0.54, 0.5, 0],
    size: [0.17, 0.42, 0.19],
    turn: [0, 0, -Math.PI / 2],
  });
  return g;
}
const ROOM: Partial<Record<BookPageId, number>> = { places: 0.5, trophies: 0.5, fish: 0.5, gear: 0.46 };
const TALL = 0.42;
/** What KayKit made with many small faces, which nobody sees at this size. */
const FINE: readonly BookPageId[] = ['meals', 'animals', 'gear', 'friends'];
const EXHIBIT_CELLS = 11;

/** What a page has on the cabinet, at its own place there. */
export function exhibit(models: Models, page: BookPageId): readonly Part[] {
  const at = BOOK_PAGE_IDS.indexOf(page);
  const { y, z } = STEPS[Math.floor(at / PLACES)]!;
  const object = new Group().add(EXHIBITS[page](models));
  const box = new Box3().setFromObject(object, true);
  const size = box.getSize(new Vector3());
  const scale = Math.min((ROOM[page] ?? TALL) / size.y, 0.34 / Math.max(size.x, size.z));
  const middle = box.getCenter(new Vector3());
  const holder = new Group().add(object);
  object.position.set(-middle.x, -box.min.y, -middle.z);
  holder.scale.setScalar(scale);
  holder.position.set(spotOn(at % PLACES), y + 0.06, z);
  holder.rotation.y = 0.35;
  const parts = bake(new Group().add(holder));
  return FINE.includes(page) ? parts.map(([shape, paint]) => [coarse(shape, EXHIBIT_CELLS), paint]) : parts;
}

// ---------- The statue of the hero ----------

/** Stone, bronze, silver and gold: its color and the one of the plate in front. */
const CAST = palette.statue;
const STATUE_CELLS = 32;

/** The hero with a torch held up, on a block of stone. Every quarter of the book makes it better. */
export function heroStatue(models: Models, grade: number): readonly Part[] {
  const g = new Group();
  const { body, band } = CAST[grade - 1]!;
  block(g, shapes.box, { color: stone[1], at: [0, 0.12, 0], size: [1.5, 0.24, 1.5] });
  block(g, shapes.box, { color: stone[0], at: [0, 0.46, 0], size: [1.16, 0.5, 1.16] });
  block(g, shapes.box, { color: stone[2], at: [0, 0.75, 0], size: [1.3, 0.14, 1.3] });
  block(g, shapes.box, { color: band, at: [0, 0.46, 0.59], size: [0.66, 0.26, 0.05] });
  if (grade > 1)
    for (const side of [-1, 1])
      for (const front of [-1, 1])
        block(g, shapes.ball, { color: band, at: [side * 0.66, 0.28, front * 0.66], size: [0.1, 0.1, 0.1] });
  if (grade > 2) block(g, shapes.box, { color: band, at: [0, 0.66, 0], size: [1.2, 0.05, 1.2] });
  const hero = models.standing(
    [
      garment('helmet'),
      garment('plate'),
      garment('gloves'),
      garment('legs'),
      garment('boots'),
      { id: 'barbarian_face' },
      { id: 'knight_cape' },
    ],
    [torch()],
    { clip: 'chopAttack', at: 0.5 },
  );
  const [shape, material] = hero;
  const cast = coarse(shape, STATUE_CELLS).clone();
  const colors = cast.getAttribute('color');
  const metal = new Color(body);
  const one = new Color();
  const painted = new Float32Array(colors.count * 3);
  for (let i = 0; i < colors.count; i++) {
    one.fromBufferAttribute(colors, i);
    // A little of the light and dark of the clothes stays, as in a real casting.
    const light = Math.min(1, one.r * 0.35 + one.g * 0.5 + one.b * 0.15);
    one
      .copy(metal)
      .multiplyScalar(0.72 + 0.4 * Math.sqrt(light))
      .toArray(painted, i * 3);
  }
  cast.setAttribute('color', new BufferAttribute(painted, 3));
  const figure = build([[cast, material]]);
  figure.position.y = 0.82;
  figure.scale.setScalar(1.02);
  g.add(figure);
  return bake(g);
}
/** In the right hand, as the arms are wide. */
function torch(): Trinket {
  const g = new Group();
  const x = -0.86;
  block(g, shapes.cylinder, {
    color: wood[1],
    at: [x, 1.1, 0.12],
    size: [0.055, 0.8, 0.055],
    turn: [Math.PI / 2, 0, 0],
  });
  block(g, shapes.cylinder, {
    color: gold,
    at: [x, 1.1, 0.5],
    size: [0.12, 0.16, 0.12],
    turn: [Math.PI / 2, 0, 0],
  });
  block(g, shapes.cone, {
    color: gold,
    at: [x, 1.1, 0.78],
    size: [0.15, 0.44, 0.15],
    turn: [Math.PI / 2, 0, 0],
  });
  return { bone: 'handr', parts: bake(g) };
}

/** Torben's book of orders: open, with lines on its pages and a pencil beside it. */
export function orderBook(): Group {
  const g = new Group();
  const { book: leather } = palette.orders;
  const { cloth } = palette.sail;
  for (const side of [-1, 1]) {
    const lean = side * 0.1;
    block(g, shapes.box, {
      color: leather,
      at: [side * 0.52, 0.06, 0],
      size: [1.06, 0.09, 1.5],
      turn: [0, 0, lean],
    });
    block(g, shapes.box, {
      color: cloth,
      at: [side * 0.48, 0.17, 0],
      size: [0.92, 0.16, 1.34],
      turn: [0, 0, lean],
      worn: 0.05,
    });
    for (let i = 0; i < 4; i++)
      block(g, shapes.box, {
        color: wood[2],
        at: [side * 0.5 - (i % 2) * 0.05, 0.255 + side * (side * 0.5) * 0.1, -0.44 + i * 0.28],
        size: [0.6 - (i % 2) * 0.16, 0.02, 0.07],
        turn: [0, 0, lean],
        fade: 0,
      });
  }
  block(g, shapes.box, { color: palette.orders.gold, at: [0.02, 0.27, 0.52], size: [0.14, 0.03, 0.72] });
  block(g, shapes.cylinder, {
    color: gold,
    at: [0.5, 0.42, 0.1],
    size: [0.05, 0.8, 0.05],
    turn: [1.25, 0, 0.75],
  });
  return g;
}

/** The collection book, for its picture: thick, bound in leather, with a star of gold. */
export function book(): Group {
  const g = new Group();
  const { cloth } = palette.cabinet;
  const box = (color: string, at: Triple, size: Triple, worn?: number) =>
    block(g, shapes.box, { color, at, size, worn });
  box(palette.sail.cloth, [0.04, 0.24, 0], [1.42, 0.34, 1.78], 0.03);
  box(cloth, [0, 0.05, 0], [1.56, 0.1, 1.94], 0.05);
  box(cloth, [0, 0.45, 0], [1.56, 0.1, 1.94], 0.05);
  box(cloth, [-0.75, 0.25, 0], [0.14, 0.5, 1.94], 0.06);
  for (const x of [-1, 1])
    for (const z of [-1, 1]) box(gold, [x * 0.64, 0.46, z * 0.83], [0.34, 0.14, 0.34], 0.05);
  for (const z of [-0.55, 0.55]) box(goldDeep, [-0.78, 0.25, z], [0.12, 0.54, 0.13], 0.03);
  box(goldDeep, [0.76, 0.27, 0], [0.12, 0.5, 0.3], 0.04);
  for (let i = 0; i < 5; i++) {
    const turn = (i / 5) * Math.PI * 2;
    block(g, shapes.cone, {
      color: gold,
      at: [Math.sin(turn) * 0.2, 0.52, -Math.cos(turn) * 0.2],
      size: [0.17, 0.42, 0.08],
      turn: [-Math.PI / 2, 0, -turn],
    });
  }
  block(g, shapes.ball, { color: gold, at: [0, 0.52, 0], size: [0.2, 0.08, 0.2] });
  return g;
}
