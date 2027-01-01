import { BoxGeometry, ConeGeometry, type Group, Group as ThreeGroup, TorusGeometry } from 'three';
import type { LandmarkId } from '../../core/data';
import { Rng } from '../../core/rng';
import { bake, build, loosePieces, type LoosePiece, type Part } from '../engine/geometry';
import type { ModelId, Models } from '../engine/models';
import { palette } from '../palette';
import { lantern } from './lantern';
import { flower } from './nature';
import { block, shapes } from './block';
import { lighthouse } from './lighthouse';

/** KayKit has no broken versions of these. So its models are taken apart, and the ruins are made of the pieces. */
type Make = (g: Group, models: Models, step: number) => void;

const { stone, wood, woodEnd, post, sail } = palette;

/** Adds some pieces of a model, moved, turned or made larger as a whole. */
function put(g: Group, pieces: readonly LoosePiece[], lay: (group: Group) => void = () => undefined): Group {
  const group = build(pieces.map((p) => p.part));
  lay(group);
  g.add(group);
  return group;
}
const taken = new Map<ModelId, LoosePiece[]>();
function piecesOf(models: Models, id: ModelId): LoosePiece[] {
  let pieces = taken.get(id);
  if (!pieces) taken.set(id, (pieces = loosePieces(models.parts(id))));
  return pieces;
}

