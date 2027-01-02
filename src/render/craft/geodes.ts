import {
  BufferAttribute,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  DodecahedronGeometry,
  Group,
  IcosahedronGeometry,
  SphereGeometry,
  Vector3,
} from 'three';
import { GEODE_IDS, MINERALS, type GeodeId, type MineralId } from '../../core/data';
import { bake, type Part } from '../engine/geometry';
import { palette } from '../palette';
import { block, faceted, shapes } from './block';

const { geodes, minerals } = palette;
type Form = 'points' | 'fat' | 'needles' | 'grains' | 'rings' | 'rose';
/** What grows in each, so that color is not all that tells them apart. */
const FORMS: Record<MineralId, Form> = {
  rosequartz: 'points',
  citrine: 'needles',
  malachite: 'rings',
  bluelace: 'rings',
  smokequartz: 'fat',
  garnet: 'grains',
  tidecrystal: 'needles',
  suncrystal: 'fat',
  icerose: 'rose',
  petalstone: 'rose',
  nightbloom: 'rose',
  stardust: 'grains',
};

/** A plain round stone with knobs. Half of one is cut off flat at the top. */
function crust(from: GeodeId, isHalf: boolean, detail = 2): BufferGeometry {
  const ball = new IcosahedronGeometry(1, detail);
  const at = ball.getAttribute('position');
  const v = new Vector3();
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i);
    const k = 1 + Math.sin(v.x * 5 + 1) * Math.sin(v.y * 4.4) * Math.sin(v.z * 5.3 + 2) * 0.13;
    v.multiplyScalar(k);
    at.setXYZ(i, v.x, isHalf ? Math.min(0, v.y) : v.y, v.z);
  }
  const shape = faceted(ball);
  const colors = new Float32Array(shape.getAttribute('position').count * 3);
  const tints = geodes[from].crust.map((c) => new Color(c));
  for (let i = 0; i < colors.length / 3; i++) tints[(Math.floor(i / 3) * 7) % 3]!.toArray(colors, i * 3);
  shape.setAttribute('color', new BufferAttribute(colors, 3));
  return shape;
}
const halves = new Map(GEODE_IDS.map((id) => [id, crust(id, true)] as const));
/** A crystal with six sides and a point, one pace long. */
const crystal = (() => {
  const shape = new CylinderGeometry(0.62, 1, 1, 6, 2);
  const at = shape.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const y = at.getY(i);
    if (y > 0.4) at.setXYZ(i, 0.1, 0.5, 0);
    else if (Math.abs(y) < 0.1) at.setXYZ(i, at.getX(i) * 1.15, 0.2, at.getZ(i) * 1.15);
  }
  return faceted(shape.translate(0, 0.5, 0));
})();

/** One grain of garnet, or of a star. */
const grain = faceted(new DodecahedronGeometry(1));
/** A thin petal of stone that stands on its foot, one pace long and wide to each side. */
const petal = (() => {
  const shape = new SphereGeometry(1, 8, 5).toNonIndexed();
  const at = shape.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), (at.getY(i) + 1) / 2, at.getZ(i)];
    at.setXYZ(i, x * (0.45 + y * 0.55), y, z * 0.16 + y * y * 0.35);
  }
  return faceted(shape);
})();

/** It gives itself away by a seam that glitters. */
export function geode(id: GeodeId = 'geode'): readonly Part[] {
  const g = new Group();
  const { crust: shell, seam } = geodes[id];
  for (let i = 0; i < 9; i++) {
    const a = -0.55 + i * 0.3;
    block(g, shapes.lump, {
      color: seam[i % 3]!,
      at: [Math.sin(a) * 0.415, 0.47 + Math.sin(i * 1.3) * 0.05, Math.cos(a) * 0.395],
      size: [0.085, 0.07 + (i % 2) * 0.025, 0.085],
      turn: [i, i, 0],
      fade: 0.2,
    });
  }
  block(g, crust(id, false, 1), {
    color: shell[0],
    at: [0, 0.4, 0],
    size: [0.5, 0.42, 0.47],
    turn: [0, 0.4, 0.1],
  });
  return bake(g);
}

