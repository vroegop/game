import {
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  type Group,
  IcosahedronGeometry,
  Mesh,
  type Object3D,
  Vector3,
} from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { isSolidMesh } from '../engine/geometry';
import { paint } from '../engine/paint';

/** A shape whose sides all catch the light in their own way, such as a crystal or a broken stone. */
export const faceted = (shape: BufferGeometry): BufferGeometry => {
  const flat = shape.index ? shape.toNonIndexed() : shape.clone();
  flat.computeVertexNormals();
  return flat;
};
/** A shape without corners in its light, however few triangles it has. Best for round things. */
export const smooth = (shape: BufferGeometry): BufferGeometry => {
  const bare = shape.clone();
  for (const name of ['normal', 'uv']) bare.deleteAttribute(name);
  const round = mergeVertices(bare, 1e-4);
  round.computeVertexNormals();
  return round;
};
/**
 * What KayKit does not have is made of these shapes, to match its style. Boxes and cylinders get the worn
 * edges of KayKit's own models in `block`, and round shapes more or fewer sides by their size.
 */
export const shapes = {
  cylinder: new CylinderGeometry(1, 1, 1, 8),
  box: new BufferGeometry(),
  ball: smooth(new IcosahedronGeometry(1, 0)),
  /** Something broken: a stone or a clod. */
  lump: faceted(new IcosahedronGeometry(1, 0)),
  cone: new ConeGeometry(1, 1, 8),
} as const;
const roundBall = new IcosahedronGeometry(1, 2);
const softBall = new IcosahedronGeometry(1, 1);

export type Triple = readonly [number, number, number];
interface Block {
  color: string;
  at: Triple;
  size: Triple;
  turn?: Triple;
  /** Color of the flat ends, such as the rings of a log. */
  ends?: string;
  /** How far the edges are worn, in paces. 0 is for what nobody sees up close, or for hidden edges. */
  worn?: number;
  /** How much lighter it is at the top, for leaves and other things that need more of it. */
  fade?: number;
}

/** Edges are worn by this part of the thinnest side, and never more than so many paces. */
const WORN = 0.17;
const MOST_WORN = 0.05;
/** How much lighter the top of a block is than its foot, as in the pictures on KayKit's models. */
const LIGHTER = 0.13;

