import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from 'three';
import type { WoodId } from '../../core/data';
import { bake, type Part } from '../engine/geometry';
import type { Models } from '../engine/models';
import { palette } from '../palette';
import { block, shapes, smooth } from './block';
import { paint } from '../engine/paint';
import { sheet, type Point } from './sheet';
import { between, sweep } from './sweep';

const { elders } = palette;
/** What shines in the cut, also at night. */
export const glowing = new MeshBasicMaterial({ name: 'heartwood', vertexColors: true });

const PINES: readonly WoodId[] = ['frostpine', 'starwood'];
/** The open heart of a tree, for so much of its heartwood that was cut (0 to 1). */
export function elderHeart(id: WoodId, cut: number): readonly Part[] {
  const g = new Group();
  heart(g, elders[id].bark, cut, PINES.includes(id));
  return bake(g);
}
/** The front of an elder tree is +z, where the cut is. Nothing of the crown hangs low there, so the trunk shows. */
export function elderTree(models: Models, id: WoodId): readonly Part[] {
  const g = new Group();
  const look = elders[id];
  const isPine = PINES.includes(id);
  trunk(g, look.bark, isPine);
  roots(g, look.bark);
  if (isPine) tiers(g, look.leaves, id === 'starwood');
  else if (id === 'willow') curtains(g, look.bark, look.leaves);
  else clouds(g, look.bark, look.leaves, id === 'oak' ? OAK : ROUND);
  // Shelves of fungus and mushrooms between the roots: it has stood here for a long time.
  for (const [a, y, size] of [
    [1.15, 1.5, 0.34],
    [1.3, 1.95, 0.27],
    [1.0, 2.25, 0.2],
  ] as const) {
    const r = girth(y, isPine) * 0.97;
    block(g, shapes.cylinder, {
      color: elders.shelf[0],
      ends: elders.shelf[1],
      at: [Math.sin(a) * r, y, Math.cos(a) * r],
      size: [size, size * 0.34, size],
    });
  }
  for (const [x, z, size, turn] of [
    [1.3, 1.75, 2.3, 0.4],
    [1.85, 1.6, 1.5, 2],
    [-1.35, 1.75, 1.9, 1.2],
  ] as const) {
    const mushroom = models.make('mushroom', size);
    mushroom.position.set(x, 0, z);
    mushroom.rotation.y = turn;
    g.add(mushroom);
  }
  return bake(g);
}

const TALL = 5.4;
/** Half the width of the trunk at a height. */
const girth = (y: number, isPine = false) =>
  between(1.5, 1.14, 1.0, 0.95, 0.9, isPine ? 0.7 : 0.98)(y / TALL) * (isPine ? 0.88 : 1);

/** Thick folds that turn around it on their way up, lighter on the outside. */
function trunk(g: Group, bark: readonly string[], isPine: boolean): void {
  const [sides, rows] = [28, 10];
  const [deep, mid, high] = bark.map((c) => new Color(c)) as [Color, Color, Color];
  const shape = new BufferGeometry();
  const [p, c, index]: number[][] = [[], [], []];
  const color = new Color();
  for (let j = 0; j <= rows; j++) {
    const k = j / rows;
    const y = k * (isPine ? TALL + 3 : TALL);
    const r = y > TALL ? 0.6 - (y - TALL) * 0.14 : girth(y, isPine);
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const fold = Math.cos(a * 7 + k * 2.4 + Math.sin(a * 2) * 0.8);
      const out = r * (1 + fold * (0.1 - k * 0.045));
      p!.push(Math.sin(a) * out + Math.sin(k * 2.6) * 0.12, y, Math.cos(a) * out);
      const t = (fold + 1) / 2;
      color.copy(deep).lerp(t > 0.55 ? high : mid, t > 0.55 ? 0.35 + t * 0.5 : t * 1.5);
      color.multiplyScalar(1 - k * 0.1);
      c!.push(color.r, color.g, color.b);
      if (!j) continue;
      const n = (i + 1) % sides;
      const [q, s] = [(j - 1) * sides + i, (j - 1) * sides + n];
      index!.push(q, s, q + sides, s, s + sides, q + sides);
    }
  }
  shape.setAttribute('position', new BufferAttribute(new Float32Array(p!), 3));
  shape.setAttribute('color', new BufferAttribute(new Float32Array(c!), 3));
  shape.setIndex(index!);
  shape.computeVertexNormals();
  add(g, new Mesh(shape, paint));
}
const add = (g: Group, mesh: Mesh) => {
  mesh.castShadow = mesh.receiveShadow = true;
  g.add(mesh);
};

