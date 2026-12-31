import { CylinderGeometry, Group, IcosahedronGeometry, OctahedronGeometry, TorusGeometry } from 'three';
import type { CaptainId, Rank } from '../../core/data';
import { bake, build, type Part } from '../engine/geometry';
import type { Models } from '../engine/models';
import { palette } from '../palette';
import { block, faceted, repaint, shapes } from './block';

const shaft = faceted(new CylinderGeometry(1, 0.72, 1, 5));
const point = faceted(new CylinderGeometry(0, 1, 1, 5));
const round = new CylinderGeometry(1, 1, 1, 20);
const lump = new IcosahedronGeometry(1, 0);
const drop = new OctahedronGeometry(1, 0);
const hoop = new TorusGeometry(1, 0.12, 4, 14);
const QUARTER = Math.PI / 2;

/** One pointed piece of spirit glass, standing up. */
function shard(group: Group, x: number, z: number, lean: number, turn: number, length: number): void {
  const one = new Group();
  const width = length * 0.24;
  const { glass, glassTip } = palette.parts;
  block(one, shaft, { color: glass[0], at: [0, length * 0.34, 0], size: [width, length * 0.68, width] });
  block(one, point, { color: glassTip, at: [0, length * 0.84, 0], size: [width, length * 0.32, width] });
  one.rotation.z = -lean;
  const holder = new Group().add(one);
  holder.rotation.y = turn;
  holder.position.set(x, 0, z);
  group.add(holder);
}

/** A dark stone that still burns inside. */
export function emberStone(): Group {
  const g = new Group();
  const { ember, crust } = palette.parts;
  block(g, lump, { color: ember[0], at: [0, 0.27, 0], size: [0.27, 0.27, 0.27], turn: [0.3, 0.2, 0] });
  block(g, lump, { color: ember[1], at: [0.05, 0.34, 0.08], size: [0.22, 0.2, 0.2], turn: [0.9, 0.5, 0.2] });
  // Plates of the crust, with the fire between them.
  for (const [x, y, z, size] of [
    [-0.17, 0.18, 0.1, 0.15],
    [0.17, 0.14, 0.12, 0.15],
    [0.02, 0.13, -0.19, 0.17],
    [-0.13, 0.4, -0.1, 0.13],
    [0.18, 0.36, -0.08, 0.12],
  ] as const)
    block(g, lump, { color: crust, at: [x, y, z], size: [size, size, size], turn: [x * 9, y * 7, z * 9] });
  return build(bake(g));
}
export function oldGear(models: Models): Group {
  const cog = repaint(models.make('cog', 1.5), palette.parts.brass);
  cog.position.y = 0.3;
  cog.rotation.set(-0.35, 0.35, 0);
  return new Group().add(cog);
}
export function spiritGlass(): Group {
  const g = new Group();
  shard(g, 0, 0, 0.06, 0, 0.7);
  shard(g, 0.1, 0.05, 0.6, -0.4, 0.45);
  shard(g, -0.1, 0.04, 0.6, 2.7, 0.42);
  return build(bake(g));
}

/** A furnace whose queue was upgraded. Every level adds a part of the metal that it took. */
export function largerFurnace(models: Models, level: number): readonly Part[] {
  const g = new Group();
  const { stone, blade } = palette;
  const stove = models.make('woodstove', 1);
  stove.position.y = 0.14;
  g.add(stove);
  // A hearth of stone, with a copper lip.
  block(g, shapes.box, { color: stone[1], at: [0, 0.07, 0], size: [1.7, 0.14, 1.5] });
  block(g, shapes.box, { color: blade.copper[0], at: [0, 0.16, 0.7], size: [1.0, 0.07, 0.12] });
  // Bronze: a wood box on one side.
  if (level > 1) {
    const [light, dark] = blade.bronze;
    block(g, shapes.box, { color: dark, at: [-0.72, 0.36, 0.1], size: [0.22, 0.44, 0.8] });
    for (const z of [-0.22, 0.42])
      block(g, shapes.box, { color: light, at: [-0.72, 0.36, z], size: [0.26, 0.48, 0.1] });
  }
  // Iron: a hopper for ore on the other.
  if (level > 2) {
    const [light, dark] = blade.iron;
    block(g, shapes.box, { color: dark, at: [0.72, 0.36, 0.1], size: [0.22, 0.44, 0.8] });
    block(g, shapes.box, { color: light, at: [0.72, 0.6, 0.1], size: [0.3, 0.08, 0.9] });
  }
  // Gold: bands around the pipe, and a corner on every side of the hearth.
  if (level > 3) {
    const [light, dark] = blade.gold;
    for (const y of [1.72, 2.05])
      block(g, round, { color: light, ends: dark, at: [0, y, -0.24], size: [0.24, 0.1, 0.24] });
    for (const x of [-0.78, 0.78])
      for (const z of [-0.68, 0.68])
        block(g, shapes.box, { color: light, at: [x, 0.1, z], size: [0.24, 0.2, 0.24] });
  }
  return bake(g);
}

