import { BufferGeometry, Color, Float32BufferAttribute, OctahedronGeometry } from 'three';
import { palette } from '../palette';

/** How the earth of one patch looks. */
export type Earth = 'dry' | 'tilled' | 'wet';
export interface Patch {
  readonly x: number;
  readonly z: number;
  readonly earth: Earth;
  /** 1 is as high as it gets. New earth comes up from the ground. */
  readonly rise: number;
}

/** From the middle of a patch to its side. */
const HALF = 1;
/** Rows of plants lie as far apart over the border of two patches as within one. */
export const ROWS = [-2 / 3, 0, 2 / 3] as const;
/** Where the surface has corners. The rows need more of them across than along. */
const ALONG = [-1, -0.8, -0.27, 0.27, 0.8, 1] as const;
const ACROSS = [-1, -0.77, -0.57, -1 / 3, -0.1, 0.1, 1 / 3, 0.57, 0.77, 1] as const;
const [RIDGE, FURROW, FLAT] = [0.26, 0.07, 0.13];
/** The foot of the earth is a little under the grass, so no gap shows. */
const FOOT = -0.04;
/** Free corners are this round, and corners that go inward are filled this much. */
const ROUND = 0.5;
const FILL = 0.17;

const { soil, bareEarth } = palette;
const worked = ([top, low]: readonly string[]) => [new Color(top), new Color(low).multiplyScalar(0.8)];
const tones = {
  dry: [new Color(soil.dry), new Color(soil.dry).multiplyScalar(0.84)],
  // Little light comes down into a furrow.
  tilled: worked(soil.tilled),
  wet: worked(soil.wet),
} satisfies Record<Earth, Color[]>;
const edge = new Color(bareEarth);

