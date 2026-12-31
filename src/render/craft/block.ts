import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  type Group,
  IcosahedronGeometry,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
} from 'three';
import { isSolidMesh } from '../engine/geometry';

/** KayKit has no log walls, roofs or flint tools. They are made of these shapes to match its style. */
export const shapes = {
  cylinder: new CylinderGeometry(1, 1, 1, 8),
  box: new BoxGeometry(1, 1, 1),
  ball: new IcosahedronGeometry(1, 0),
  cone: new ConeGeometry(1, 1, 6),
} as const;
/** Everything made here has this one material, so a whole house merges to one mesh. */
export const paint = new MeshLambertMaterial({ vertexColors: true, flatShading: true });

type Triple = readonly [number, number, number];
interface Block {
  color: string;
  at: Triple;
  size: Triple;
  turn?: Triple;
  /** Color of the flat ends, such as the rings of a log. */
  ends?: string;
}

/** Adds one colored block to a group. */
export function block(
  group: Group,
  shape: BufferGeometry,
  { color, at, size, turn = [0, 0, 0], ends = color }: Block,
): Mesh {
  const geometry = shape.clone();
  const { count } = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const colors = new Float32Array(count * 3);
  const [side, cap] = [new Color(color), new Color(ends)];
  for (let i = 0; i < count; i++) (Math.abs(normal.getY(i)) > 0.9 ? cap : side).toArray(colors, i * 3);
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  const mesh = new Mesh(geometry, paint);
  mesh.position.set(...at);
  mesh.scale.set(...size);
  mesh.rotation.set(...turn);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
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
