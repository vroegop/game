import { Color, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry } from 'three';
import type { HallId } from '../../core/data';
import { Rng } from '../../core/rng';
import { bake, type Part } from '../engine/geometry';
import type { ModelId, Models } from '../engine/models';
import { dye } from '../engine/paint';
import { palette } from '../palette';
import { block, faceted, shapes, smooth } from './block';
import { amberParts, type AmberThing } from './amberwork';
import { cellarParts, type CellarThing } from './cellar';
import { chapelParts, type ChapelThing } from './chapelwork';
import { rootParts, type RootThing } from './rootwork';
import { sweep } from './sweep';

/** What the halls below are made of. Each hall has the same pieces in its own colors. */
export type HallThing =
  | ('wall' | 'window' | 'arch' | 'niche' | 'door' | 'post' | 'stairs')
  | ('tiles' | 'tilesBroken' | 'earth' | 'earthRocky')
  | ('torch' | 'flame' | 'banner' | 'bannerWide' | 'candles' | 'arms')
  | ('barrel' | 'crate' | 'gold' | 'rocks' | 'bones' | 'growth' | 'growthSmall')
  | ('chest' | 'lid' | 'bars')
  | AmberThing
  | CellarThing
  | ChapelThing
  | RootThing;

const strength = ({ r, g, b }: Color) => 1 - Math.min(r, g, b) / Math.max(r, g, b, 0.001);
const isGrey = (color: Color) => strength(color) < 0.45;
/** Cloth is the only thing with a pure color. */
const isRed = (color: Color) => color.r > color.g * 4 && color.r > color.b * 3;

/** Bars of iron that fall down in a door. They hang from their top, so a door that opens pulls them up. */
export const BARS = { high: 2.72, half: 1 } as const;
const spike = faceted(new ConeGeometry(1, 1, 4));
function bars(): readonly Part[] {
  const g = new Group();
  const [dark, light] = palette.hallBars;
  const count = 5;
  for (let i = 0; i < count; i++) {
    const x = ((i + 0.5) / count) * 2 * BARS.half - BARS.half;
    block(g, shapes.box, {
      color: light,
      at: [x, BARS.high / 2 + 0.12, 0],
      size: [0.13, BARS.high - 0.24, 0.13],
    });
    block(g, spike, {
      color: light,
      at: [x, 0.13, 0],
      size: [0.11, 0.26, 0.11],
      turn: [Math.PI, Math.PI / 4, 0],
    });
  }
  for (const y of [0.55, 1.35, 2.15])
    block(g, shapes.box, { color: dark, at: [0, y, 0], size: [BARS.half * 2, 0.15, 0.2] });
  return bake(g);
}

const tip = smooth(new ConeGeometry(1, 1, 7));
function flame([outer, inner]: readonly [string, string]): readonly Part[] {
  const g = new Group();
  block(g, tip, { color: outer, at: [0, 0.34, 0], size: [0.19, 0.68, 0.19], fade: 0 });
  block(g, tip, { color: inner, at: [0, 0.22, 0.05], size: [0.13, 0.42, 0.15], fade: 0 });
  return bake(g);
}

/** Ribs and a few long bones. Somebody was here before. */
function bones(): readonly Part[] {
  const g = new Group();
  const rng = new Rng(4);
  const [light, dark] = palette.hallBones;
  for (let i = 0; i < 6; i++) {
    const [x, z] = [rng.range(-0.45, 0.45), rng.range(-0.35, 0.35)];
    const turn = rng.range(0, 3);
    const long = rng.range(0.28, 0.5);
    block(g, shapes.cylinder, {
      color: i % 2 ? light : dark,
      at: [x, 0.07, z],
      size: [0.04, long, 0.04],
      turn: [Math.PI / 2, 0, -turn],
    });
    for (const end of [-1, 1])
      block(g, shapes.ball, {
        color: light,
        at: [x + Math.sin(turn) * (long / 2) * end, 0.07, z + Math.cos(turn) * (long / 2) * end],
        size: [0.075, 0.06, 0.075],
      });
  }
  block(g, shapes.ball, { color: light, at: [0.2, 0.2, 0.1], size: [0.21, 0.19, 0.22] });
  block(g, shapes.box, { color: light, at: [0.2, 0.08, 0.24], size: [0.2, 0.1, 0.13] });
  for (const x of [0.12, 0.28])
    block(g, shapes.ball, {
      color: palette.hallBars[0],
      at: [x, 0.2, 0.28],
      size: [0.05, 0.06, 0.04],
      fade: 0,
    });
  return bake(g);
}

