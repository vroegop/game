import { Box3, BufferAttribute, BufferGeometry, Mesh, Vector3 } from 'three';

/** Cells along the longest side of a model. A shadow on the ground shows no smaller things than that. */
const CELLS = 13;
/** Not worth it for a shape that is simple already. */
const WORTH = 0.75;

/** Where the corners of the shadow of a shape are in its list of corners. */
interface Shade {
  from: number;
  count: number;
}

/**
 * The triangles that are left when corners close to each other become one of them. Every corner stays on the
 * surface, so the shadow never lies on the shape itself. Null for a shape that is simple already.
 */
export function shadeOf(source: BufferGeometry, cells = CELLS): number[] | null {
  const { index } = source;
  if (!index) return null;
  const position = source.getAttribute('position') as BufferAttribute;
  const box = new Box3().setFromBufferAttribute(position);
  const size = box.getSize(new Vector3());
  const cell = Math.max(size.x, size.y, size.z) / cells;
  const at = new Vector3();
  const first = new Map<string, number>();
  const corners = Array.from({ length: position.count }, (_, i) => {
    at.fromBufferAttribute(position, i).sub(box.min).divideScalar(cell).round();
    const key = `${at.x},${at.y},${at.z}`;
    if (!first.has(key)) first.set(key, i);
    return first.get(key)!;
  });
  const left: number[] = [];
  const known = new Set<string>();
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)].map((corner) => corners[corner]!);
    if (a === b || b === c || c === a) continue;
    const [low, ...others] = [a!, b!, c!].sort((p, q) => p - q);
    // The same triangle may look the other way, as on a thin plank. Then both stay.
    const turn = (a! < b! ? 1 : 0) + (b! < c! ? 1 : 0) + (c! < a! ? 1 : 0);
    const key = `${low},${others.join()},${turn}`;
    if (known.has(key)) continue;
    known.add(key);
    left.push(a!, b!, c!);
  }
  return left.length < index.count * WORTH ? left : null;
}

/** Gives a shape a simpler one for its shadow. Only for what is drawn like this, and not built on further. */
export function shaded(geometry: BufferGeometry): BufferGeometry {
  const { index } = geometry;
  if (!index || geometry.userData.shade) return geometry;
  const shade = shadeOf(geometry);
  if (!shade) return geometry;
  geometry.setIndex([...Array.from(index.array), ...shade]);
  geometry.setDrawRange(0, index.count);
  geometry.userData.shade = { from: index.count, count: shade.length } satisfies Shade;
  return geometry;
}
/** Takes the simpler shape away again, for something that is built on further after all. */
export function unshaded(geometry: BufferGeometry): BufferGeometry {
  const shade = geometry.userData.shade as Shade | undefined;
  if (!shade) return geometry;
  geometry.setIndex(Array.from(geometry.index!.array.slice(0, shade.from)));
  geometry.setDrawRange(0, Infinity);
  delete geometry.userData.shade;
  return geometry;
}
/** `shaded` for a shape that others use too. The corners are shared. */
export function shadedCopy(source: BufferGeometry): BufferGeometry {
  const copy = new BufferGeometry();
  for (const [name, attribute] of Object.entries(source.attributes)) copy.setAttribute(name, attribute);
  copy.setIndex(source.index);
  copy.boundingSphere = source.boundingSphere;
  return shaded(copy);
}
/** Only the shape for the shadow, with no other corners. */
export function shadeAlone(source: BufferGeometry): BufferGeometry | null {
  const shade = shadeOf(source);
  if (!shade) return null;
  const numbers = new Map<number, number>();
  const index = shade.map((corner) => {
    if (!numbers.has(corner)) numbers.set(corner, numbers.size);
    return numbers.get(corner)!;
  });
  const geometry = new BufferGeometry().setIndex(index);
  for (const [name, attribute] of Object.entries(source.attributes)) {
    const { itemSize, normalized, array } = attribute as BufferAttribute;
    const Kind = array.constructor as Float32ArrayConstructor;
    const values = new Kind(numbers.size * itemSize);
    for (const [from, to] of numbers)
      for (let k = 0; k < itemSize; k++) values[to * itemSize + k] = array[from * itemSize + k]!;
    geometry.setAttribute(name, new BufferAttribute(values, itemSize, normalized));
  }
  return geometry;
}

// Three.js calls these around every shadow. Copies of a mesh would not take a function of its own along.
Mesh.prototype.onBeforeShadow = (_renderer, _object, _camera, _light, geometry) => {
  const shade = geometry.userData.shade as Shade | undefined;
  if (shade) geometry.setDrawRange(shade.from, shade.count);
};
Mesh.prototype.onAfterShadow = (_renderer, _object, _camera, _light, geometry) => {
  const shade = geometry.userData.shade as Shade | undefined;
  if (shade) geometry.setDrawRange(0, shade.from);
};
