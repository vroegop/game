import type { Color } from 'three';
import type { River } from '../../core/home/river';

type Triple = [number, number, number];
/** A corner of a triangle of the land. */
export interface Corner {
  at: Triple;
  color: Triple;
}
interface Bank extends Corner {
  /** Distance to the water's edge. */
  edge: number;
}
/** Triangles along the river are cut up until they are this small, so that the banks are smooth. */
const FINE = 0.8;
/** The grass wears off this close to the water. */
const WORN = 0.75;
/** Sides of the triangles that come in are at most this long. */
const COARSE = 2.9;
/** The furthest from the water that still matters. */
const NEAR = COARSE * 0.58 + WORN + 0.01;

const mix = (a: Triple, b: Triple, k: number): Triple => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];
const length = (a: Bank, b: Bank) => Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]);
const longestSide = (a: Bank, b: Bank, c: Bank) => Math.max(length(a, b), length(b, c), length(c, a));
/** Whether a whole triangle is too far from the water to change. No point is further from a corner than this. */
const isFar = (a: Bank, b: Bank, c: Bank) => {
  const reach = longestSide(a, b, c) * 0.58;
  return a.edge > reach + WORN && b.edge > reach + WORN && c.edge > reach + WORN;
};

/** Cuts the bed of a river out of the land. Triangles that are far away stay as they are. */
export function carve(index: readonly number[], corner: (i: number) => Corner, river: River, worn: Color) {
  const kept: number[] = [];
  const added: Corner[] = [];
  const measured = new Map<number, Bank>();
  const measure = ({ at, color }: Corner): Bank => ({ at, color, edge: river.edge(at[0], at[2], NEAR) });
  const bank = (i: number): Bank => {
    const known = measured.get(i) ?? measure(corner(i));
    measured.set(i, known);
    return known;
  };
  const between = (a: Bank, b: Bank, k: number) =>
    measure({ at: mix(a.at, b.at, k), color: mix(a.color, b.color, k) });
  /** Triangles share their sides, so most halves are asked for twice. */
  const halves = new Map<Bank, Map<Bank, Bank>>();
  const half = (a: Bank, b: Bank): Bank => {
    const known = halves.get(b)?.get(a) ?? halves.get(a)?.get(b);
    if (known) return known;
    const made = between(a, b, 0.5);
    if (!halves.has(a)) halves.set(a, new Map());
    halves.get(a)!.set(b, made);
    return made;
  };
  const paint = ({ at, color, edge }: Bank) => {
    const k = Math.max(0, 1 - edge / WORN) ** 1.5 * 0.85;
    added.push({ at, color: mix(color, [worn.r, worn.g, worn.b], k) });
  };

  const cut = (a: Bank, b: Bank, c: Bank): void => {
    if (isFar(a, b, c)) return [a, b, c].forEach(paint);
    if (longestSide(a, b, c) > FINE) {
      const [ab, bc, ca] = [half(a, b), half(b, c), half(c, a)];
      cut(a, ab, ca);
      cut(ab, b, bc);
      cut(ca, bc, c);
      cut(ab, bc, ca);
      return;
    }
    // What is left of a small triangle is a triangle or a square.
    const left: Bank[] = [];
    [a, b, c].forEach((from, i, all) => {
      const to = all[(i + 1) % 3]!;
      if (from.edge >= 0) left.push(from);
      if (from.edge >= 0 !== to.edge >= 0)
        left.push({ ...between(from, to, from.edge / (from.edge - to.edge)), edge: 0 });
    });
    for (let i = 2; i < left.length; i++) [left[0]!, left[i - 1]!, left[i]!].forEach(paint);
  };

  for (let t = 0; t < index.length; t += 3) {
    const [i, j, k] = [index[t]!, index[t + 1]!, index[t + 2]!];
    const [a, b, c] = [bank(i), bank(j), bank(k)];
    if (isFar(a, b, c)) kept.push(i, j, k);
    else cut(a, b, c);
  }
  return { kept, added };
}
