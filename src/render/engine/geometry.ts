import {
  BufferAttribute,
  BufferGeometry,
  Group,
  type InterleavedBufferAttribute,
  type Material,
  Matrix4,
  Mesh,
  type Object3D,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** A model as one geometry per material: the fewest draw calls it can have. */
export type Part = readonly [BufferGeometry, Material];
export type SolidMesh = Mesh<BufferGeometry, Material>;

export const isSolidMesh = (node: Object3D): node is SolidMesh =>
  node instanceof Mesh && !Array.isArray(node.material);

/** Compressed files store small integers. Plain floats can be merged and moved. */
function plain(source: BufferAttribute | InterleavedBufferAttribute, size: number): BufferAttribute {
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
