import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Vector3,
} from 'three';
import { Rng } from '../../core/rng';
import { palette } from '../palette';

/** Half of how wide the gap is at its widest, and how wide the bright lip beside it is. */
const GAP = 0.085;
const LIP = 0.045;
/** Paces between two places along it, and between two corners. */
const STEP = 0.055;
const CORNER = 0.26;
/** How far it lies above the stone, towards who looks at it. */
const LIFT = 0.018;

const hits = new MeshBasicMaterial({ side: DoubleSide });
const ray = new Raycaster();

/** A line with corners. It is widest at `open` (0 to 1), and ends in a point where that is not an end. */
interface Line {
  readonly corners: readonly Vector3[];
  readonly wide: number;
  readonly open: number;
  /** When it begins and ends while the crack grows, from 0 to 1. */
  readonly from: number;
  readonly to: number;
}

export interface Crack {
  readonly shape: BufferGeometry;
  /** How many corners of triangles there are when so much of it has grown. */
  readonly grown: (part: number) => number;
}

/**
 * A crack over the side of a piece of rock that somebody at `eye` sees: dark, with a thin, bright lip where the stone broke. It goes
 * through the middle of the piece along `way`, from one edge to the other, with smaller ones beside it. It lies on the stone
 * itself, so it bends over every edge.
 */
export function crackOver(
  stone: BufferGeometry,
  { middle, eye, way, lip, seed }: { middle: Vector3; eye: Vector3; way: Vector3; lip: Color; seed: number },
): Crack {
  const rng = new Rng(seed);
  const mesh = new Mesh(stone, hits);
  // Everything is laid out on a flat page that faces the eye, and then pressed onto the stone.
  const look = middle.clone().sub(eye).normalize();
  const along = way.clone().addScaledVector(look, -way.dot(look)).normalize();
  const beside = new Vector3().crossVectors(look, along).normalize();
  const press = (at: Vector3): Vector3 | null => {
    ray.set(at.clone().addScaledVector(look, -6), look);
    const [first] = ray.intersectObject(mesh, false);
    return first ? first.point.addScaledVector(look, -LIFT) : null;
  };
  const on = (a: number, b: number) => middle.clone().addScaledVector(along, a).addScaledVector(beside, b);
  /** How far the stone goes from the middle. */
  const edge = (side: 1 | -1): number => {
    let far = 0;
    while (far < 1.6 && press(on(side * (far + STEP), 0))) far += STEP;
    return far;
  };
  const [back, front] = [edge(-1), edge(1)];

  const line = (from: Vector3, towards: Vector3, long: number): Vector3[] => {
    const side = new Vector3().crossVectors(look, towards).normalize();
    const count = Math.max(2, Math.round(long / CORNER));
    return Array.from({ length: count + 1 }, (_, i) =>
      from
        .clone()
        .addScaledVector(towards, (i / count) * long)
        .addScaledVector(side, i && i < count ? (i % 2 ? 1 : -1) * rng.range(0.05, 0.11) : 0),
    );
  };
  const main = line(on(-back, 0), along, back + front);
  const lines: Line[] = [{ corners: main, wide: GAP, open: 0.5, from: 0, to: 0.75 }];
  for (let i = 1; i < main.length - 1; i += 2) {
    const k = i / (main.length - 1);
    // They leave it where it has a corner, to one side and then to the other.
    const turn = (i % 4 === 1 ? 1 : -1) * rng.range(0.75, 1.1);
    const towards = along.clone().multiplyScalar(Math.cos(turn)).addScaledVector(beside, Math.sin(turn));
    const long = (back + front) * rng.range(0.32, 0.48);
    lines.push({
      corners: line(main[i]!, towards, long),
      wide: GAP * 0.62,
      open: 0,
      from: k * 0.75,
      to: k * 0.75 + 0.25,
    });
  }

  const [dark, bright] = [new Color(palette.crack), lip];
  const quads: { at: number; points: Vector3[]; color: Color }[] = [];
  for (const { corners, wide, open, from, to } of lines) {
    let before: readonly (Vector3 | null)[] | null = null;
    const spots = corners.slice(1).flatMap((b, i) => {
      const a = corners[i]!;
      const n = Math.max(1, Math.round(a.distanceTo(b) / STEP));
      return Array.from({ length: n }, (_, j) => a.clone().lerp(b, j / n));
    });
    spots.push(corners.at(-1)!);
    spots.forEach((spot, i) => {
      const k = i / (spots.length - 1);
      const half = Math.max(0.008, wide * (1 - Math.abs(k - open) / Math.max(open, 1 - open)) ** 0.6);
      const next = spots[Math.min(i + 1, spots.length - 1)]!;
      const last = spots[Math.max(i - 1, 0)]!;
      const side = new Vector3().crossVectors(look, next.clone().sub(last)).normalize();
      const light = half + LIP * (half / GAP) ** 0.5;
      const row = [-light, -half, half, light].map((out) => press(spot.clone().addScaledVector(side, out)));
      if (before) {
        const at = from + (to - from) * k;
        for (const [j, color] of [bright, dark, bright].entries()) {
          const points = [before[j], before[j + 1], row[j], row[j + 1]];
          // Never across a gap in the stone.
          if (points.every((p): p is Vector3 => !!p) && points[0]!.distanceTo(points[3]!) < 0.4)
            quads.push({ at, points, color });
        }
      }
      before = row;
    });
  }
  quads.sort((a, b) => a.at - b.at);

  const positions: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  for (const { points, color } of quads) {
    const first = positions.length / 3;
    for (const p of points) {
      positions.push(p.x, p.y, p.z);
      colors.push(color.r, color.g, color.b);
    }
    index.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  shape.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  shape.setIndex(index);
  // Flat light from above, whatever stone is below it.
  const normals = new Float32Array(positions.length);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  shape.setAttribute('normal', new BufferAttribute(normals, 3));
  shape.computeBoundingSphere();
  return {
    shape,
    grown: (part) => {
      const many = quads.findIndex(({ at }) => at > part);
      return (many < 0 ? quads.length : many) * 6;
    },
  };
}