const petal = smooth(new IcosahedronGeometry(1, 0));
const shaft = faceted(new CylinderGeometry(1, 0.78, 1, 6));
const point = faceted(new CylinderGeometry(0, 1, 1, 6));
/** Crystals that lean away from the wall. */
function crystals(colors: readonly string[], large: boolean): readonly Part[] {
  const g = new Group();
  const rng = new Rng(large ? 6 : 9);
  for (let i = 0; i < (large ? 6 : 3); i++) {
    const long = (large ? 1.5 : 0.7) * (i ? rng.range(0.35, 0.75) : 1);
    const wide = long * rng.range(0.15, 0.19);
    const one = new Group();
    const color = colors[i % 2]!;
    block(one, shaft, { color, at: [0, long * 0.36, 0], size: [wide, long * 0.72, wide], fade: 0.3 });
    block(one, point, {
      color: colors.at(-1)!,
      at: [0, long * 0.86, 0],
      size: [wide, long * 0.28, wide],
      fade: 0,
    });
    one.rotation.z = -(i ? rng.range(0.35, 0.95) : 0.12);
    const holder = new Group().add(one);
    holder.rotation.y = (i * Math.PI * 2) / 5 + rng.range(-0.3, 0.3);
    holder.position.set(rng.range(-0.15, 0.15), -0.05, rng.range(-0.15, 0.15));
    g.add(holder);
  }
  return bake(g);
}
/** Roots that come out of the wall behind them and go into the floor. */
function roots(colors: readonly string[], large: boolean, rng: Rng): Group {
  const g = new Group();
  for (let i = 0; i < (large ? 5 : 2); i++) {
    const x = (i - (large ? 2 : 0.5)) * 0.42;
    const high = (large ? 1.7 : 0.6) * rng.range(0.55, 1);
    const out = rng.range(0.5, large ? 1.3 : 0.8);
    const color = new Color(colors[i % colors.length]);
    const wide = (large ? 0.17 : 0.11) * rng.range(0.7, 1.1);
    g.add(
      sweep({
        path: [
          [x, high, -0.55],
          [x + rng.range(-0.2, 0.2), high * 0.9, -0.1],
          [x + rng.range(-0.3, 0.3), 0.14, out * 0.45],
          [x + rng.range(-0.6, 0.6), 0.02, out],
        ],
        wide: (along) => wide * (1 - along * 0.75),
        across: [0, 1, 0.3],
        color: (along) => color.clone().multiplyScalar(1.12 - along * 0.25),
        rings: 7,
        sides: 6,
      }),
    );
  }
  return g;
}
const heapShape = smooth(new ConeGeometry(1, 1, 11, 2));
/** Sand or snow that blew into a corner. */
function heaps(colors: readonly string[], large: boolean): readonly Part[] {
  const g = new Group();
  const size = large ? 1 : 0.55;
  for (const [x, z, wide, high, i] of [
    [0, 0, 1.15, 0.62, 0],
    [0.85, 0.12, 0.75, 0.36, 1],
    [-0.8, 0.2, 0.65, 0.3, 1],
  ] as const)
    block(g, heapShape, {
      color: colors[i]!,
      at: [x * size, high * size * 0.45, z * size],
      size: [wide * size, high * size, wide * size * 0.8],
      turn: [0, i * 1.3 + x, 0],
      fade: 0.05,
    });
  return bake(g);
}

/** How bright most of a wall and of a floor is in the pictures of KayKit. That gets exactly the color of the hall. */
export const WALL = 0.16;
const FLOOR = 0.4;
/** What is grey gets another color, as bright as it was. All of it does when it is `whole`. Candles stay white. */
export function stained(
  parts: readonly Part[],
  color: string,
  usual: number,
  whole = false,
): readonly Part[] {
  const wanted = new Color(color);
  const at = new Color();
  return parts.map(([geometry, material]) => {
    const copy = geometry.clone();
    const colors = copy.getAttribute('color').clone();
    for (let i = 0; i < colors.count; i++) {
      at.setRGB(colors.getX(i), colors.getY(i), colors.getZ(i));
      const bright = 0.3 * at.r + 0.6 * at.g + 0.1 * at.b;
      if (!whole && (!isGrey(at) || bright > CANDLE)) continue;
      // A little less contrast than in the daylight of KayKit, so that dark parts keep their color.
      const shade = Math.min(1.7, (bright / usual) ** 0.75);
      colors.setXYZ(i, wanted.r * shade, wanted.g * shade, wanted.b * shade);
    }
    copy.setAttribute('color', colors);
    return [copy, material];
  });
}
const CANDLE = 0.62;

