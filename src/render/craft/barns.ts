import { CatmullRomCurve3, Group, LatheGeometry, TorusGeometry, Vector2, Vector3, TubeGeometry } from 'three';
import type { LivestockId } from '../../core/data';
import { bake, build, type Part } from '../engine/geometry';
import { palette } from '../palette';
import { block, shapes, smooth } from './block';

type Triple = readonly [number, number, number];

/** Where the trough stands, seen from the middle of a home that looks forward, and how large it is. */
export const TROUGH = {
  hen: { at: [0.44, 0.56], wide: 0.56, deep: 0.22, high: 0.2 },
  sheep: { at: [0, 0.66], wide: 1.1, deep: 0.28, high: 0.3 },
  cow: { at: [0, 0.78], wide: 1.2, deep: 0.34, high: 0.38 },
} as const satisfies Record<
  LivestockId,
  { at: readonly [x: number, z: number]; wide: number; deep: number; high: number }
>;

/** Rows of boards that lie over each other, from the gutter at `from` up to the ridge at `to`. */
function slope(
  g: Group,
  colors: readonly string[],
  [fromZ, fromY]: readonly [number, number],
  [toZ, toY]: readonly [number, number],
  width: number,
  rows: number,
): void {
  const [dz, dy] = [toZ - fromZ, toY - fromY];
  const long = Math.hypot(dz, dy);
  const turn = Math.atan2(-dy, dz);
  const row = long / rows;
  for (let i = 0; i < rows; i++) {
    const k = (i + 0.5) / rows;
    block(g, shapes.box, {
      color: colors[i % colors.length]!,
      // The lower edge of every row lies on the one before.
      at: [0, fromY + dy * k + 0.03, fromZ + dz * k],
      size: [width - (i % 2) * 0.05, 0.085, row * 1.24],
      turn: [turn + Math.sign(dz) * 0.09, 0, 0],
      worn: 0.03,
    });
  }
}
/** A side wall with a point, made of upright boards. */
function boards(
  g: Group,
  colors: readonly string[],
  {
    x,
    z,
    wide,
    low,
    high,
    peak,
  }: { x: number; z: number; wide: number; low: number; high: number; peak: number },
  n: number,
): void {
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n - 0.5;
    const top = high + (peak - high) * (1 - Math.abs(k) * 2);
    block(g, shapes.box, {
      color: colors[i % colors.length]!,
      at: [x, (low + top) / 2, z + k * wide],
      size: [0.08, top - low, (wide / n) * 0.97],
      worn: 0.02,
    });
  }
}
function straw(g: Group, at: Triple, size: Triple): void {
  block(g, shapes.ball, { color: palette.barns.straw[0], at, size, fade: 0.22 });
}
/** A box of planks without a lid. What lies in it changes, so the view adds that. */
function trough(g: Group, who: LivestockId): void {
  const { at, wide, deep, high } = TROUGH[who];
  const { leg, trim, dark } = palette.barns;
  const [x, z] = at;
  for (const side of [-1, 1]) {
    block(g, shapes.box, {
      color: leg,
      at: [x, high * 0.62, z + side * deep * 0.5],
      size: [wide, high * 0.72, 0.06],
      turn: [side * 0.16, 0, 0],
      worn: 0.02,
    });
    block(g, shapes.box, {
      color: trim,
      at: [x + side * wide * 0.5, high * 0.52, z],
      size: [0.07, high * 1.04, deep * 1.16],
      worn: 0.02,
    });
  }
  block(g, shapes.box, { color: dark, at: [x, high * 0.36, z], size: [wide, 0.05, deep], worn: 0 });
}