/** An anvil after so many upgrades. Every level adds a part of the metal that it took. */
export function betterAnvil(models: Models, level: number): readonly Part[] {
  const g = new Group();
  const { stone, blade, wood, woodEnd, parts } = palette;
  const anvil = models.make('anvil', 1);
  anvil.position.y = 0.1;
  g.add(anvil);
  // A floor of stone, with a copper edge at the front.
  block(g, shapes.box, { color: stone[1], at: [0, 0.05, 0], size: [1.7, 0.1, 1.5] });
  block(g, shapes.box, { color: blade.copper[0], at: [0, 0.09, 0.74], size: [1.1, 0.08, 0.1] });
  // Bronze: a tub of water to cool what was forged.
  if (level > 1) {
    const [light, dark] = blade.bronze;
    block(g, round, { color: wood[1], ends: woodEnd, at: [0.58, 0.3, 0.42], size: [0.24, 0.42, 0.24] });
    for (const y of [0.2, 0.42])
      block(g, round, { color: light, ends: dark, at: [0.58, y, 0.42], size: [0.26, 0.06, 0.26] });
    block(g, round, {
      color: palette.water[2],
      at: [0.58, 0.5, 0.42],
      size: [0.2, 0.04, 0.2],
      worn: 0,
      fade: 0,
    });
  }
  // Iron: a rack with a hammer and tongs.
  if (level > 2) {
    const [light, dark] = blade.iron;
    for (const x of [0.2, 0.78])
      block(g, shapes.box, { color: wood[0], at: [x, 0.62, -0.62], size: [0.1, 1.08, 0.1] });
    block(g, shapes.box, { color: dark, at: [0.49, 1.06, -0.62], size: [0.74, 0.1, 0.12] });
    block(g, shapes.box, { color: wood[2], at: [0.38, 0.78, -0.54], size: [0.06, 0.44, 0.06] });
    block(g, shapes.box, { color: light, at: [0.38, 0.58, -0.54], size: [0.24, 0.15, 0.14] });
    for (const x of [0.6, 0.68])
      block(g, shapes.box, { color: light, at: [x, 0.74, -0.54], size: [0.04, 0.52, 0.05] });
  }
  // Steel: corners on the floor, and a brazier of embers.
  if (level > 3) {
    const [light, dark] = blade.steel;
    for (const x of [-0.78, 0.78])
      for (const z of [-0.68, 0.68])
        block(g, shapes.box, { color: light, at: [x, 0.09, z], size: [0.22, 0.16, 0.22] });
    block(g, round, { color: dark, ends: light, at: [-0.62, 0.24, 0.34], size: [0.22, 0.28, 0.22] });
    block(g, round, { color: light, at: [-0.62, 0.38, 0.34], size: [0.25, 0.07, 0.25] });
    for (const [x, z, s] of [
      [-0.68, 0.3, 0.1],
      [-0.55, 0.32, 0.09],
      [-0.62, 0.43, 0.09],
    ] as const)
      block(g, lump, { color: parts.ember[0], at: [x, 0.43, z], size: [s, s * 0.8, s], fade: 0 });
  }
  return bake(g);
}

/** Two stoves on one hearth, with an ember stone between them. */
export function twinFurnace(models: Models): readonly Part[] {
  const g = new Group();
  const { stone, parts, blade } = palette;
  block(g, shapes.box, { color: stone[1], at: [0, 0.09, 0], size: [1.86, 0.18, 1.5] });
  for (const side of [-1, 1]) {
    const stove = models.make('woodstove', 0.8);
    stove.position.set(side * 0.46, 0.16, 0);
    g.add(stove);
    block(g, shapes.box, { color: blade.copper[1], at: [side * 0.46, 0.2, 0.62], size: [0.7, 0.1, 0.18] });
  }
  // A copper pipe carries the heat from one to the other.
  block(g, shapes.cylinder, {
    color: blade.copper[0],
    ends: blade.copper[1],
    at: [0, 1.36, -0.1],
    size: [0.1, 0.9, 0.1],
    turn: [0, 0, QUARTER],
  });
  for (const x of [-0.32, 0.32])
    block(g, shapes.cylinder, {
      color: blade.gold[0],
      at: [x, 1.36, -0.1],
      size: [0.14, 0.08, 0.14],
      turn: [0, 0, QUARTER],
    });
  block(g, round, {
    color: blade.gold[1],
    at: [0, 1.38, 0.02],
    size: [0.24, 0.12, 0.24],
    turn: [QUARTER, 0, 0],
  });
  block(g, lump, {
    color: parts.ember[1],
    at: [0, 1.38, 0.1],
    size: [0.16, 0.16, 0.13],
    turn: [0.4, 0.3, 0],
  });
  return bake(g);
}