const ROOTS = [
  [0.62, 3.0, 0.2],
  [1.55, 2.7, -0.25],
  [2.5, 2.5, 0.2],
  [3.5, 2.6, -0.2],
  [4.5, 2.7, 0.25],
  [5.45, 3.15, -0.3],
] as const;
/** Roots that come out of the trunk as high as a knee, bend down and go into the ground. Moss grows on top of them. */
function roots(g: Group, bark: readonly string[]): void {
  const [deep, , high] = bark.map((c) => new Color(c)) as [Color, Color, Color];
  const moss = elders.moss.map((c) => new Color(c));
  const color = new Color();
  ROOTS.forEach(([a, long, bend], n) => {
    const at = (r: number, y: number, more = 0): Point => [
      Math.sin(a + bend * more) * r,
      y,
      Math.cos(a + bend * more) * r,
    ];
    add(
      g,
      sweep({
        path: [at(0.45, 1.75), at(1.05, 0.95), at(1.65, 0.34, 0.3), at(2.3, 0.1, 0.8), at(long, -0.2, 1.3)],
        wide: between(0.5, 0.46, 0.38, 0.28, 0.12),
        thick: between(0.34, 0.5, 0.36, 0.24, 0.12),
        across: [Math.cos(a), 0, -Math.sin(a)],
        rings: 9,
        sides: 8,
        round: false,
        color: (along, around) => {
          // A quarter around it is its top.
          const up = Math.sin(around * Math.PI * 2);
          const mossy = n % 2 === 0 && Math.abs(up) > 0.9 && along > 0.25 && along < 0.75;
          if (mossy) return color.copy(moss[up > 0 ? 1 : 0]!);
          return color.copy(deep).lerp(high, 0.35 + Math.abs(up) * 0.4);
        },
      }),
    );
  });
}

/** The cut that gets wider with every visit, with warm light from the heart of the tree. */
function heart(g: Group, bark: readonly string[], cut: number, isPine: boolean): void {
  const [dark, warm, light, white] = elders.heart.map((c) => new Color(c)) as [Color, Color, Color, Color];
  const middle = 1.75;
  const half = { x: 0.16 + cut * 0.36, y: 0.62 + cut * 0.42 };
  const around = 14;
  const edge = (k: number, grow: number, out: number): Point => {
    const t = (k / around) * Math.PI * 2;
    // Pointed above and below, as where an axe went in.
    const s = Math.sin(t);
    const x = Math.sign(s) * Math.pow(Math.abs(s), 1.5) * half.x * grow * (1 + 0.22 * Math.sin(k * 2.7 + 1));
    const y = Math.cos(t) * half.y * grow + middle;
    return [x + 0.08, y, Math.sqrt(Math.max(0, (girth(y, isPine) * 1.07) ** 2 - x * x)) + out];
  };
  add(
    g,
    sweep({
      path: Array.from({ length: around + 1 }, (_, k) => edge(k, 1.12, -0.03)),
      wide: () => 0.13,
      across: [0, 0, 1],
      rings: 26,
      sides: 6,
      round: false,
      color: () => new Color(bark[2]),
    }),
  );
  // Rings of the wood, brighter towards the heart.
  const shape = new BufferGeometry();
  const [p, c]: number[][] = [[], []];
  const layers = [
    [1.1, 0.0, dark],
    [0.84, -0.0, warm],
    [0.56, 0.0, light],
    [0.26, 0.01, white],
    [0, 0.01, white],
  ] as const;
  for (let l = 1; l < layers.length; l++) {
    const [[wide, a], [thin, b, color]] = [layers[l - 1]!, layers[l]!];
    const from = layers[l - 1]![2];
    for (let k = 0; k < around; k++) {
      const [q, r, s, t] = [edge(k, wide, a), edge(k + 1, wide, a), edge(k, thin, b), edge(k + 1, thin, b)];
      for (const [point, tint] of [
        [q, from],
        [s, color],
        [r, from],
        [r, from],
        [s, color],
        [t, color],
      ] as const) {
        p!.push(...point);
        c!.push(tint.r, tint.g, tint.b);
      }
    }
  }
  shape.setAttribute('position', new BufferAttribute(new Float32Array(p!), 3));
  shape.setAttribute('color', new BufferAttribute(new Float32Array(c!), 3));
  shape.computeVertexNormals();
  const mesh = new Mesh(shape, glowing);
  g.add(mesh);
}

