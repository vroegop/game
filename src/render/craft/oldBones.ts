import { Box3, Color, Group, type Mesh } from 'three';
import { BONE_IDS, type BoneId } from '../../core/data';
import { bake, type Part } from '../engine/geometry';
import { palette } from '../palette';
import { block, shapes, type Triple } from './block';
import type { Point } from './sheet';
import { between, sweep } from './sweep';

const [PALE, WORN] = palette.bones as [string, string];
const pale = new Color(PALE);
const worn = new Color(WORN);
const mixed = new Color();
const IVORY = palette.ivory;

type Width = (along: number) => number;
function bend(
  g: Group,
  path: readonly Point[],
  wide: Width,
  thick: Width = wide,
  rings = 6,
  tint?: readonly [string, string],
): Mesh {
  const [from, to] = tint ? tint.map((c) => new Color(c)) : [worn, pale];
  const mesh = sweep({
    path,
    wide,
    thick,
    across: [0, 0.1, 1],
    rings,
    sides: 6,
    color: (along) =>
      mixed.copy(from!).lerp(to!, 0.35 + 0.65 * Math.sin(Math.min(1, Math.max(0, along)) * 3.1)),
  });
  mesh.castShadow = mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}
const knob = (g: Group, at: Triple, size: Triple, color = PALE, turn: Triple = [0, 0, 0]) =>
  block(g, shapes.ball, { color, at, size, turn });
/** A long bone, thick at both ends. */
function long(g: Group, from: Point, to: Point, wide: number): void {
  const middle = [0, 1, 2].map((i) => (from[i]! + to[i]!) / 2) as unknown as Point;
  bend(g, [from, middle, to], between(wide * 1.5, wide * 0.85, wide * 0.8, wide * 0.85, wide * 1.5));
}
/** Two ribs that come down from a place on the spine and bend in again. */
function ribs(g: Group, [x, y]: readonly [number, number], out: number, down: number, back: number): void {
  for (const s of [-1, 1])
    bend(
      g,
      [
        [x, y, s * 0.08],
        [x - back * 0.3, y - down * 0.16, s * out * 0.82],
        [x - back * 0.8, y - down * 0.58, s * out],
        [x - back, y - down, s * out * 0.55],
      ],
      between(0.1, 0.1, 0.085, 0.05),
      between(0.07, 0.07, 0.06, 0.04),
    );
}
/** One bone of a spine, with a blade that points up. */
function vertebra(g: Group, x: number, y: number, size: number, blade: number, lean = 0): void {
  knob(g, [x, y, 0], [size, size * 0.95, size * 1.1]);
  bend(
    g,
    [
      [x, y + size * 0.4, 0],
      [x - blade * (0.25 + lean), y + size * 0.6 + blade, 0],
    ],
    between(size * 0.3, size * 0.22),
    between(size * 0.62, size * 0.34),
    2,
  );
}

