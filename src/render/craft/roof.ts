import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshLambertMaterial } from 'three';
import { Rng } from '../../core/rng';
import type { StyleId } from '../../core/data';
import type { Square } from '../../core/rules/grid';
import { palette } from '../palette';
import { WALL_HEIGHT } from './timber';

/** Size of one tile. Roofs are built from tiles, four to a building square in each direction. */
const TILE = 0.5;
const OVERHANG = 0.45;
const SLOPE = 0.62;
const EDGE = 0.2;
/** How far the lower edge of every row lies on top of the row below it. */
const STEP = 0.07;

interface Corner {
  x: number;
  y: number;
  z: number;
  /** Distance to the outer edge. The roof is as high as it is deep. */
  depth: number;
}
const NEIGHBOURS = [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((z) => [x, z] as const));

/** A tiled roof over any group of squares. It rises toward the middle, like a hip roof. */
export function roof(
  squares: readonly Square[],
  style: StyleId = 'timber',
): Mesh<BufferGeometry, MeshLambertMaterial> {
  const names = new Set(squares.map(String));
  const covers = (x: number, z: number) =>
    names.has(`${Math.floor(x / 2) * 2 + 1},${Math.floor(z / 2) * 2 + 1}`);
  const xs = squares.map(([x]) => x);
  const zs = squares.map(([, z]) => z);
  const [x0, x1] = [Math.min(...xs) - 1.5, Math.max(...xs) + 1.5];
  const [z0, z1] = [Math.min(...zs) - 1.5, Math.max(...zs) + 1.5];

  // Points on or beyond the edge. The distance to the nearest one gives the height.
  const outside: [number, number][] = [];
  for (let x = x0; x <= x1; x += TILE)
    for (let z = z0; z <= z1; z += TILE)
      if ([-0.01, 0.01].some((a) => [-0.01, 0.01].some((b) => !covers(x + a, z + b)))) outside.push([x, z]);

  const corner = (x: number, z: number): Corner => {
    const depth = Math.min(...outside.map(([a, b]) => Math.max(Math.abs(a - x), Math.abs(b - z))));
    const y = WALL_HEIGHT + 0.26 + depth * SLOPE;
    if (depth > 0) return { x, y, z, depth };
    // The edge moves outward and down, so the roof hangs over the walls.
    let outX = 0;
    let outZ = 0;
    for (const [a, b] of NEIGHBOURS)
      if (covers(x + a * 0.2, z + b * 0.2)) {
        outX -= a;
        outZ -= b;
      }
    return {
      x: x + Math.sign(outX) * OVERHANG,
      y: y - OVERHANG * SLOPE * 0.8,
      z: z + Math.sign(outZ) * OVERHANG,
      depth,
    };
  };

  const positions: number[] = [];
  const colors: number[] = [];
  const triangle = (color: Color, ...points: [Corner, Corner, Corner]) => {
    for (const p of points) {
      positions.push(p.x, p.y, p.z);
      colors.push(color.r, color.g, color.b);
    }
  };
  const rng = new Rng(squares.length * 7 + 3);
  const color = new Color();
  const side = new Color();
  const edge = new Color(palette.styles[style].edge);
  for (let x = x0; x < x1; x += TILE)
    for (let z = z0; z < z1; z += TILE) {
      if (!covers(x + TILE / 2, z + TILE / 2)) continue;
      const flat = [
        corner(x, z),
        corner(x, z + TILE),
        corner(x + TILE, z + TILE),
        corner(x + TILE, z),
      ] as const;
      const lowest = Math.min(...flat.map(({ depth }) => depth));
      const isLow = (p: Corner) => p.depth - lowest < TILE / 2;
      const [a, b, c, d] = flat.map((p) => (isLow(p) ? { ...p, y: p.y + STEP } : p)) as [
        Corner,
        Corner,
        Corner,
        Corner,
      ];
      const row = Math.round(lowest / TILE);
      color.set(palette.styles[style].roof[row % 2]!).offsetHSL(0, 0, (rng.next() - 0.5) * 0.045);
      // The thick side of the row, which looks down the slope.
      side.copy(color).multiplyScalar(0.72);
      for (let i = 0; i < 4; i++) {
        const [from, to] = [flat[i]!, flat[(i + 1) % 4]!];
        if (!lowest || !isLow(from) || !isLow(to)) continue;
        const [over, overTo] = [a, b, c, d].map((_, k, all) => all[(i + k) % 4]!) as [Corner, Corner];
        triangle(side, over, from, overTo);
        triangle(side, overTo, from, to);
      }
      // The fold runs along the slope at the corners of a hip.
      if (Math.abs(a.depth - c.depth) >= Math.abs(b.depth - d.depth)) {
        triangle(color, a, b, c);
        triangle(color, a, c, d);
      } else {
        triangle(color, a, b, d);
        triangle(color, b, c, d);
      }
      // A small board closes the outer edge.
      for (const [from, to] of [
        [a, b],
        [b, c],
        [c, d],
        [d, a],
      ] as const) {
        if (from.depth || to.depth) continue;
        const [low, lowTo] = [
          { ...from, y: from.y - EDGE - STEP },
          { ...to, y: to.y - EDGE - STEP },
        ];
        triangle(edge, from, low, to);
        triangle(edge, to, low, lowTo);
      }
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  // Every roof has its own material, because each one fades by itself.
  const material = new MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
    side: DoubleSide,
    transparent: true,
  });
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