/** What grows or gathers along the walls. It tells one dungeon from another before any color does. */
function growth(models: Models, hall: HallId, large: boolean): readonly Part[] {
  const { grows, cloth } = palette.halls[hall];
  const rng = new Rng(large ? 3 : 5);
  if (hall === 'amber' || hall === 'ice' || hall === 'storm') return crystals(grows, large);
  if (hall === 'sand') return heaps(grows, large);
  if (hall === 'roots' || hall === 'petal') {
    const g = roots(grows, large, rng);
    for (let i = 0; i < (large ? 4 : 2); i++) {
      const at = [rng.range(-0.9, 0.9), 0, rng.range(0, 0.9)] as const;
      if (hall === 'roots') {
        const one = models.make('mushroom', rng.range(0.7, 1.5));
        one.position.set(...at);
        one.rotation.set(rng.range(-0.15, 0.15), rng.range(0, 6), rng.range(-0.15, 0.15));
        g.add(one);
        continue;
      }
      // Flowers that somebody planted over them.
      const [x, , z] = at;
      const high = rng.range(0.3, 0.62);
      const size = rng.range(0.15, 0.21);
      block(g, shapes.cylinder, { color: palette.stem, at: [x, high / 2, z], size: [0.03, high, 0.03] });
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        block(g, petal, {
          color: cloth[k % 2 ? 0 : 1],
          at: [x + Math.cos(a) * size, high, z + Math.sin(a) * size],
          size: [size * 0.8, 0.06, size * 0.8],
        });
      }
      block(g, shapes.ball, { color: palette.gold, at: [x, high + 0.04, z], size: [0.09, 0.07, 0.09] });
    }
    return bake(g);
  }
  const g = new Group();
  const rock = (x: number, z: number, size: number, turn: number) => {
    const one = models.make('hallRocks', size);
    one.position.set(x, 0, z);
    one.rotation.y = turn;
    g.add(one);
  };
  if (hall === 'chapel') {
    for (const [x, z, size] of large
      ? ([
          [-0.5, 0, 1.3],
          [0.2, 0.25, 0.9],
          [0.65, -0.1, 1.1],
        ] as const)
      : ([[0, 0, 0.9]] as const)) {
      const one = models.make('hallCandles', size);
      one.position.set(x, 0, z);
      one.rotation.y = x * 7;
      g.add(one);
    }
    return bake(g);
  }
  rock(0, 0, large ? 0.75 : 0.4, 0.4);
  if (large) rock(0.9, 0.2, 0.45, 2);
  return stained(bake(g), palette.halls[hall].stone, FLOOR * 0.7, true);
}

/** Every piece in the colors of one hall. All of them share one material. */
export function hallParts(models: Models, hall: HallId): Map<HallThing, readonly Part[]> {
  const { stone, floor, earth, cloth, flame: fire } = palette.halls[hall];
  const inStone = (id: ModelId) => stained(models.parts(id), stone, WALL);
  const inEarth = (id: ModelId, color: string) => stained(models.parts(id), color, FLOOR, true);
  const inCloth = (id: ModelId) =>
    dye(models.parts(id), (c) => (isRed(c) ? cloth[0] : strength(c) < 0.16 ? cloth[1] : null));
  return new Map<HallThing, readonly Part[]>([
    ['wall', inStone('hallWall')],
    ['window', inStone('hallWindow')],
    ['arch', inStone('hallArch')],
    ['niche', inStone('hallNiche')],
    ['door', inStone('hallDoor')],
    ['post', inStone('hallPost')],
    ['stairs', inStone('hallStairs')],
    ['tiles', inEarth('hallTiles', floor)],
    ['tilesBroken', inEarth('hallTilesBroken', floor)],
    ['earth', inEarth('hallDirt', earth)],
    ['earthRocky', inEarth('hallDirtRocky', earth)],
    ['torch', models.parts('hallTorch')],
    ['flame', flame(fire)],
    ['banner', inCloth('hallBanner')],
    ['bannerWide', inCloth('hallBannerWide')],
    ['candles', models.parts('hallCandles')],
    ['arms', models.parts('hallArms')],
    ['barrel', models.parts('hallBarrel')],
    ['crate', models.parts('hallCrate')],
    ['gold', models.parts('hallGold')],
    ['rocks', inEarth('hallRocks', stone)],
    ['bones', bones()],
    ['growth', growth(models, hall, true)],
    ['growthSmall', growth(models, hall, false)],
    ['chest', models.parts('hoard')],
    ['lid', models.parts('hoardLid')],
    ['bars', bars()],
    ...(hall === 'cellar' ? cellarParts() : []),
    ...(hall === 'roots' ? rootParts(models) : []),
    ...(hall === 'chapel' ? chapelParts() : []),
    ...(hall === 'amber' ? amberParts(models) : []),
  ]);
}