/** High, with two domes, a hollow face, a hole where the trunk was and a thick socket for each tusk. */
function skullBone(skull: Group): void {
  knob(skull, [0.12, 0.06, 0], [0.46, 0.5, 0.42]);
  knob(skull, [0.46, -0.12, 0], [0.34, 0.46, 0.33]);
  // The hole of the trunk sits high, between the eyes.
  knob(skull, [0.66, 0.2, 0], [0.17, 0.15, 0.2], palette.socket, [0, 0, -0.5]);
  knob(skull, [0.38, 0.38, 0], [0.34, 0.34, 0.34], PALE, [0, 0, -0.6]);
  for (const s of [-1, 1]) {
    knob(skull, [0.13, 0.43, s * 0.14], [0.38, 0.46, 0.3], PALE, [s * 0.12, 0, 0.1]);
    knob(skull, [0.43, 0.08, s * 0.375], [0.19, 0.2, 0.1], palette.socket, [0, -s * 0.35, 0]);
    // Brow over the eye, and bone around it.
    bend(
      skull,
      [
        [0.16, 0.12, s * 0.42],
        [0.36, 0.32, s * 0.45],
        [0.62, 0.24, s * 0.36],
        [0.66, 0.0, s * 0.33],
      ],
      between(0.07, 0.095, 0.085, 0.06),
      undefined,
      9,
    );
    bend(
      skull,
      [
        [0.5, 0.0, s * 0.19],
        [0.64, -0.38, s * 0.24],
        [0.76, -0.78, s * 0.27],
      ],
      between(0.17, 0.19, 0.215),
    );
    bend(
      skull,
      [
        [0.3, -0.05, s * 0.4],
        [0.62, -0.3, s * 0.38],
      ],
      () => 0.07,
    );
    // The jaw.
    bend(
      skull,
      [
        [0.05, -0.3, s * 0.34],
        [0.25, -0.95, s * 0.26],
        [0.72, -1.15, s * 0.1],
      ],
      between(0.09, 0.12, 0.08),
    );
  }
}
/** They go down, out and up again. */
function tusks(g: Group): void {
  for (const s of [-1, 1])
    bend(
      g,
      [
        [0.72, -0.62, s * 0.26],
        [1.15, -1.45, s * 0.52],
        [1.95, -1.95, s * 0.86],
        [2.75, -1.55, s * 0.82],
        [3.0, -0.75, s * 0.42],
      ],
      between(0.15, 0.15, 0.13, 0.09, 0.03),
      undefined,
      16,
      IVORY,
    );
}

/** A low stone floor with a worn edge, for what stands in the village. */
export function plinth(long: number, deep: number): readonly Part[] {
  const g = new Group();
  const [n, m] = [Math.round(long / 1.1), Math.round(deep / 1.1)];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++)
      block(g, shapes.box, {
        color: palette.stone[(i * 2 + j) % 3]!,
        at: [(i - (n - 1) / 2) * (long / n), 0.08, (j - (m - 1) / 2) * (deep / m)],
        size: [long / n - 0.05, 0.2, deep / m - 0.05],
        worn: 0.05,
      });
  return bake(g);
}

/** A great tusk along a path, thick at its foot. */
export function mammothTusk(path: readonly Point[], wide: number): Group {
  const g = new Group();
  bend(g, path, between(wide * 1.1, wide, wide * 0.85, wide * 0.6, wide * 0.2), undefined, 16, IVORY);
  return g;
}