const SUN = new Vector3(-0.25, 0.95, 0.2).normalize();
/** A cloud of leaves with soft bumps, flat below, and with lighter facets on top where the sun is, as KayKit's trees have. */
export function cloud(seed: number, leaves: readonly string[], detail = 3): BufferGeometry {
  const ball = new IcosahedronGeometry(1, detail);
  const at = ball.getAttribute('position');
  const v = new Vector3();
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i);
    const bump =
      Math.sin(v.x * 3.4 + seed) * Math.sin(v.y * 3.1 + seed * 2) * Math.sin(v.z * 3.7 + seed * 3) * 0.16 +
      Math.sin(v.x * 7 + seed * 5 + v.z * 6) * 0.025;
    v.multiplyScalar(1 + bump);
    if (v.y < -0.35) v.y = -0.35 + (v.y + 0.35) * 0.45;
    at.setXYZ(i, v.x, v.y, v.z);
  }
  const shape = smooth(ball).toNonIndexed();
  const spots = shape.getAttribute('position');
  const colors = new Float32Array(spots.count * 3);
  const [shade, base, light, sun] = leaves.map((c) => new Color(c)) as [Color, Color, Color, Color];
  const color = new Color();
  for (let i = 0; i < spots.count; i += 3) {
    v.set(0, 0, 0);
    for (let k = 0; k < 3; k++) v.add(new Vector3().fromBufferAttribute(spots, i + k));
    const lit = v.normalize().dot(SUN);
    for (let k = 0; k < 3; k++) {
      const y = spots.getY(i + k);
      if (lit > 0.8) color.copy(sun);
      else if (lit > 0.5) color.copy(light);
      else color.copy(shade).lerp(base, Math.min(1, Math.max(0, (y + 0.5) * 1.3)));
      color.toArray(colors, (i + k) * 3);
    }
  }
  shape.setAttribute('color', new BufferAttribute(colors, 3));
  return shape;
}

const limb = (g: Group, bark: readonly string[], path: Point[], wide: number) => {
  const [deep, , high] = bark.map((c) => new Color(c)) as [Color, Color, Color];
  const color = new Color();
  add(
    g,
    sweep({
      path,
      wide: between(wide, wide * 0.72, wide * 0.45),
      across: [0.3, 0.2, 1],
      rings: 6,
      sides: 8,
      round: false,
      color: (_, around) => color.copy(deep).lerp(high, 0.45 + 0.35 * Math.sin(around * Math.PI * 2)),
    }),
  );
};

type Clouds = readonly (readonly [x: number, y: number, z: number, size: number, seed: number])[];
const ROUND: Clouds = [
  [-2.5, 6.0, -0.5, 1.75, 1],
  [2.55, 6.3, -0.7, 1.7, 2.3],
  [-0.9, 6.5, -2.4, 1.9, 3.1],
  [1.6, 6.9, -2.3, 1.7, 4.4],
  [-1.5, 7.5, 0.1, 1.75, 5.2],
  [1.35, 7.7, 0.0, 1.8, 0.4],
  [0.1, 8.5, -1.1, 2.1, 6.6],
];
/** An oak is broad and flat, with many small clouds. */
const OAK: Clouds = [
  [-3.35, 5.6, -0.5, 1.35, 1],
  [3.4, 5.9, -0.7, 1.3, 2.3],
  [-2.3, 6.3, -1.9, 1.5, 3.1],
  [2.3, 6.5, -2.1, 1.5, 4.4],
  [0, 6.7, -2.9, 1.6, 0.9],
  [-1.95, 6.75, 0.2, 1.5, 5.2],
  [2.05, 6.95, 0.1, 1.45, 0.4],
  [0.05, 7.15, 0.35, 1.45, 2.9],
  [-0.9, 7.7, -1.2, 1.7, 6.6],
  [1.1, 7.75, -1.1, 1.6, 1.7],
];
function clouds(g: Group, bark: readonly string[], leaves: readonly string[], list: Clouds): void {
  for (const [x, y, z, r, seed] of list) {
    block(g, cloud(seed, leaves), {
      color: leaves[1]!,
      at: [x, y, z],
      size: [r, r * 0.8, r],
      turn: [0, seed, 0],
      fade: 0.1,
    });
  }
  limb(
    g,
    bark,
    [
      [0, 4.4, 0],
      [-1.3, 5.1, -0.1],
      [-2.5, 5.9, -0.5],
    ],
    0.5,
  );
  limb(
    g,
    bark,
    [
      [0.1, 4.6, 0],
      [1.4, 5.3, -0.2],
      [2.5, 6.1, -0.7],
    ],
    0.48,
  );
  limb(
    g,
    bark,
    [
      [0, 4.5, -0.1],
      [-0.3, 5.4, -1.2],
      [-0.8, 6.4, -2.2],
    ],
    0.5,
  );
  limb(
    g,
    bark,
    [
      [0, 4.8, 0],
      [0.2, 6, -0.3],
      [0.2, 7.2, -0.6],
    ],
    0.75,
  );
  // A low branch that broke long ago and grew leaves again.
  limb(
    g,
    bark,
    [
      [-0.5, 3.1, 0.3],
      [-1.5, 3.5, 0.7],
      [-2.05, 4.15, 0.8],
    ],
    0.26,
  );
  block(g, cloud(7.7, leaves, 2), { color: leaves[1]!, at: [-2.15, 4.35, 0.8], size: [0.72, 0.58, 0.72] });
}