/** On legs, with a ramp to its round door. */
function henHouse(g: Group): void {
  const { hen, trim, leg, dark, straw: hay } = palette.barns;
  const [z, low] = [-0.24, 0.42];
  for (const x of [-0.5, 0.5])
    for (const side of [-0.3, 0.3])
      block(g, shapes.box, { color: leg, at: [x, 0.25, z + side], size: [0.12, 0.5, 0.12] });
  block(g, shapes.box, { color: leg, at: [0, low, z], size: [1.2, 0.1, 0.86] });
  // The front and the back, of boards that lie over each other.
  for (const side of [-1, 1])
    for (let i = 0; i < 3; i++)
      block(g, shapes.box, {
        color: hen[i % hen.length]!,
        at: [0, low + 0.14 + i * 0.19, z + side * (0.36 - i * 0.008)],
        size: [1.1, 0.205, 0.08],
        turn: [side * -0.07, 0, 0],
        worn: 0.02,
      });
  for (const x of [-0.52, 0.52])
    boards(g, hen, { x, z, wide: 0.74, low: low + 0.04, high: 0.98, peak: 1.38 }, 5);
  for (const x of [-0.54, 0.54])
    for (const side of [-0.37, 0.37])
      block(g, shapes.box, { color: trim, at: [x, 0.72, z + side], size: [0.1, 0.58, 0.1] });
  // The door with its frame, and some straw that sticks out.
  const front = z + 0.395;
  block(g, shapes.cylinder, {
    color: trim,
    at: [-0.16, 0.73, front],
    size: [0.23, 0.07, 0.23],
    turn: [Math.PI / 2, 0, 0],
  });
  block(g, shapes.cylinder, {
    color: dark,
    at: [-0.16, 0.73, front + 0.02],
    size: [0.17, 0.06, 0.17],
    turn: [Math.PI / 2, 0, 0],
    worn: 0,
    fade: 0,
  });
  straw(g, [-0.16, 0.6, front + 0.03], [0.13, 0.05, 0.06]);
  // A little window with a cross in it.
  block(g, shapes.box, { color: trim, at: [0.28, 0.76, front], size: [0.27, 0.27, 0.05] });
  for (const [dx, dy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const)
    block(g, shapes.box, {
      color: hay[1],
      at: [0.28 + dx * 0.055, 0.76 + dy * 0.055, front + 0.02],
      size: [0.085, 0.085, 0.04],
      worn: 0,
      fade: 0,
    });
  // The ramp.
  block(g, shapes.box, { color: leg, at: [-0.16, 0.25, 0.52], size: [0.3, 0.06, 0.82], turn: [0.58, 0, 0] });
  for (let i = 0; i < 4; i++)
    block(g, shapes.box, {
      color: trim,
      at: [-0.16, 0.1 + i * 0.115, 0.79 - i * 0.176],
      size: [0.27, 0.04, 0.05],
      turn: [0.58, 0, 0],
      worn: 0.01,
    });
  // A nest box at the side, with its own little roof.
  block(g, shapes.box, { color: hen[1], at: [0.68, 0.6, z], size: [0.28, 0.3, 0.5] });
  block(g, shapes.box, {
    color: palette.barns.roofs.hen[0],
    at: [0.7, 0.79, z],
    size: [0.38, 0.06, 0.58],
    turn: [0, 0, -0.25],
  });
  slope(g, palette.barns.roofs.hen, [z + 0.55, 0.9], [z, 1.42], 1.36, 4);
  slope(g, palette.barns.roofs.hen, [z - 0.55, 0.9], [z, 1.42], 1.36, 4);
  block(g, shapes.cylinder, {
    color: trim,
    at: [0, 1.48, z],
    size: [0.065, 1.4, 0.065],
    turn: [0, 0, Math.PI / 2],
  });
  trough(g, 'hen');
}

/** A shelter that is open at the front, with a roof of straw. */
function sheepFold(g: Group): void {
  const { sheep, trim, leg, dark, straw: hay } = palette.barns;
  const [back, front] = [-0.72, 0.28];
  for (const x of [-0.78, 0.78]) {
    block(g, shapes.cylinder, { color: leg, ends: trim, at: [x, 0.62, front], size: [0.085, 1.24, 0.085] });
    block(g, shapes.cylinder, { color: leg, ends: trim, at: [x, 0.46, back], size: [0.085, 0.92, 0.085] });
    // Low sides, so that the sheep inside would show.
    for (const [i, y] of [0.2, 0.44, 0.68].entries())
      block(g, shapes.box, {
        color: sheep[i % sheep.length]!,
        at: [x, y, (back + front) / 2],
        size: [0.07, 0.2, front - back],
        worn: 0.02,
      });
  }
  for (const [i, y] of [0.18, 0.42, 0.66, 0.86].entries())
    block(g, shapes.box, {
      color: sheep[i % sheep.length]!,
      at: [0, y, back],
      size: [1.56, 0.225, 0.08],
      worn: 0.02,
    });
  block(g, shapes.box, { color: dark, at: [0, 0.03, -0.22], size: [1.5, 0.05, 0.94], worn: 0 });
  straw(g, [-0.28, 0.06, -0.3], [0.46, 0.13, 0.32]);
  straw(g, [0.34, 0.05, -0.16], [0.36, 0.1, 0.26]);
  block(g, shapes.cylinder, {
    color: trim,
    at: [0, 1.22, front],
    size: [0.07, 1.8, 0.07],
    turn: [0, 0, Math.PI / 2],
  });
  slope(g, palette.barns.roofs.sheep, [front + 0.34, 1.16], [back - 0.14, 0.92], 1.9, 1);
  // Bundles of straw over it, the upper ones on top of the lower ones.
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 6; i++) {
      const k = (row + 0.4) / 3;
      block(g, shapes.cylinder, {
        color: hay[(i + row) % hay.length]!,
        at: [-0.81 + i * 0.324 + (row % 2) * 0.02, 1.3 - k * 0.24 - row * 0.005, front + 0.3 - k * 1.3],
        size: [0.19, 0.54, 0.115],
        turn: [Math.PI / 2 - 0.19, 0, 0],
        worn: 0.05,
      });
    }
  trough(g, 'sheep');
}