/** Where the spine runs, from the neck (0) to the hips (1). */
const spine = (k: number): [number, number] => [1.15 - k * 3.5, 3.55 - 1.5 * (k - 0.12) ** 2];
/** Every part where it belongs in the whole animal, which looks to +x. */
const PARTS: Record<BoneId, (g: Group) => void> = {
  forelegs: (g) => {
    for (const s of [-1, 1]) {
      // Shoulder blade and leg.
      bend(
        g,
        [
          [0.55, 3.4, s * 0.5],
          [0.95, 2.2, s * 0.72],
        ],
        between(0.07, 0.1),
        between(0.42, 0.18),
        4,
      );
      long(g, [0.98, 2.2, s * 0.72], [0.72, 1.2, s * 0.72], 0.16);
      long(g, [0.72, 1.16, s * 0.72], [0.82, 0.22, s * 0.72], 0.14);
      foot(g, 0.86, s * 0.72);
    }
  },
  hindlegs: (g) => {
    for (const s of [-1, 1]) {
      bend(
        g,
        [
          [-1.95, 2.95, s * 0.2],
          [-2.0, 2.45, s * 0.62],
        ],
        between(0.12, 0.14),
        between(0.42, 0.24),
        4,
      );
      long(g, [-2.0, 2.4, s * 0.62], [-1.72, 1.25, s * 0.66], 0.17);
      long(g, [-1.72, 1.2, s * 0.66], [-1.95, 0.22, s * 0.66], 0.14);
      foot(g, -1.9, s * 0.66);
    }
  },
  ribs: (g) => {
    for (let i = 0; i < 7; i++)
      ribs(g, spine(0.1 + i * 0.1), 0.86 - Math.abs(i - 2.5) * 0.06, 1.72 - i * 0.13, 0.35);
  },
  spine: (g) => {
    for (let i = 0; i <= 10; i++) {
      const [x, y] = spine(i / 10);
      vertebra(g, x, y, 0.19, i < 5 ? 0.55 - i * 0.07 : 0.2);
    }
  },
  tail: (g) =>
    [0, 1, 2, 3, 4, 5, 6].forEach((i) =>
      knob(g, [-2.5 - i * 0.12, 2.16 - i * 0.215, 0], [0.13 - i * 0.012, 0.15, 0.12 - i * 0.01]),
    ),
  neck: (g) => {
    for (const [x, y] of [
      [1.26, 3.5],
      [1.46, 3.47],
      [1.64, 3.42],
    ] as const)
      vertebra(g, x, y, 0.19, 0.26);
  },
  skull: (g) => inHead(g, skullBone),
  tusks: (g) => inHead(g, tusks),
};
function foot(g: Group, x: number, z: number): void {
  knob(g, [x, 0.14, z], [0.26, 0.15, 0.25], WORN);
  for (const dz of [-0.13, 0, 0.13]) knob(g, [x + 0.22, 0.08, z + dz], [0.1, 0.09, 0.065]);
}
function inHead(g: Group, add: (g: Group) => void): void {
  const head = new Group();
  add(head);
  head.position.set(1.7, 3.45, 0);
  head.rotation.z = -0.06;
  g.add(head);
}
/** One part of the mammoth in its place, looking to +x. */
export function mammothPart(id: BoneId): readonly Part[] {
  const g = new Group();
  PARTS[id](g);
  return bake(g);
}
export function mammoth(): readonly Part[] {
  const g = new Group();
  for (const id of BONE_IDS) PARTS[id](g);
  return bake(g);
}
/** The head alone on its jaw, for a shelf and for pictures. */
export function mammothHead(): Group {
  const g = new Group();
  skullBone(g);
  tusks(g);
  g.rotation.y = -0.7;
  return new Group().add(g);
}

/** Posts and ropes that hold the bones in the village, until there are more of them. Front is +z. */
export function boneStand(): readonly Part[] {
  const g = new Group();
  const [light, main, dark] = palette.wood;
  for (const x of [-1.35, 0.35]) {
    const [, top] = spine((1.15 - x) / 3.5);
    block(g, shapes.cylinder, { color: main, at: [x, top / 2 + 0.05, 0], size: [0.085, top - 0.25, 0.085] });
    block(g, shapes.box, { color: dark, at: [x, top - 0.2, 0], size: [0.34, 0.1, 0.44] });
    block(g, shapes.box, { color: dark, at: [x, 0.24, 0], size: [0.6, 0.12, 0.6] });
    for (const s of [-1, 1])
      block(g, shapes.cylinder, {
        color: main,
        at: [x, 0.6, s * 0.26],
        size: [0.055, 0.9, 0.055],
        turn: [-s * 0.55, 0, 0],
      });
  }
  block(g, shapes.cylinder, { color: main, at: [1.72, 1.6, 0], size: [0.085, 2.9, 0.085] });
  block(g, shapes.box, { color: dark, at: [1.72, 0.24, 0], size: [0.6, 0.12, 0.6] });
  block(g, shapes.cylinder, {
    color: light,
    at: [0.2, 1.05, 0],
    size: [0.05, 3.1, 0.05],
    turn: [0, 0, Math.PI / 2],
  });
  return bake(g);
}

// ---------- In the ground ----------