/** Adds one colored block to a group. A shape with colors of its own keeps them. */
export function block(
  group: Group,
  shape: BufferGeometry,
  { color, at, size, turn = [0, 0, 0], ends = color, worn, fade = LIGHTER }: Block,
): Mesh {
  const geometry = shapeFor(shape, size, worn);
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const own = geometry.getAttribute('color');
  const colors = new Float32Array(position.count * 3);
  const [side, cap] = [new Color(color), new Color(ends)];
  // Which way is up for the block, once it is turned.
  euler.set(...turn);
  let reach = 0;
  const heights = Array.from({ length: position.count }, (_, i) => {
    const { y } = spot
      .fromBufferAttribute(position, i)
      .multiply(scale.set(...size))
      .applyEuler(euler);
    reach = Math.max(reach, Math.abs(y));
    return y;
  });
  for (let i = 0; i < position.count; i++) {
    if (own) shade.fromBufferAttribute(own, i);
    else shade.copy(Math.abs(normal.getY(i)) > 0.9 ? cap : side);
    shade.multiplyScalar(1 + (fade * heights[i]!) / (reach || 1)).toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  const mesh = new Mesh(geometry, paint);
  mesh.position.set(...at);
  mesh.scale.set(...size);
  mesh.rotation.set(...turn);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}
const euler = new Euler();
const spot = new Vector3();
const scale = new Vector3();
const shade = new Color();

function shapeFor(shape: BufferGeometry, size: Triple, worn?: number): BufferGeometry {
  if (shape === shapes.ball) {
    const largest = Math.max(...size);
    return (largest > 0.5 ? roundBall : largest > 0.13 ? softBall : shape).clone();
  }
  if (shape === shapes.box) return wornBox(size, worn ?? Math.min(MOST_WORN, Math.min(...size) * WORN));
  if (shape === shapes.cylinder) {
    const radius = Math.max(size[0], size[2]);
    const sides = radius > 0.6 ? 16 : radius > 0.24 ? 12 : radius > 0.08 ? 8 : 6;
    // Nobody looks at the ends of a pole, but a disc or a stump shows its edge.
    const isLong = size[1] > radius * 5;
    return wornCylinder(
      size,
      sides,
      worn ?? (isLong ? 0 : Math.min(MOST_WORN, radius * WORN, size[1] * 0.3)),
    );
  }
  return shape.clone();
}

/** Smaller than this is less than a pixel or two, and a plain box has a quarter of the triangles. */
const SEEN = 0.02;
/** A box of 1 by 1 by 1 that has edges of `worn` paces once it has its size. As many corners as any box. */
function wornBox(size: Triple, worn: number): BufferGeometry {
  const corners: number[] = [];
  const normals: number[] = [];
  const index: number[] = [];
  const isWorn = worn > SEEN;
  const inset = size.map((s) => (isWorn ? Math.min(0.5, worn / s) : 0));
  /** The corner at `signs` on the side that looks along `axis`. */
  const slot = (axis: number, signs: readonly number[]) =>
    axis * 8 + (signs[0]! > 0 ? 1 : 0) + (signs[1]! > 0 ? 2 : 0) + (signs[2]! > 0 ? 4 : 0);
  for (let axis = 0; axis < 3; axis++)
    for (let n = 0; n < 8; n++) {
      const signs = [n & 1 ? 1 : -1, n & 2 ? 1 : -1, n & 4 ? 1 : -1];
      signs.forEach((sign, k) => {
        corners.push(sign * (k === axis ? 0.5 : 0.5 - inset[k]!));
        normals.push(k === axis ? sign : 0);
      });
    }
  /** A triangle that looks away from the middle. */
  const triangle = (a: number, b: number, c: number) => {
    const [p, q, r] = [a, b, c].map((i) => new Vector3().fromArray(corners, i * 3)) as [
      Vector3,
      Vector3,
      Vector3,
    ];
    const outward = q.clone().sub(p).cross(r.clone().sub(p)).dot(p.clone().add(q).add(r)) > 0;
    index.push(a, ...(outward ? [b, c] : [c, b]));
  };
  const quad = (a: number, b: number, c: number, d: number) => {
    triangle(a, b, c);
    triangle(b, c, d);
  };
  const signsOf = (axis: number, own: number, u: number, v: number) => {
    const signs = [0, 0, 0];
    signs[axis] = own;
    signs[(axis + 1) % 3] = u;
    signs[(axis + 2) % 3] = v;
    return signs;
  };
  const both = [-1, 1] as const;
  for (let axis = 0; axis < 3; axis++)
    for (const own of both) {
      const on = (u: number, v: number) => slot(axis, signsOf(axis, own, u, v));
      quad(on(-1, -1), on(1, -1), on(-1, 1), on(1, 1));
      if (!isWorn) continue;
      // The worn edge between this side and the next one.
      const next = (axis + 1) % 3;
      for (const u of both) {
        const edge = (v: number) => signsOf(axis, own, u, v);
        quad(slot(axis, edge(-1)), slot(next, edge(-1)), slot(axis, edge(1)), slot(next, edge(1)));
      }
    }
  if (isWorn)
    for (let n = 0; n < 8; n++) {
      const signs = [n & 1 ? 1 : -1, n & 2 ? 1 : -1, n & 4 ? 1 : -1];
      triangle(slot(0, signs), slot(1, signs), slot(2, signs));
    }
  return shapeOf(corners, normals, index);
}
/** A cylinder with a radius of 1 and a height of 1, and a worn edge around both ends. */
function wornCylinder(size: Triple, sides: number, worn: number): BufferGeometry {
  if (worn <= SEEN) return new CylinderGeometry(1, 1, 1, sides);
  const [thin, low] = [1 - worn / Math.max(size[0], size[2]), 0.5 - worn / size[1]];
  const corners: number[] = [];
  const normals: number[] = [];
  const index: number[] = [];
  for (const [y, radius, up] of [
    [-0.5, thin, -1],
    [-low, 1, 0],
    [low, 1, 0],
    [0.5, thin, 1],
  ] as const)
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      corners.push(cos * radius, y, sin * radius);
      normals.push(up ? 0 : cos, up, up ? 0 : sin);
    }
  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    for (let row = 0; row < 3; row++) {
      const [a, b, c, d] = [
        row * sides + i,
        row * sides + next,
        (row + 1) * sides + i,
        (row + 1) * sides + next,
      ];
      index.push(a, c, b, b, c, d);
    }
    if (i > 0 && next > 0) {
      const top = 3 * sides;
      index.push(0, i, next, top, top + next, top + i);
    }
  }
  return shapeOf(corners, normals, index);
}
function shapeOf(corners: number[], normals: number[], index: number[]): BufferGeometry {
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(corners), 3));
  shape.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  shape.setIndex(index);
  return shape;
}

/** Gives a model of one plain color the shared material, so it needs no draw call of its own. */
export function repaint<T extends Object3D>(object: T, color: string): T {
  const rgb = new Color(color).toArray();
  object.traverse((node) => {
    if (!isSolidMesh(node)) return;
    const { position, normal } = node.geometry.attributes;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', position!);
    geometry.setAttribute('normal', normal!);
    geometry.setIndex(node.geometry.index);
    const colors = Float32Array.from({ length: position!.count * 3 }, (_, i) => rgb[i % 3]!);
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    node.geometry = geometry;
    node.material = paint;
  });
  return object;
}
