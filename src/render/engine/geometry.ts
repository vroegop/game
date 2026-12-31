import {
  BufferAttribute,
  Box3,
  BufferGeometry,
  Group,
  type InterleavedBufferAttribute,
  type Material,
  Matrix4,
  Mesh,
  type Object3D,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** A model as one geometry per material: the fewest draw calls it can have. */
export type Part = readonly [BufferGeometry, Material];
export type SolidMesh = Mesh<BufferGeometry, Material>;

export const isSolidMesh = (node: Object3D): node is SolidMesh =>
  node instanceof Mesh && !Array.isArray(node.material);

/** Compressed files store small integers. Plain floats can be merged and moved. */
export function plain(source: BufferAttribute | InterleavedBufferAttribute, size: number): BufferAttribute {
  const out = new Float32Array(source.count * size);
  for (let i = 0; i < source.count; i++)
    for (let j = 0; j < size; j++) out[i * size + j] = source.getComponent(i, j);
  return new BufferAttribute(out, size);
}

/** Merges everything under `root` into one geometry per material, in the space of its parent. */
export function bake(root: Object3D, material: (m: Material) => Material = (m) => m): Part[] {
  root.updateWorldMatrix(true, true);
  const back = root.parent ? root.matrixWorld.clone().invert() : new Matrix4();
  const byMaterial = new Map<Material, BufferGeometry[]>();
  root.traverse((node) => {
    if (!isSolidMesh(node)) return;
    const { attributes, index } = node.geometry;
    const { position, normal, uv, color } = attributes;
    if (!position || !normal) return;
    const g = new BufferGeometry();
    g.setAttribute('position', plain(position, 3));
    g.setAttribute('normal', plain(normal, 3));
    g.setAttribute('uv', uv ? plain(uv, 2) : new BufferAttribute(new Float32Array(position.count * 2), 2));
    if (color) g.setAttribute('color', plain(color, 3));
    g.setIndex(index ? Array.from(index.array) : Array.from({ length: position.count }, (_, i) => i));
    g.applyMatrix4(back.clone().multiply(node.matrixWorld));
    const m = material(node.material);
    byMaterial.set(m, [...(byMaterial.get(m) ?? []), g]);
  });
  return [...byMaterial].map(([m, list]) => [list.length > 1 ? mergeGeometries(list) : list[0]!, m]);
}

/** A part of a model that touches nothing else of it, such as one plank. */
export interface LoosePiece {
  part: Part;
  min: Vector3;
  max: Vector3;
  triangles: number;
}
/** Takes a model apart into the pieces it was made of. They keep their place. */
export function loosePieces(parts: readonly Part[]): LoosePiece[] {
  return parts.flatMap(([geometry, material]) => {
    const { index } = geometry;
    const position = geometry.getAttribute('position');
    if (!index) return [];
    // Corners at the same place belong together, also when their normals differ.
    const places = new Map<string, number>();
    const parent: number[] = [];
    const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i]!)));
    const placeOf = Array.from({ length: position.count }, (_, i) => {
      const key = [0, 1, 2].map((k) => position.getComponent(i, k).toFixed(3)).join();
      if (!places.has(key)) places.set(key, parent.push(parent.length) - 1);
      return places.get(key)!;
    });
    const corners = Array.from(index.array);
    for (let i = 0; i < corners.length; i += 3)
      for (const k of [1, 2]) parent[root(placeOf[corners[i + k]!]!)] = root(placeOf[corners[i]!]!);
    const groups = new Map<number, number[]>();
    for (const corner of corners) {
      const key = root(placeOf[corner]!);
      const group = groups.get(key);
      if (group) group.push(corner);
      else groups.set(key, [corner]);
    }
    return [...groups.values()].map((group) => {
      const box = new Box3();
      for (const i of group) box.expandByPoint(new Vector3().fromBufferAttribute(position, i));
      return {
        part: [pickCorners(geometry, group), material] as const,
        min: box.min,
        max: box.max,
        triangles: group.length / 3,
      };
    });
  });
}
/** A geometry of its own with only some of the corners. */
function pickCorners(source: BufferGeometry, corners: readonly number[]): BufferGeometry {
  const used = [...new Set(corners)];
  const slot = new Map(used.map((corner, i) => [corner, i]));
  const picked = new BufferGeometry();
  for (const [name, from] of Object.entries(source.attributes)) {
    const out = new Float32Array(used.length * from.itemSize);
    used.forEach((corner, i) => {
      for (let k = 0; k < from.itemSize; k++) out[i * from.itemSize + k] = from.getComponent(corner, k);
    });
    picked.setAttribute(name, new BufferAttribute(out, from.itemSize));
  }
  picked.setIndex(corners.map((corner) => slot.get(corner)!));
  return picked;
}

/** Meshes for one copy of a model. */
export function build(parts: readonly Part[], shadow = true): Group {
  const group = new Group();
  for (const [geometry, material] of parts) {
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = shadow && !material.transparent;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/** Coarse shapes that somebody made by hand, for models that `coarse` would spoil. */
const ownCoarse = new WeakMap<BufferGeometry, BufferGeometry>();
export function setCoarse(source: BufferGeometry, shape: BufferGeometry): void {
  ownCoarse.set(source, shape);
}
const coarseOnes = new WeakMap<BufferGeometry, Map<number, BufferGeometry>>();
/** Cells along the longest side of a model, for its coarse version. */
const COARSE_CELLS = 5.5;
/**
 * A model with about a third of the triangles, to look at from far away. Corners that lie close to each
 * other move together, and keep their own color and light, so nothing tears. More `cells` keep more of it.
 */
export function coarse(source: BufferGeometry, cells = COARSE_CELLS): BufferGeometry {
  const own = ownCoarse.get(source);
  if (own) return own;
  const made = coarseOnes.get(source) ?? new Map<number, BufferGeometry>();
  coarseOnes.set(source, made);
  const known = made.get(cells);
  if (known) return known;
  const position = source.getAttribute('position');
  const box = new Box3().setFromBufferAttribute(position as BufferAttribute);
  const size = box.getSize(new Vector3());
  const cell = Math.max(size.x, size.y, size.z) / cells;
  const middles = new Map<string, { sum: Vector3; n: number }>();
  const corners = Array.from({ length: position.count }, (_, i) => {
    const at = new Vector3().fromBufferAttribute(position, i);
    const key = [at.x - box.min.x, at.y - box.min.y, at.z - box.min.z]
      .map((v) => Math.round(v / cell))
      .join();
    const middle = middles.get(key) ?? { sum: new Vector3(), n: 0 };
    middle.sum.add(at);
    middle.n += 1;
    middles.set(key, middle);
    return middle;
  });
  for (const { sum, n } of middles.values()) sum.divideScalar(n);
  const index: number[] = [];
  const old = source.index!;
  for (let i = 0; i < old.count; i += 3) {
    const [a, b, c] = [old.getX(i), old.getX(i + 1), old.getX(i + 2)];
    if (corners[a] === corners[b] || corners[b] === corners[c] || corners[c] === corners[a]) continue;
    index.push(a, b, c);
  }
  const geometry = source.clone();
  const moved = geometry.getAttribute('position');
  corners.forEach(({ sum }, i) => moved.setXYZ(i, sum.x, sum.y, sum.z));
  geometry.setIndex(index);
  made.set(cells, geometry);
  return geometry;
}