/** A large chest with a gear on its lid and two at its lock. */
export function clockworkChest(models: Models): readonly Part[] {
  const g = new Group();
  const chest = models.make('chestLarge', 0.8);
  g.add(chest);
  const gear = (x: number, y: number, z: number, size: number, turn: readonly [number, number, number]) => {
    const cog = repaint(models.make('cog', size), palette.parts.brass);
    cog.position.set(x, y, z);
    cog.rotation.set(...turn);
    g.add(cog);
  };
  gear(-0.42, 0.42, 0.72, 1.7, [0, 0, 0.1]);
  gear(0.04, 0.24, 0.76, 1.1, [0, 0, 0.35]);
  gear(0.9, 0.42, 0.05, 1.5, [0, QUARTER, 0.2]);
  const { gold } = palette.blade;
  // The key that winds it up.
  block(g, shapes.cylinder, { color: gold[1], at: [0.42, 1.16, 0], size: [0.05, 0.36, 0.05] });
  for (const x of [0.3, 0.54]) block(g, hoop, { color: gold[0], at: [x, 1.4, 0], size: [0.13, 0.13, 0.13] });
  return bake(g);
}

/** Where the light of the spirit lantern floats. */
export const SPIRIT_LIGHT = 2.35;
/** A staff in a ring of stones, with a flame of spirit glass above it. */
export function spiritLantern(models: Models): readonly Part[] {
  const g = new Group();
  const { stone, parts, blade } = palette;
  block(g, round, { color: stone[1], at: [0, 0.1, 0], size: [0.5, 0.2, 0.5] });
  block(g, round, { color: stone[2], at: [0, 0.24, 0], size: [0.36, 0.12, 0.36] });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    shard(g, Math.cos(a) * 0.34, Math.sin(a) * 0.34, 0.35, -a, 0.34 + (i % 2) * 0.12);
  }
  const staff = models.make('staff', 0.9);
  staff.position.y = 0.95;
  g.add(staff);
  block(g, drop, { color: parts.glassTip, at: [0, SPIRIT_LIGHT, 0], size: [0.2, 0.32, 0.2] });
  for (const lean of [0.35, -0.35])
    block(g, hoop, {
      color: blade.gold[0],
      at: [0, SPIRIT_LIGHT, 0],
      size: [0.36, 0.36, 0.36],
      turn: [QUARTER + lean, lean, 0],
    });
  return bake(g);
}

/** Height of the middle of a trophy on its wall. */
const HOOK = 1.42;
/** A skull on a plaque with the weapons of the captain behind it. The rim shows the rank, and gold has a crown. */
export function wallTrophy(models: Models, captain: CaptainId, rank: Rank): readonly Part[] {
  const g = new Group();
  const { medals, trophyWood, captains } = palette;
  const [light, dark] = medals[rank - 1]!;
  block(g, round, {
    color: light,
    ends: light,
    at: [0, 0, 0],
    size: [0.56, 0.1, 0.56],
    turn: [QUARTER, 0, 0],
  });
  block(g, round, {
    color: trophyWood,
    ends: trophyWood,
    at: [0, 0, 0.03],
    size: [0.47, 0.1, 0.47],
    turn: [QUARTER, 0, 0],
  });
  const crossed = (id: 'maul' | 'dagger' | 'staff', size: number, lean: number, low = 0) => {
    for (const side of captain === 'whisper' ? [1] : [-1, 1]) {
      const weapon = models.make(id, size);
      weapon.rotation.z = side * lean;
      weapon.position.set(Math.sin(side * lean) * low, -low * Math.cos(lean), 0.12 + side * 0.02);
      g.add(weapon);
    }
  };
  if (captain === 'grumm') crossed('maul', 0.72, 0.8, 0.1);
  if (captain === 'skitter') crossed('dagger', 0.95, 0.8, 0.36);
  if (captain === 'whisper') crossed('staff', 0.62, 0.7, 0.18);
  const size = captain === 'grumm' ? 0.72 : 0.62;
  const skull = repaint(models.make('skull', size), palette.bones[0]);
  skull.position.set(0, -0.32, 0.26);
  g.add(skull);
  // The eyes still glow a little in the color of the captain.
  for (const side of [-1, 1]) {
    const at = [side * 0.19 * size, -0.32 + 0.36 * size, 0.26 + 0.33 * size] as const;
    const eye = 0.13 * size;
    block(g, shapes.ball, { color: palette.parts.crust, at, size: [eye, eye * 1.1, eye] });
    const light = [at[0], at[1], at[2] + eye * 0.75] as const;
    block(g, shapes.ball, {
      color: captains[captain].glow,
      at: light,
      size: [eye * 0.45, eye * 0.45, eye * 0.45],
    });
  }
  // A band under it in the color of the captain.
  block(g, shapes.box, { color: captains[captain].color, at: [0, -0.5, 0.16], size: [0.62, 0.17, 0.08] });
  block(g, drop, { color: light, at: [0, -0.5, 0.22], size: [0.08, 0.08, 0.05] });
  if (rank === 3) {
    block(g, round, { color: dark, at: [0, 0.34, 0.27], size: [0.2, 0.08, 0.2] });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + QUARTER;
      block(g, point, {
        color: light,
        at: [Math.cos(a) * 0.17, 0.44, 0.27 + Math.sin(a) * 0.17],
        size: [0.06, 0.18, 0.06],
      });
    }
  }
  const hung = new Group().add(g);
  g.position.y = HOOK;
  return bake(new Group().add(hung));
}