/** Stones that fell in a heap. */
export function heap(
  g: Group,
  seed: number,
  count: number,
  x: number,
  z: number,
  wide: number,
  size: number,
): void {
  const rng = new Rng(seed);
  for (let i = 0; i < count; i++) {
    const [angle, d] = [rng.range(0, Math.PI * 2), Math.sqrt(rng.next())];
    const s = size * rng.range(0.6, 1.15);
    block(g, shapes.box, {
      color: rng.pick(stone),
      at: [x + Math.cos(angle) * d * wide, s * 0.35 + (1 - d) * size * 0.9, z + Math.sin(angle) * d * wide],
      size: [s, s * 0.8, s * 0.9],
      turn: [rng.range(-0.5, 0.5), rng.range(0, 3), rng.range(-0.5, 0.5)],
    });
  }
}
/** Planks lying about. */
export function planks(
  g: Group,
  seed: number,
  count: number,
  x: number,
  z: number,
  wide: number,
  long = 1.8,
): void {
  const rng = new Rng(seed);
  for (let i = 0; i < count; i++)
    block(g, shapes.box, {
      color: rng.pick(wood),
      at: [x + rng.range(-wide, wide), 0.09 + i * 0.05, z + rng.range(-wide, wide)],
      size: [long * rng.range(0.6, 1.1), 0.1, 0.3],
      turn: [rng.range(-0.06, 0.06), rng.range(0, 3), rng.range(-0.1, 0.1)],
    });
}
export function pole(
  g: Group,
  from: readonly [number, number, number],
  to: readonly [number, number, number],
  width: number,
  color: string = post,
): void {
  const [dx, dy, dz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const length = Math.hypot(dx, dy, dz);
  const mesh = block(g, shapes.cylinder, {
    color,
    ends: woodEnd,
    at: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
    size: [width, length, width],
  });
  mesh.rotation.set(Math.atan2(Math.hypot(dx, dz), dy), Math.atan2(dx, dz), 0, 'YXZ');
}
/** Poles and boards around something that is being built. */
function scaffold(g: Group, radius: number, height: number, floors: number): void {
  const corners = [0, 1, 2, 3].map((i) => {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    return [Math.cos(a) * radius, Math.sin(a) * radius] as const;
  });
  corners.forEach(([x, z], i) => {
    const [u, v] = corners[(i + 1) % 4]!;
    pole(g, [x, 0, z], [x, height, z], 0.11);
    for (let floor = 1; floor <= floors; floor++) {
      const y = (height * floor) / (floors + 0.35);
      pole(g, [x, y, z], [u, y, v], 0.08, wood[1]);
      const side = block(g, shapes.box, {
        color: wood[floor % 3]!,
        at: [(x + u) / 2, y + 0.1, (z + v) / 2],
        size: [radius * 1.3, 0.09, 0.55],
      });
      side.rotation.y = -Math.atan2(v - z, u - x);
    }
    pole(g, [x, 0, z], [u, height / (floors + 0.35), v], 0.06, wood[2]);
  });
}

// ---------- The mill ----------

export const MILL_SIZE = 6.4;
/** The middle of the sails, in the space of the finished mill. */
export const MILL_HUB = [0, 0.957 * MILL_SIZE, 0.36 * MILL_SIZE] as const;
const isSail = ({ min, max }: LoosePiece) => min.z > 0.325 && max.y > 0.5;
const isCap = (p: LoosePiece) => p.min.y > 0.66 && !isSail(p);
/** What people put around the mill: crates, the cart and sacks. */
const isMillYard = ({ max, min }: LoosePiece) =>
  max.y < 0.21 && (min.x > 0.23 || max.x < -0.2) && !(min.y > 0.02 && max.y < 0.2 && max.x - min.x < 0.075);
const isCloth = ({ triangles }: LoosePiece) => triangles === 2;

/** The sails, around their middle. */
export function millSails(models: Models, cloth = true): Part[] {
  const g = new ThreeGroup();
  put(
    g,
    piecesOf(models, 'mill').filter((p) => isSail(p) && (cloth || !isCloth(p))),
    (sails) => {
      sails.scale.setScalar(MILL_SIZE);
      sails.position.set(-MILL_HUB[0], -MILL_HUB[1], -MILL_HUB[2]);
    },
  );
  return bake(g);
}
const mill: Make = (g, models, step) => {
  const pieces = piecesOf(models, 'mill');
  const large = (group: Group) => group.scale.setScalar(MILL_SIZE);
  put(
    g,
    pieces.filter((p) => !isSail(p) && !isCap(p) && (step > 3 || !isMillYard(p))),
    large,
  );
  // The cap slid off its ring.
  put(g, pieces.filter(isCap), (cap) => {
    large(cap);
    if (step > 1) return;
    cap.rotation.set(0.1, 0.5, 0.17);
    cap.position.set(0.75, -0.42, 0.1);
  });
  if (step === 0) {
    // Two of the four sails lie at its foot, and one hangs on by a nail.
    const half = pieces.filter((p) => isSail(p) && (p.max.x < 0.01 || p.max.y < 0.9) && !(p.triangles > 70));
    put(g, half, (sails) => {
      large(sails);
      sails.scale.multiplyScalar(0.95);
      sails.rotation.set(-1.05, 0.25, 0.5, 'YXZ');
      sails.position.set(3.1, -1.6, 5.1);
    });
    planks(g, 5, 7, 0.4, 3.3, 1.1);
    planks(g, 9, 4, -2.7, 1.8, 0.7);
  }
  if (step === 2) scaffold(g, 3.1, 5.6, 2);
  if (step === 2) planks(g, 3, 4, 3.1, 1.3, 0.3);
};

// ---------- The mine ----------

const MINE_SIZE = 6;
const isRail = ({ max, min }: LoosePiece) => max.y < 0.055 && Math.abs(min.x + max.x) < 0.2;
const isFrame = ({ min, max }: LoosePiece) =>
  min.z > 0.35 && max.z < 0.53 && max.y > 0.45 && max.y < 0.53 && min.x > -0.28 && max.x < 0.28;
const isBanner = ({ min, max }: LoosePiece) => min.z > 0.48 && max.z < 0.51 && max.y < 0.43;
const isMineYard = ({ triangles }: LoosePiece) => triangles > 120;

const mine: Make = (g, models, step) => {
  const pieces = piecesOf(models, 'mine');
  const large = (group: Group) => group.scale.setScalar(MINE_SIZE);
  const extra = (p: LoosePiece) => isRail(p) || isFrame(p) || isBanner(p) || isMineYard(p);
  put(
    g,
    pieces.filter((p) => !extra(p)),
    large,
  );
  // It is always dark inside.
  block(g, shapes.box, { color: palette.dark, at: [0, 1.3, 2.62], size: [1.95, 2.6, 0.12] });
  if (step > 1) put(g, pieces.filter(isFrame), large);
  if (step > 2) put(g, pieces.filter(isRail), large);
  if (step > 3)
    put(
      g,
      pieces.filter((p) => isBanner(p) || isMineYard(p)),
      large,
    );
  if (step === 0) {
    heap(g, 4, 26, 0, 3.5, 1.35, 1.05);
    pole(g, [-1.6, 0.1, 4.6], [0.5, 2.1, 3.2], 0.16);
    pole(g, [1.7, 0.1, 4.4], [0.9, 2.3, 3], 0.16);
  }
  if (step === 1) {
    pole(g, [-1.2, 0, 2.9], [-1.05, 2.5, 2.7], 0.17);
    pole(g, [-1.05, 2.4, 2.8], [1.2, 0.3, 3.1], 0.17);
    planks(g, 6, 3, 1.4, 3.9, 0.4);
  }
  if (step === 2) planks(g, 8, 4, 2.1, 4, 0.4);
  if (step > 3)
    for (const x of [-1.6, 1.6]) {
      block(g, shapes.box, { color: post, at: [x, 2.95, 2.8], size: [0.14, 0.14, 0.7] });
      g.add(lantern(models, [x, 2.9, 3.02], 0.62));
    }
};
/** Where its lanterns hang. */
export const MINE_LAMP = [0, 2.35, 3.1] as const;

// ---------- The ship ----------

const SHIP_SIZE = 4.6;
const isMast = ({ min, max }: LoosePiece) => max.y - min.y > 1.1 && max.x - min.x < 0.4;
const isMainMast = (p: LoosePiece) => isMast(p) && p.max.y > 2;
const isHull = ({ min, max }: LoosePiece) => max.z - min.z > 2 || (max.y < 0.61 && max.y - min.y < 0.12);
const isYard = (p: LoosePiece) => p.triangles === 24;

const wreck: Make = (g, models, step) => {
  const pieces = piecesOf(models, 'ship');
  const ship = new ThreeGroup();
  ship.scale.setScalar(SHIP_SIZE);
  const isOnHull = (p: LoosePiece) => isHull(p) && p.max.y < 0.61 && !isYard(p);
  put(ship, pieces.filter(isOnHull));
  if (step < 2) {
    ship.rotation.set(0.16, 0, 0.36);
    ship.position.y = -0.55;
    // Stumps where the masts were.
    put(ship, pieces.filter(isMast), (masts) => {
      masts.scale.y = 0.33;
      masts.position.y = 0.1;
    });
  } else {
    ship.position.y = 0.32;
    // Blocks on both sides hold it upright.
    for (const z of [-2.4, 0.4, 3])
      for (const side of [-1, 1]) {
        pole(g, [side * 2.35, 0, z], [side * 1.75, 1.75, z], 0.13);
        block(g, shapes.box, { color: wood[1], at: [side * 0.7, 0.2, z], size: [1.5, 0.4, 0.4] });
      }
  }
  if (step > 2)
    put(
      ship,
      pieces.filter((p) => isMast(p) || isYard(p)),
    );
  if (step > 3)
    put(
      ship,
      pieces.filter((p) => !isOnHull(p) && !isMast(p) && !isYard(p)),
    );
  g.add(ship);
  if (step === 0) {
    // The main mast lies across the deck, with what is left of its sails.
    put(
      g,
      pieces.filter((p) => isMainMast(p) || (isYard(p) && p.min.y > 1.2 && Math.abs(p.max.z) < 0.2)),
      (mast) => {
        mast.scale.setScalar(SHIP_SIZE);
        mast.rotation.set(0.25, 0.5, -1.5, 'YXZ');
        mast.position.set(-3.3, 1.2, 0.6);
      },
    );
    block(g, shapes.box, {
      color: sail.cloth,
      at: [2.7, 0.22, 1.2],
      size: [2.1, 0.12, 1.7],
      turn: [0.05, 0.5, 0.1],
    });
    block(g, shapes.box, {
      color: sail.stripe,
      at: [2.75, 0.26, 1.2],
      size: [0.5, 0.12, 1.72],
      turn: [0.05, 0.5, 0.1],
    });
    planks(g, 12, 8, 2.4, -1.4, 0.9);
    planks(g, 15, 4, 1.6, 3.6, 0.7);
  }
  if (step === 2) planks(g, 2, 4, 2.9, 1.8, 0.3);
};

// ---------- The oak ----------

const OAK_SIZE = 3.1;
const oak: Make = (g, models, step) => {
  if (step < 2) g.add(models.make('treeBare', OAK_SIZE));
  else if (step > 3) g.add(models.make('treeRound', OAK_SIZE));
  else {
    // Its first leaves are yellow, and the crown is still small.
    const isCrown = ({ max }: LoosePiece) => max.y > 2;
    const isLeaves = ({ min, max }: LoosePiece) => min.y > 0.5 && max.z - min.z > 0.4 && max.y - min.y > 0.4;
    put(
      g,
      piecesOf(models, 'treeRound').filter((p) => !isLeaves(p)),
      (trunk) => trunk.scale.setScalar(OAK_SIZE),
    );
    for (const p of piecesOf(models, 'treeRoundAutumn').filter(isLeaves)) {
      const middle = p.min.clone().add(p.max).multiplyScalar(0.5);
      const size = isCrown(p) ? 0.72 : 0.6;
      put(g, [p], (leaves) => {
        leaves.scale.setScalar(OAK_SIZE * size);
        leaves.position.copy(middle).multiplyScalar(OAK_SIZE * (1 - size));
        if (isCrown(p)) leaves.position.y -= 0.8;
      });
    }
  }
  if (step === 0) thorns(g);
  if (step === 3)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.6;
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      pole(g, [cos * 2.9, 0, sin * 2.9], [cos * 1.9, 5.3, sin * 1.9], 0.15);
      pole(g, [cos * 2.5, 1, sin * 2.5], [cos * 0.6, 1.4, sin * 0.6], 0.1, wood[2]);
    }
  if (step > 3) {
    const rng = new Rng(7);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const d = rng.range(1.7, 2.5);
      const at = [Math.cos(a) * d, Math.sin(a) * d] as const;
      const one = build(flower(Math.floor(rng.next() * palette.petals.length)));
      one.position.set(at[0], 0, at[1]);
      one.rotation.y = a * 3;
      one.scale.setScalar(1.15);
      g.add(one);
    }
  }
};
/** Dark arches with thorns that choke the tree. */
function thorns(g: Group): void {
  const rng = new Rng(21);
  const thorn = new ConeGeometry(1, 1, 4);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const r = rng.range(1.1, 1.9);
    const d = rng.range(1, 1.7);
    const arch = new ThreeGroup();
    arch.position.set(Math.cos(a) * d, -0.1, Math.sin(a) * d);
    arch.rotation.set(rng.range(-0.3, 0.3), rng.range(0, 3), 0);
    const color = palette.thorns[i % 2]!;
    block(arch, new TorusGeometry(r, 0.13, 5, 9, Math.PI), { color, at: [0, 0, 0], size: [1, 1.25, 1] });
    for (let k = 1; k < 6; k++) {
      const b = (k / 6) * Math.PI;
      block(arch, thorn, {
        color: palette.thorns[2],
        at: [Math.cos(b) * (r + 0.14), Math.sin(b) * (r + 0.14) * 1.25, 0],
        size: [0.1, 0.42, 0.1],
        turn: [0, 0, b - Math.PI / 2],
      });
    }
    g.add(arch);
  }
}