/** The same number between 0 and 1 for a place, every time. */
function chance(x: number, z: number): number {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
/** Runs from -1 to 1 without jumps. */
const waves = (x: number, z: number) =>
  Math.sin(x * 2.3 + z * 1.1) * 0.5 + Math.sin(x * 0.9 - z * 2.9 + 1.7) * 0.5;
/** How far the edge lies inside the square here. */
const inset = (x: number, z: number) => 0.1 + 0.09 * waves(x, z);

const placeOf = (x: number, z: number) => `${Math.round(x * 100)},${Math.round(z * 100)}`;
const clod = new OctahedronGeometry(1).rotateX(0.5).getAttribute('position');
const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;
/** Corners of triangles in one patch. */
const EACH = (ALONG.length - 1) * (ACROSS.length - 1) * 6;

/**
 * Worked earth. Patches side by side become one field of any shape: the ridges run on, and only the outside has an
 * edge, which slopes into the grass. They also open up to the patch `beside` them, which is not drawn.
 */
export function fieldShape(
  drawn: readonly Patch[],
  { beside = null }: { beside?: Patch | null } = {},
): BufferGeometry {
  return shapeOf(beside ? [...drawn, beside] : drawn, drawn.length);
}
/** One patch that joins the others, which are not drawn. */
export const patchBeside = (patch: Patch, others: readonly Patch[]) => shapeOf([patch, ...others], 1);

/** Only the first `shown` patches are drawn. The others count for where edges are, and for the light on a seam. */
function shapeOf(patches: readonly Patch[], shown: number): BufferGeometry {
  const all = new Map(patches.map((p) => [placeOf(p.x, p.z), p]));
  const near = (p: Patch, dx: number, dz: number) => all.get(placeOf(p.x + dx * 2, p.z + dz * 2));
  const points: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const shared = new Map<string, number>();
  const color = new Color();
  const tone = new Color();

  const corner = (p: Patch, along: number, across: number): number => {
    const [u, v] = [ALONG[along]!, ACROSS[across]!];
    const [sx, sz] = [Math.sign(u), Math.sign(v)];
    const isSide = Math.abs(u) === HALF;
    const isEnd = Math.abs(v) === HALF;
    const [beside, behind] = [near(p, sx, 0), near(p, 0, sz)];
    const isOuter = !beside && !behind;
    const [wx, wz] = [p.x + u, p.z + v];
    const key = `${placeOf(wx, wz)}${isOuter ? placeOf(p.x, p.z) : ''}`;
    const known = shared.get(key);
    if (known !== undefined) return known;

    // Every patch that has a part in this point.
    const diagonal = isOuter ? undefined : near(p, sx, sz);
    const around = [p, isSide && beside, isEnd && behind, isSide && isEnd && diagonal].filter((q) => !!q);
    const isEdge = around.length < (isSide ? 2 : 1) * (isEnd ? 2 : 1);

    // Away from the square, where it has no neighbour.
    let [x, z] = [u, v];
    const isFilled = isSide && isEnd && around.length === 3;
    if (isFilled) {
      const [mx, mz] = !beside ? [sx, -sz] : !behind ? [-sx, sz] : [sx, sz];
      x += mx * FILL;
      z += mz * FILL;
    } else if (!(isSide && isEnd) || isEdge) {
      const share = (d: number) => (d === HALF ? 1 : Math.abs(d) > 0.7 ? 0.5 : 0);
      const by = inset(wx, wz);
      if (!beside && !(isEnd && diagonal)) x -= sx * by * share(Math.abs(u));
      if (!behind && !(isSide && diagonal)) z -= sz * by * share(Math.abs(v));
    }
    if (isOuter) {
      const [qx, qz] = [(Math.abs(x) - 1 + ROUND) / ROUND, (Math.abs(z) - 1 + ROUND) / ROUND];
      if (qx > 0 && qz > 0) {
        const k = Math.max(qx, qz) / Math.hypot(qx, qz);
        x = sx * (1 - ROUND + qx * k * ROUND);
        z = sz * (1 - ROUND + qz * k * ROUND);
      }
    }

    // 1 on top of a ridge, 0 in a furrow.
    const ridge = 0.5 + 0.5 * Math.cos(v * Math.PI * 3);
    let y = 0;
    color.setRGB(0, 0, 0);
    for (const { earth, rise } of around) {
      const isFlat = earth === 'dry';
      const height = isFlat ? FLAT + 0.035 * waves(wx * 2.1, wz * 2.1) : FURROW + (RIDGE - FURROW) * ridge;
      y += ((height + 0.02 * waves(wx * 1.7, wz * 3)) * rise) / around.length;
      const [top, low] = tones[earth];
      const light = isFlat ? chance(wx, wz) : ridge;
      color.add(
        tone
          .copy(low!)
          .lerp(top!, light)
          .multiplyScalar(1 / around.length),
      );
    }
    if (isEdge) {
      y = FOOT;
      color.lerp(edge, 0.45);
    }
    color.multiplyScalar(0.94 + 0.12 * chance(wz, wx));
    points.push(p.x + x, y, p.z + z);
    colors.push(...color.toArray());
    const at = points.length / 3 - 1;
    shared.set(key, at);
    return at;
  };

  /** Clods that rolled into the grass, on some of the sides without a neighbour. */
  const crumble = (p: Patch) => {
    if (p.earth === 'dry') return;
    for (const [dx, dz] of SIDES) {
      if (near(p, dx, dz)) continue;
      const by = chance(p.x + dx * 3, p.z + dz * 3);
      if (by < 0.4) continue;
      const [along, size] = [(chance(dz + p.x, dx + p.z) - 0.5) * 1.4, by * 0.085 * p.rise];
      const [x, z] = [p.x + dx * 0.99 + dz * along, p.z + dz * 0.99 + dx * along];
      const first = points.length / 3;
      for (let i = 0; i < clod.count; i++) {
        points.push(x + clod.getX(i) * size, 0.01 + clod.getY(i) * size * 0.7, z + clod.getZ(i) * size);
        colors.push(...tone.copy(tones[p.earth][0]!).toArray());
        index.push(first + i);
      }
    }
  };

  for (const p of patches) {
    for (let i = 1; i < ALONG.length; i++)
      for (let j = 1; j < ACROSS.length; j++) {
        const [a, b, c, d] = [
          corner(p, i - 1, j - 1),
          corner(p, i, j - 1),
          corner(p, i, j),
          corner(p, i - 1, j),
        ];
        index.push(a, d, c, a, c, b);
      }
  }
  for (const p of patches.slice(0, shown)) crumble(p);

  const shape = new BufferGeometry();
  shape.setAttribute('position', new Float32BufferAttribute(points, 3));
  shape.setAttribute('color', new Float32BufferAttribute(colors, 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  // The others only count for the light on the seam.
  index.splice(shown * EACH, (patches.length - shown) * EACH);
  shape.setIndex(index);
  return shape;
}