const SIZE = [0.56, 0.5, 0.52] as const;
const disc = new CylinderGeometry(1, 1, 1, 18);
/** Flat rings from the crust to the middle, each a little higher. */
function bands(g: Group, list: readonly (readonly [wide: number, color: string])[], rise = 0.006): void {
  list.forEach(([r, color], i) =>
    block(g, disc, {
      color,
      at: [Math.sin(i * 1.7) * 0.02, 0.006 + i * rise, Math.cos(i * 1.7) * 0.02],
      size: [SIZE[0] * r, 0.012, SIZE[2] * r],
      turn: [0, 0.3, 0],
      fade: 0,
    }),
  );
}
/** What grows on the flat side of a half, which looks up. */
function inside(g: Group, id: MineralId): void {
  const [deep, main, light] = minerals[id];
  const tints = [deep, main, light] as const;
  const form = FORMS[id];
  const { band } = geodes[MINERALS[id].in];
  const edge = [
    [0.96, band[0]],
    [0.86, band[1]],
    [0.79, band[0]],
  ] as const;
  if (form === 'rings') {
    const rings = [main, light, deep, main, light, main, deep, light, main];
    bands(g, [...edge.slice(0, 2), ...rings.map((c, i) => [0.78 - i * 0.082, c] as const)], 0.011);
    // Smaller eyes beside the large one.
    for (const [x, z, r] of [
      [0.24, 0.17, 0.12],
      [-0.27, -0.12, 0.1],
    ] as const)
      [light, deep, main].forEach((color, i) =>
        block(g, shapes.ball, {
          color,
          at: [x, 0.05 + i * 0.022, z],
          size: [r * (1 - i * 0.3), 0.05, r * (1 - i * 0.3)],
          fade: 0,
        }),
      );
    return;
  }
  bands(g, [...edge, [0.72, deep]]);
  if (form === 'rose') {
    const rows: readonly (readonly [number, number, number, number, string])[] = [
      [9, 0.24, 0.32, 1.0, deep],
      [7, 0.2, 0.36, 0.78, main],
      [5, 0.1, 0.34, 0.42, main],
      [3, 0.03, 0.27, 0.18, light],
    ];
    rows.forEach(([n, r, long, lean, color], row) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + row * 0.5;
        const holder = new Group();
        block(holder, petal, {
          color: color,
          at: [0, 0, r],
          size: [0.13 - row * 0.012, long, 0.16],
          turn: [lean, 0, 0],
          fade: 0.34,
        });
        holder.rotation.y = a;
        g.add(holder);
      }
    });
    if (id === 'nightbloom')
      block(g, shapes.ball, { color: palette.gold, at: [0, 0.2, 0], size: [0.06, 0.07, 0.06], fade: 0 });
    return;
  }
  if (form === 'grains') {
    const isStar = id === 'stardust';
    for (let i = 0; i < 26; i++) {
      const k = Math.sqrt((i + 0.3) / 26);
      const a = i * 2.4;
      const r = (isStar && i % 4 ? 0.05 : 0.088) + (i % 3) * 0.016;
      block(g, grain, {
        color: tints[isStar ? (i % 4 ? 2 : 1) : i % 4 === 0 ? 2 : i % 2]!,
        at: [Math.sin(a) * k * 0.34, 0.05 + (1 - k) * 0.07, Math.cos(a) * k * 0.32],
        size: [r, r, r],
        turn: [i, i * 2, i * 3],
        fade: isStar ? 0.05 : 0.3,
      });
    }
    return;
  }
  const [n, wide, tall] = { points: [20, 1, 1], fat: [9, 1.75, 1.35], needles: [34, 0.56, 1.3] }[form] as [
    number,
    number,
    number,
  ];
  for (let i = 0; i < n; i++) {
    const k = Math.sqrt((i + 0.4) / n);
    const a = i * 2.4;
    const r = k * 0.33;
    // Long ones at the edge lean in, and short ones fill the middle. Needles stand out from the middle instead.
    const isNeedle = form === 'needles';
    const long = (isNeedle ? 0.3 - k * 0.12 : 0.13 + k * 0.13) + (i % 3) * 0.035;
    const lean = k * (isNeedle ? -0.75 : 0.62);
    block(g, crystal, {
      color: tints[i % 5 === 0 ? 2 : i % 2 ? 1 : 0]!,
      at: [Math.sin(a) * r * 1.04, 0, Math.cos(a) * r * 0.97],
      size: [(0.062 + k * 0.014) * wide, long * tall, (0.062 + k * 0.014) * wide],
      turn: [-Math.cos(a) * lean, i, Math.sin(a) * lean],
      fade: 0.28,
    });
  }
}

/** One half with its flat side up, and the middle of that side at the origin. */
export function halfGeode(id: MineralId): Group {
  const g = new Group();
  const from = MINERALS[id].in;
  block(g, halves.get(from)!, { color: geodes[from].crust[0], at: [0, 0, 0], size: SIZE });
  inside(g, id);
  return g;
}

/** Two halves that fell apart. One lies back and shows what is in it, the other leans on it. */
export function openGeode(id: MineralId): readonly Part[] {
  const g = new Group();
  const [front, back] = [halfGeode(id), halfGeode(id)];
  front.position.set(0.34, 0.42, 0.28);
  front.rotation.set(0.62, 0, -0.12);
  back.position.set(-0.52, 0.52, -0.26);
  back.rotation.set(1.05, 0.3, 0.1);
  back.scale.setScalar(0.96);
  g.add(back, front);
  const { crust: shell } = geodes[MINERALS[id].in];
  block(g, shapes.lump, { color: shell[1], at: [0.95, 0.06, 0.5], size: [0.12, 0.09, 0.1] });
  block(g, shapes.lump, { color: minerals[id][1], at: [-0.25, 0.05, 0.72], size: [0.08, 0.08, 0.07] });
  return bake(g);
}