// ---------- The lighthouse ----------

const tower: Make = (g, _models, step) => {
  g.add(build(lighthouse(step)));
  if (step === 0) {
    heap(g, 3, 16, -0.2, 2.6, 1.2, 0.8);
    heap(g, 6, 8, -1.9, 1.5, 0.6, 0.6);
    // Its roof lies in the grass.
    block(g, new ConeGeometry(1.25, 1.15, 12), {
      color: palette.lighthouse.roof,
      at: [1.35, 0.75, 2.5],
      size: [1, 1, 1],
      turn: [0.35, 0, -1.9],
    });
    block(g, new BoxGeometry(1, 1, 1), {
      color: palette.lighthouse.rail,
      at: [-1.2, 0.6, 3.1],
      size: [1.7, 0.1, 0.1],
      turn: [0.2, 0.4, 0.3],
    });
  }
  if (step === 2) scaffold(g, 1.95, 8.6, 4);
};
/** Where its lamp is. */
export const LIGHT_HEIGHT = 9.75;

const MAKE: Record<LandmarkId, Make> = { lighthouse: tower, mill, oak, mine, wreck };
/** Poles around what a helper builds, as far as they do not stand there already. Its front is +z. */
const SCAFFOLDS: Record<LandmarkId, (g: Group, step: number) => void> = {
  lighthouse: (g, step) => step === 1 && scaffold(g, 1.95, 5.4, 2),
  mill: (g, step) => step === 1 && scaffold(g, 3.1, 5.6, 2),
  oak: (g) => scaffold(g, 2.7, 4.2, 2),
  mine: (g) => {
    const front = new ThreeGroup();
    front.position.z = 3.2;
    scaffold(front, 1.75, 3.5, 1);
    g.add(front);
  },
  wreck: (g) => scaffold(g, 3.5, 4.4, 2),
};
/** What a helper has at hand: a pile of planks, a trestle with a beam on it, and cut stones. */
function workYard(g: Group, x: number, z: number): void {
  const yard = new ThreeGroup();
  yard.position.set(x, 0, z);
  yard.rotation.y = 0.5;
  for (let i = 0; i < 5; i++)
    block(yard, shapes.box, {
      color: wood[i % 3]!,
      at: [(i % 2) * 0.06, 0.08 + Math.floor(i / 2) * 0.14, (i % 2) * 0.36],
      size: [1.7, 0.12, 0.32],
    });
  for (const side of [-0.55, 0.55])
    for (const lean of [-0.24, 0.24]) pole(yard, [side, 0, 1.2 + lean], [side, 0.62, 1.2], 0.06);
  pole(yard, [-0.95, 0.68, 1.2], [0.95, 0.68, 1.2], 0.1, wood[1]);
  for (const [u, y, v] of [
    [1.35, 0.17, 0.1],
    [1.4, 0.17, 0.56],
    [1.36, 0.49, 0.32],
  ] as const)
    block(yard, shapes.box, { color: stone[0], at: [u, y, v], size: [0.5, 0.32, 0.4], turn: [0, u, 0] });
  g.add(yard);
}
const YARDS: Record<LandmarkId, readonly [x: number, z: number]> = {
  lighthouse: [2.6, 1.6],
  mill: [3.6, 2],
  oak: [3.2, 1.6],
  mine: [2.8, 3.8],
  wreck: [3.6, 1.4],
};
/**
 * A landmark after some steps of its repair, and with everything around it that a helper builds with. The sails of a
 * working mill turn, so they come apart.
 */