/** Long folds all around it, with only a fringe at the front. */
function curtains(g: Group, bark: readonly string[], leaves: readonly string[]): void {
  limb(
    g,
    bark,
    [
      [0, 4.4, 0],
      [-1.3, 5.3, -0.1],
      [-2.2, 6.3, -0.4],
    ],
    0.5,
  );
  limb(
    g,
    bark,
    [
      [0, 4.4, 0],
      [1.3, 5.4, -0.1],
      [2.1, 6.4, -0.5],
    ],
    0.5,
  );
  limb(
    g,
    bark,
    [
      [0, 4.5, 0],
      [0.1, 5.8, -0.4],
      [0, 7, -0.6],
    ],
    0.75,
  );
  block(g, cloud(2.2, leaves), { color: leaves[1]!, at: [0, 7.1, -0.5], size: [2.35, 1.2, 2.05] });
  block(g, cloud(5.2, leaves), { color: leaves[1]!, at: [0.15, 7.9, -0.6], size: [1.45, 0.9, 1.4] });
  for (const [out, top, long, folds, shades, shift] of [
    [1, 7.5, 6.6, 17, [3, 2, 2, 1, 1], 0],
    [0.8, 7.0, 5.9, 13, [1, 1, 0, 0, 0], 0.1],
  ] as const) {
    const rows = [0, 0.1, 0.3, 0.55, 0.8, 1].map((down) =>
      Array.from({ length: folds * 2 + 1 }, (_, i): Point => {
        const k = i / (folds * 2);
        const a = shift + k * Math.PI * 2;
        const isFold = i % 2 === 1;
        // Only a fringe at the front, and every strand as long as it grew.
        const beside = Math.min(1, 0.27 + 2.6 * Math.max(0, Math.min(k, 1 - k) - 0.1));
        const length = long * beside * (0.86 + 0.14 * Math.sin(i * 2.3)) * (isFold ? 1 : 0.8);
        const swell = Math.sin(Math.min(1, 0.2 + down * 2.4) * 1.57);
        const r = out * swell * (isFold ? 3.5 : 3.05) * (1 - down * 0.06);
        return [Math.sin(a) * r, top - down * length, Math.cos(a) * r * 0.9 - 0.45];
      }),
    );
    block(g, sheet(rows, { twoSided: true, colors: shades.map((s) => leaves[s]!) }), {
      color: leaves[1]!,
      at: [0, 0, 0],
      size: [1, 1, 1],
      fade: 0.08,
    });
  }
}

/** Skirts of needles with a deep hem, each smaller than the one below, and the top leans a little. */
function tiers(g: Group, leaves: readonly string[], hasStars: boolean): void {
  const points = 9;
  const list = [
    [5.0, 3.1, 2.3],
    [6.5, 2.65, 2.1],
    [7.9, 2.15, 1.95],
    [9.2, 1.6, 1.75],
    [10.35, 1.0, 1.6],
  ] as const;
  list.forEach(([y, wide, tall], n) => {
    const lean = n * n * 0.02;
    const row = (k: number) =>
      Array.from({ length: points * 2 + 1 }, (_, i): Point => {
        const a = (-i / (points * 2)) * Math.PI * 2 + n * 0.5;
        const isTip = i % 2 === 0;
        const r = wide * [0.06, 0.42, 0.74, 1][k]! * (k === 3 ? (isTip ? 1.04 : 0.84) : isTip ? 1.02 : 0.95);
        const h = y + tall * [1, 0.5, 0.2, -0.06][k]! - (k === 3 && isTip ? 0.34 : 0);
        return [Math.sin(a) * r + lean, h, Math.cos(a) * r * 0.95 - 0.1];
      });
    const rows = [0, 1, 2, 3].map(row);
    // Dark below, so each one throws its shade on the next.
    const under = [rows[3]!, rows[3]!.map(([x, h, z]): Point => [x * 0.3, h + 0.5, z * 0.3])];
    const plain = { color: leaves[1]!, at: [0, 0, 0], size: [1, 1, 1], fade: 0.05 } as const;
    block(g, sheet(rows, { colors: [leaves[3]!, leaves[2]!, leaves[1]!] }), plain);
    block(g, sheet(under, { colors: [leaves[0]!] }), plain);
    if (hasStars)
      for (let i = 0; i < 4 - (n >> 1); i++) {
        const a = i * 1.5 - 1.4 + n * 0.7;
        const r = wide * 0.93;
        const star = block(g, shapes.lump, {
          color: elders.heart[2],
          at: [Math.sin(a) * r + lean, y + 0.1, Math.cos(a) * r],
          size: [0.11, 0.15, 0.11],
        });
        star.material = glowing;
      }
  });
}