/** How each part lies when it was just found: turned, and moved so that its middle is at the origin. */
const LYING: Record<BoneId, { at: Triple; turn: Triple }> = {
  forelegs: { at: [-0.8, -1.7, 0], turn: [0.12, 0.3, 1.42] },
  hindlegs: { at: [1.9, -1.5, 0], turn: [-0.1, -0.35, -1.4] },
  ribs: { at: [0.3, -2.6, 0], turn: [0.25, 0.3, -0.12] },
  spine: { at: [0.6, -3.3, 0], turn: [0.45, 0.3, 0.12] },
  tail: { at: [2.8, -1.6, 0], turn: [0, 0.5, -0.95] },
  neck: { at: [-1.45, -3.45, 0], turn: [0.3, 0.5, 0.2] },
  skull: { at: [-2.1, -3.1, 0], turn: [0.35, -0.5, 0.55] },
  tusks: { at: [-3.5, -2.2, 0], turn: [0.12, 0.35, 0.2] },
};
/** How high the earth is under it, less what sinks in. */
const SITS = 0.1;
/** So deep it lies at first. */
export const BURIED = 0.75;
/** One part as it comes out of the ground. Tail and neck are small, so a few bones lie beside them. */
export function lyingBones(id: BoneId): readonly Part[] {
  const g = new Group();
  const part = new Group();
  PARTS[id](part);
  const { at, turn } = LYING[id];
  part.position.set(...at);
  const holder = new Group().add(part);
  holder.rotation.set(...turn);
  g.add(holder);
  if (id === 'tail' || id === 'neck') {
    holder.scale.setScalar(1.7);
    long(g, [-0.9, 0.16, 0.65], [0.5, 0.24, 0.95], 0.13);
    long(g, [0.3, 0.14, -0.9], [1.25, 0.3, -0.3], 0.12);
  }
  // In the middle of the earth, with its lowest side in it.
  const { min, max } = new Box3().setFromObject(holder, true);
  holder.position.set(-(min.x + max.x) / 2, SITS - min.y, -(min.z + max.z) / 2);
  return bake(g);
}
/** The earth over it, with a ring of stones and two flags that say: somebody has to dig here. */
export function diggings(): readonly Part[] {
  const g = new Group();
  const [light, , dark] = palette.wood;
  for (const [x, z, size, high] of [
    [0, 0, 1.55, 0.2],
    [1.05, 0.5, 0.95, 0.24],
    [-1.05, -0.35, 1.0, 0.2],
    [-0.5, 0.95, 0.7, 0.16],
  ] as const)
    block(g, shapes.ball, {
      color: palette.bareEarth,
      at: [x, -0.03, z],
      size: [size, high, size * 0.78],
      fade: 0.12,
    });
  for (let i = 0; i < 9; i++) {
    const a = i * 0.72 + 0.3;
    const r = 0.11 + ((i * 7) % 5) * 0.03;
    block(g, shapes.lump, {
      color: palette.stone[i % 3]!,
      at: [Math.sin(a) * 1.85, r * 0.4, Math.cos(a) * 1.5],
      size: [r * 1.2, r, r],
      turn: [0, i, 0],
    });
  }
  for (const [x, z, lean] of [
    [-1.75, 0.75, 0.1],
    [1.7, -0.7, -0.12],
  ] as const) {
    block(g, shapes.cylinder, { color: dark, at: [x, 0.5, z], size: [0.04, 1.1, 0.04], turn: [0, 0, lean] });
    block(g, shapes.box, {
      color: palette.curios.saddle,
      at: [x + 0.2, 0.88, z],
      size: [0.4, 0.24, 0.03],
      turn: [0, 0.2, lean - 0.08],
    });
  }
  block(g, shapes.cylinder, {
    color: light,
    at: [1.5, 0.3, 1.0],
    size: [0.035, 0.9, 0.035],
    turn: [0.3, 0, -0.5],
  });
  block(g, shapes.ball, {
    color: palette.blade.iron[0],
    at: [1.27, 0.0, 0.93],
    size: [0.13, 0.2, 0.05],
    turn: [0.3, 0, -0.5],
  });
  return bake(g);
}
