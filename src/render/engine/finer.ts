import { BufferAttribute, BufferGeometry, Vector3 } from 'three';

/** Sides that meet at less than this (as a cosine) are one round surface. Others keep their edge. */
const ROUND = 0.64;
/** Corners closer than this are the same place. */
const SAME = 1e3;

/**
 * The same shape with four times as many triangles, and rounder: every new corner moves out to where the surface
 * would be if it followed the light on it (the edges of a PN triangle). Sharp edges stay straight, and because both
 * sides of an edge work it out from the same numbers, nothing tears. It also goes for weights of bones. Between which
 * corners the new ones lie is in `userData.parents`.
 */
export function finer(source: BufferGeometry, times = 1): BufferGeometry {
  let geometry = source;
  for (let i = 0; i < times; i++) geometry = once(geometry);
  return geometry;
}

interface Place {
  at: Vector3;
  /** Which way the surface looks here, over everything that meets in it. */
  out: Vector3;
  isSharp: boolean;
}
function once(source: BufferGeometry): BufferGeometry {
  const position = source.getAttribute('position');
  const normal = source.getAttribute('normal');
  const index = source.index
    ? Array.from(source.index.array)
    : Array.from({ length: position.count }, (_, i) => i);
  // Corners at one place, whatever their light or color.
  const places = new Map<string, Place>();
  const sides: Vector3[] = [];
  const placeOf = Array.from({ length: position.count }, (_, i) => {
    const at = new Vector3().fromBufferAttribute(position, i);
    const out = new Vector3().fromBufferAttribute(normal, i);
    sides.push(out);
    const key = [at.x, at.y, at.z].map((v) => Math.round(v * SAME)).join();
    const place = places.get(key) ?? { at, out: new Vector3(), isSharp: false };
    place.out.add(out);
    places.set(key, place);
    return place;
  });
  for (const place of places.values()) place.out.normalize();
  placeOf.forEach((place, i) => (place.isSharp ||= place.out.dot(sides[i]!) < ROUND));

  const names = Object.keys(source.attributes);
  const values = names.map((name) => {
    const from = source.getAttribute(name);
    const out: number[] = [];
    for (let i = 0; i < from.count; i++)
      for (let k = 0; k < from.itemSize; k++) out.push(from.getComponent(i, k));
    return out;
  });
  const sizes = names.map((name) => source.getAttribute(name).itemSize);
  const middles = new Map<number, number>();
  /** The two corners that each new one lies between. The old ones come first. */
  const parents: number[] = [];
  const along = new Vector3();
  let count = position.count;
  const middle = (a: number, b: number): number => {
    const key = Math.min(a, b) * position.count + Math.max(a, b);
    const known = middles.get(key);
    if (known !== undefined) return known;
    const [p, q] = [placeOf[a]!, placeOf[b]!];
    along.copy(q.at).sub(p.at);
    const [up, down] = [p.isSharp ? 0 : along.dot(p.out) / 8, q.isSharp ? 0 : -along.dot(q.out) / 8];
    names.forEach((name, n) => {
      const [out, size] = [values[n]!, sizes[n]!];
      const mix = Array.from({ length: size }, (_, k) => (out[a * size + k]! + out[b * size + k]!) / 2);
      if (name === 'position')
        (['x', 'y', 'z'] as const).forEach((k, i) => (mix[i]! -= p.out[k] * up + q.out[k] * down));
      if (name === 'normal') {
        const long = Math.hypot(...mix) || 1;
        mix.forEach((v, k) => (mix[k] = v / long));
      }
      // Bones are numbers of things: between two corners with other bones, the first one counts.
      if (name === 'skinIndex') for (let k = 0; k < size; k++) mix[k] = out[a * size + k]!;
      if (name === 'skinWeight') {
        const bones = values[names.indexOf('skinIndex')]!;
        const isSame = mix.every((_, k) => bones[a * size + k] === bones[b * size + k]);
        if (!isSame) blend(values, names, a, b, count, mix);
      }
      out.push(...mix);
    });
    parents.push(a, b);
    middles.set(key, count);
    return count++;
  };
  const finerIndex: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i]!, index[i + 1]!, index[i + 2]!];
    const [ab, bc, ca] = [middle(a, b), middle(b, c), middle(c, a)];
    finerIndex.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  const geometry = new BufferGeometry();
  geometry.userData.parents = parents;
  names.forEach((name, n) =>
    geometry.setAttribute(name, new BufferAttribute(new Float32Array(values[n]!), sizes[n]!)),
  );
  geometry.setIndex(finerIndex);
  return geometry;
}
/** The four strongest bones of two corners together, for the corner between them. */
function blend(values: number[][], names: string[], a: number, b: number, to: number, mix: number[]): void {
  const bones = values[names.indexOf('skinIndex')]!;
  const weights = values[names.indexOf('skinWeight')]!;
  const all = new Map<number, number>();
  for (const corner of [a, b])
    for (let k = 0; k < 4; k++) {
      const bone = bones[corner * 4 + k]!;
      all.set(bone, (all.get(bone) ?? 0) + weights[corner * 4 + k]! / 2);
    }
  const strongest = [...all].sort(([, p], [, q]) => q - p).slice(0, 4);
  const sum = strongest.reduce((n, [, weight]) => n + weight, 0) || 1;
  for (let k = 0; k < 4; k++) {
    bones[to * 4 + k] = strongest[k]?.[0] ?? 0;
    mix[k] = (strongest[k]?.[1] ?? 0) / sum;
  }
}