/** A small red barn with white beams. */
function cowShed(g: Group): void {
  const { cow, white, leg, dark, straw: hay } = palette.barns;
  const [z, wide, deep] = [-0.3, 1.7, 1.16];
  const front = z + deep / 2;
  const x = wide / 2;
  for (const side of [-x, x])
    for (let i = 0; i < 5; i++)
      block(g, shapes.box, {
        color: cow[i % cow.length]!,
        at: [side, 0.6, z + ((i + 0.5) / 5 - 0.5) * deep],
        size: [0.09, 1.2, (deep / 5) * 0.97],
        worn: 0.02,
      });
  // The front and the back follow the roof, which breaks halfway.
  const heightAt = (k: number) => {
    const off = Math.abs(k) * 2;
    return off > 0.56 ? 1.2 + ((1 - off) / 0.44) * 0.42 : 1.62 + ((0.56 - off) / 0.56) * 0.24;
  };
  const n = 9;
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n - 0.5;
    const top = heightAt(k);
    const isOpen = Math.abs(k) < 0.3;
    for (const [at, low] of [
      [front, isOpen ? 1.06 : 0],
      [z - deep / 2, 0],
    ] as const)
      block(g, shapes.box, {
        color: cow[i % cow.length]!,
        at: [k * wide, (low + top) / 2, at],
        size: [(wide / n) * 0.97, top - low, 0.09],
        worn: 0.02,
      });
  }
  block(g, shapes.box, {
    color: dark,
    at: [0, 0.55, z - 0.06],
    size: [1.1, 1.06, deep - 0.14],
    worn: 0,
    fade: 0,
  });
  straw(g, [-0.16, 0.06, front - 0.02], [0.42, 0.15, 0.2]);
  straw(g, [0.28, 0.05, front + 0.02], [0.26, 0.1, 0.16]);
  // White beams around the opening and at the corners, and a loft door with a cross.
  for (const side of [-0.53, 0.53])
    block(g, shapes.box, { color: white, at: [side, 0.54, front + 0.04], size: [0.1, 1.08, 0.08] });
  block(g, shapes.box, { color: white, at: [0, 1.1, front + 0.04], size: [1.16, 0.11, 0.09] });
  for (const side of [-x, x])
    block(g, shapes.box, { color: white, at: [side, 0.6, front + 0.02], size: [0.12, 1.2, 0.12] });
  block(g, shapes.box, { color: white, at: [0, 1.42, front + 0.03], size: [0.4, 0.38, 0.07] });
  block(g, shapes.box, { color: cow[1]!, at: [0, 1.42, front + 0.05], size: [0.29, 0.27, 0.07], worn: 0.01 });
  for (const turn of [-0.75, 0.75])
    block(g, shapes.box, {
      color: white,
      at: [0, 1.42, front + 0.08],
      size: [0.05, 0.36, 0.05],
      turn: [0, 0, turn],
      worn: 0.01,
    });
  // The roof, from side to side.
  const top = new Group();
  const colors = palette.barns.roofs.cow;
  for (const side of [-1, 1]) {
    slope(top, colors, [side * (x + 0.14), 1.12], [side * x * 0.54, 1.66], deep + 0.36, 3);
    slope(top, colors, [side * (x * 0.56), 1.66], [0, 1.93], deep + 0.36, 2);
  }
  block(top, shapes.cylinder, {
    color: leg,
    at: [0, 1.98, 0],
    size: [0.07, deep + 0.42, 0.07],
    turn: [0, 0, Math.PI / 2],
  });
  top.rotation.y = Math.PI / 2;
  top.position.z = z;
  g.add(top);
  block(g, shapes.box, {
    color: hay[0],
    at: [0.98, 0.17, 0.42],
    size: [0.36, 0.32, 0.46],
    turn: [0, 0.3, 0],
    worn: 0.06,
  });
  block(g, shapes.box, {
    color: hay[2] ?? hay[0],
    at: [0.98, 0.17, 0.42],
    size: [0.375, 0.335, 0.07],
    turn: [0, 0.3, 0],
    worn: 0.02,
  });
  trough(g, 'cow');
}