export function landmark(models: Models, id: LandmarkId, step: number, isBuilding = false): Part[] {
  const g = new ThreeGroup();
  MAKE[id](g, models, step);
  if (isBuilding) {
    SCAFFOLDS[id](g, step);
    workYard(g, ...YARDS[id]);
  }
  if (id === 'mill' && (step === 2 || step === 3)) {
    const sails = build(millSails(models, step === 3));
    sails.position.set(...MILL_HUB);
    sails.rotation.z = 0.35;
    g.add(sails);
  }
  return bake(g);
}

/** Logs that lean against each other, held by bands of iron. */
export function pyre(g: Group, wood: readonly string[]): void {
  const rng = new Rng(31);
  for (const [n, low, high, y, top] of [
    [11, 1.12, 0.28, 1.3, 3.5],
    [7, 0.66, 0.1, 1.4, 4],
  ] as const)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TURN + rng.range(-0.08, 0.08) + n;
      pole(
        g,
        [Math.cos(a) * low, y, Math.sin(a) * low],
        [Math.cos(a + 0.25) * high, top + rng.range(-0.25, 0.2), Math.sin(a + 0.25) * high],
        rng.range(0.13, 0.18),
        rng.pick(wood),
      );
    }
  for (const [y, r] of [
    [1.95, 1.02],
    [2.75, 0.7],
  ] as const)
    block(g, new TorusGeometry(r, 0.055, 5, 16).rotateX(Math.PI / 2), {
      color: palette.blade.iron[1],
      at: [0, y, 0],
      size: [1, 1, 1],
    });
}
const TURN = Math.PI * 2;