const HOMES = { henhouse: henHouse, sheepfold: sheepFold, cowshed: cowShed } as const;
export type BarnPiece = keyof typeof HOMES;
export const isBarnPiece = (id: string): id is BarnPiece => id in HOMES;
export function barnPiece(id: BarnPiece): readonly Part[] {
  const g = new Group();
  HOMES[id](g);
  return bake(g);
}

/** What lies in a trough, one pace wide. */
export function feed(): readonly Part[] {
  const g = new Group();
  const { feed: colors } = palette.barns;
  block(g, shapes.ball, { color: colors[0], at: [0, 0, 0], size: [0.5, 0.11, 0.16], fade: 0.25 });
  for (const [x, z, i] of [
    [-0.3, 0.03, 1],
    [-0.1, -0.05, 2],
    [0.12, 0.05, 1],
    [0.3, -0.02, 2],
    [0, 0.01, 1],
  ] as const)
    block(g, shapes.ball, {
      color: colors[i],
      at: [x, 0.075, z],
      size: [0.085, 0.07, 0.065],
      turn: [0, i * 2 + x * 9, 0],
    });
  return bake(g);
}

/** The outline of half an egg, from its foot up. */
const SHELL = Array.from({ length: 9 }, (_, i) => {
  const a = (i / 8) * Math.PI;
  return new Vector2(Math.sin(a) * (0.17 + 0.022 * Math.cos(a)), 0.21 - Math.cos(a) * 0.225);
});
const shell = smooth(new LatheGeometry(SHELL, 14));
export function egg(g: Group, color: string, at: Triple, turn: Triple, size = 1): void {
  block(g, shell, { color, at, size: [size, size, size], turn, fade: 0.08 });
}
/** Three eggs that lean on each other, in some straw. */
export function eggs(): Group {
  const g = new Group();
  const { shell: colors } = palette.egg;
  straw(g, [0, 0.05, 0], [0.42, 0.1, 0.36]);
  egg(g, colors[0], [-0.17, 0.06, 0.02], [0.1, 0, 0.3]);
  egg(g, colors[1], [0.18, 0.06, -0.01], [-0.1, 0.5, -0.34]);
  egg(g, colors[2], [0.02, 0.07, 0.19], [0.5, 0, 0.04], 0.94);
  return build(bake(g));
}

/** A ball of wool with its thread around it, and a loose end. */
export function wool(): Group {
  const g = new Group();
  const { ball, thread } = palette.wool;
  block(g, shapes.ball, { color: ball, at: [0, 0.33, 0], size: [0.31, 0.31, 0.31] });
  const ring = (turn: Triple, off: number, color: string, r = 0.315) => {
    const torus = smooth(new TorusGeometry(Math.sqrt(r ** 2 - off ** 2), 0.045, 5, 16));
    block(g, torus.translate(0, 0, off), { color, at: [0, 0.33, 0], size: [1, 1, 1], turn });
  };
  for (let k = -3; k <= 3; k++) ring([0.9, 0.55, 0], k * 0.084, k % 2 ? thread : ball);
  for (let k = -1; k <= 1; k++) ring([-0.5, 0.95, 0.3], k * 0.084, k ? ball : thread, 0.34);
  const end = new CatmullRomCurve3([
    new Vector3(0.1, 0.05, 0.26),
    new Vector3(0.34, 0.045, 0.34),
    new Vector3(0.44, 0.045, 0.16),
    new Vector3(0.64, 0.045, 0.24),
  ]);
  block(g, smooth(new TubeGeometry(end, 12, 0.042, 5)), { color: thread, at: [0, 0, 0], size: [1, 1, 1] });
  return build(bake(g));
}
