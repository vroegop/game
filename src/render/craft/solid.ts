import type { Color } from 'three';
import { BufferAttribute, BufferGeometry, Vector2, Vector3 } from 'three';

/**
 * Solids without hollows, to cut like stone: a block is what its planes leave of the world, and every cut makes
 * a new side. `K` tells the sides apart, such as the weathered outside and fresh breaks.
 */
export interface Side<K> {
  readonly out: Vector3;
  /** How far the plane is from the middle of the world, along `out`. */
  readonly d: number;
  readonly kind: K;
  readonly corners: readonly Vector3[];
}
export type Solid<K> = readonly Side<K>[];
export type Plane<K> = Pick<Side<K>, 'out' | 'd' | 'kind'>;

/** Corners closer to each other than this are the same one. */
const SAME = 1e-3;

/** What is left behind a plane. Nothing is an empty list. */
export function cut<K extends string>(solid: Solid<K>, { out, d, kind }: Plane<K>): Solid<K> {
  const left: Side<K>[] = [];
  const edge: Vector3[] = [];
  let isCut = false;
  for (const side of solid) {
    const corners: Vector3[] = [];
    side.corners.forEach((a, i) => {
      const b = side.corners[(i + 1) % side.corners.length]!;
      const [da, db] = [a.dot(out) - d, b.dot(out) - d];
      if (da <= SAME) corners.push(a);
      else isCut = true;
      if (Math.abs(da) <= SAME) add(edge, a);
      if ((da < -SAME && db > SAME) || (da > SAME && db < -SAME)) {
        const at = a.clone().lerp(b, da / (da - db));
        corners.push(at);
        add(edge, at);
      }
    });
    if (corners.length > 2) left.push({ ...side, corners });
  }
  if (!isCut) return solid;
  if (left.length < 3 || edge.length < 3) return [];
  left.push({ out, d, kind, corners: around(edge, out) });
  return left;
}
function add(list: Vector3[], at: Vector3): void {
  if (!list.some((other) => other.distanceToSquared(at) < SAME ** 2)) list.push(at);
}
/** Corners of one side in order, seen from outside against the clock. */
function around(corners: readonly Vector3[], out: Vector3): Vector3[] {
  const middle = middleOf(corners);
  const [u, v] = axes(out);
  const turn = (p: Vector3) => {
    const from = p.clone().sub(middle);
    return Math.atan2(from.dot(v), from.dot(u));
  };
  return [...corners].sort((a, b) => turn(a) - turn(b));
}
function axes(out: Vector3): [Vector3, Vector3] {
  const u = new Vector3(Math.abs(out.y) > 0.9 ? 1 : 0, Math.abs(out.y) > 0.9 ? 0 : 1, 0)
    .cross(out)
    .normalize();
  return [u, out.clone().cross(u)];
}
const middleOf = (points: readonly Vector3[]) =>
  points.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(points.length);

/** A solid from its planes. */
export function solidOf<K extends string>(planes: readonly Plane<K>[]): Solid<K> {
  const FAR = 20;
  const first = planes[0]!.kind;
  const box: Side<K>[] = [];
  for (const axis of [0, 1, 2])
    for (const sign of [-1, 1]) {
      const out = new Vector3().setComponent(axis, sign);
      const corners = [-1, 1].flatMap((a) =>
        [-1, 1].map((b) =>
          new Vector3()
            .setComponent(axis, sign * FAR)
            .setComponent((axis + 1) % 3, a * FAR)
            .setComponent((axis + 2) % 3, b * FAR),
        ),
      );
      box.push({ out, d: FAR, kind: first, corners: around(corners, out) });
    }
  let solid: Solid<K> = box;
  for (const plane of planes) solid = cut(solid, plane);
  return solid;
}

/** The middle and the size of a solid. */
export function measure(solid: Solid<unknown>): { middle: Vector3; volume: number } {
  const middle = new Vector3();
  let volume = 0;
  for (const { corners } of solid)
    for (let i = 2; i < corners.length; i++) {
      const [a, b, c] = [corners[0]!, corners[i - 1]!, corners[i]!];
      const part = a.dot(b.clone().cross(c)) / 6;
      volume += part;
      middle.addScaledVector(a.clone().add(b).add(c), part / 4);
    }
  return { middle: volume ? middle.divideScalar(volume) : middle, volume };
}

/**
 * Breaks a solid into pieces, each with the place it is around. `stretch` changes how far places are from each other,
 * so that pieces get longer in one direction. More `rounds` make them more alike.
 */
export function shatter<K extends string>(
  solid: Solid<K>,
  n: number,
  next: () => number,
  kind: K,
  stretch: (way: Vector3) => Vector3 = (way) => way,
  rounds = 6,
): { at: Vector3; solid: Solid<K> }[] {
  const low = new Vector3(Infinity, Infinity, Infinity);
  const high = low.clone().negate();
  for (const { corners } of solid)
    for (const p of corners) {
      low.min(p);
      high.max(p);
    }
  const isInside = (p: Vector3) => solid.every(({ out, d }) => p.dot(out) < d - 0.05);
  let seeds: Vector3[] = [];
  for (let tries = 0; seeds.length < n && tries < 4000; tries++) {
    const p = new Vector3(next(), next(), next()).multiply(high.clone().sub(low)).add(low);
    if (isInside(p)) seeds.push(p);
  }
  const cells = () =>
    seeds.map((at, i) => {
      let cell = solid;
      seeds.forEach((other, j) => {
        if (i === j || !cell.length) return;
        // A wall right between the two.
        const away = stretch(other.clone().sub(at));
        const half = at.clone().add(other).multiplyScalar(0.5);
        away.normalize();
        cell = cut(cell, { out: away, d: half.dot(away), kind });
      });
      return cell;
    });
  // Moving every seed to the middle of its piece makes the pieces more alike.
  for (let round = 0; round < rounds; round++)
    seeds = cells().map((cell, i) => (cell.length ? measure(cell).middle : seeds[i]!));
  return cells().flatMap((cell, i) => (cell.length ? [{ at: seeds[i]!, solid: cell }] : []));
}

/**
 * The shape of a solid, with worn edges as on KayKit's models. `worn` says how wide the edge between two sides is, and
 * `color` gives a color to every corner of a side. The sides in `hidden` are left out.
 */
export function shapeOfSolid<K>(
  solid: Solid<K>,
  worn: (a: K, b: K) => number,
  color: (kind: K, at: Vector3, out: Vector3) => Color,
  isHidden: (side: Side<K>) => boolean = () => false,
): BufferGeometry {
  const spots: Vector3[] = [];
  const spotOf = (p: Vector3) => {
    const known = spots.findIndex((q) => q.distanceToSquared(p) < (SAME * 3) ** 2);
    return known < 0 ? spots.push(p) - 1 : known;
  };
  const sides = solid
    .map((side) => {
      const ring = side.corners.map(spotOf);
      return { ...side, ring: ring.filter((spot, i) => spot !== ring[(i + 1) % ring.length]) };
    })
    .filter(({ ring }) => ring.length > 2);
  const edges = new Map<string, number>();
  sides.forEach(({ ring }, s) => ring.forEach((a, i) => edges.set(`${a} ${ring[(i + 1) % ring.length]}`, s)));
  const position: number[] = [];
  const normal: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  /** The corners of each side, moved in from its edges. By the number of the spot that they came from. */
  const inner = sides.map(({ ring, out, corners, kind }) => {
    const [u, v] = axes(out);
    const base = corners[0]!;
    const flat = ring.map((spot) => {
      const from = spots[spot]!.clone().sub(base);
      return new Vector2(from.dot(u), from.dot(v));
    });
    const n = ring.length;
    const middle = flat.reduce((sum, p) => sum.add(p), new Vector2()).divideScalar(n);
    const lines = flat.map((a, i) => {
      const along = flat[(i + 1) % n]!.clone().sub(a).normalize();
      const inward = new Vector2(-along.y, along.x);
      const s = edges.get(`${ring[(i + 1) % n]} ${ring[i]}`);
      const wide = s === undefined ? 0 : worn(kind, sides[s]!.kind);
      const room = middle.clone().sub(a).dot(inward);
      return { a: a.clone().addScaledVector(inward, Math.min(wide, room * 0.42)), along };
    });
    const at = new Map<number, number>();
    ring.forEach((spot, i) => {
      const [p, q] = [lines[(i + n - 1) % n]!, lines[i]!];
      const cross = p.along.cross(q.along);
      let point: Vector2;
      if (Math.abs(cross) > 0.05) {
        const k = q.a.clone().sub(p.a).cross(q.along) / cross;
        point = p.a.clone().addScaledVector(p.along, k);
      } else point = q.a.clone();
      // Two nearly parallel edges would throw it far out.
      if (point.distanceTo(flat[i]!) > flat[i]!.distanceTo(middle) * 0.8)
        point = flat[i]!.clone().lerp(middle, 0.4);
      const place = base.clone().addScaledVector(u, point.x).addScaledVector(v, point.y);
      at.set(spot, position.length / 3);
      position.push(...place.toArray());
      normal.push(...out.toArray());
      colors.push(...color(kind, place, out).toArray());
    });
    return at;
  });
  const hidden = sides.map(isHidden);
  const corner = (i: number) => new Vector3().fromArray(position, i * 3);
  const triangle = (a: number, b: number, c: number) => {
    if (a === b || b === c || c === a) return;
    // Edges that are not worn have no width.
    const from = corner(a);
    if (corner(b).sub(from).cross(corner(c).sub(from)).lengthSq() > 1e-10) index.push(a, b, c);
  };
  sides.forEach(({ ring }, s) => {
    const own = ring.map((spot) => inner[s]!.get(spot)!);
    if (!hidden[s]) for (let i = 2; i < own.length; i++) triangle(own[0]!, own[i - 1]!, own[i]!);
    // The worn edge to every next side, made once.
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length]!;
      const other = edges.get(`${b} ${a}`);
      if (other === undefined || other < s || (hidden[s] && hidden[other])) return;
      const [a1, b1] = [own[i]!, own[(i + 1) % ring.length]!];
      const [a2, b2] = [inner[other]!.get(a)!, inner[other]!.get(b)!];
      triangle(b1, a1, a2);
      triangle(b1, a2, b2);
    });
  });
  // Where three or more sides meet.
  spots.forEach((_, spot) => {
    const first = sides.findIndex(({ ring }) => ring.includes(spot));
    if (first < 0) return;
    const fan: number[] = [];
    let s: number | undefined = first;
    do {
      fan.push(inner[s]!.get(spot)!);
      const { ring }: { ring: number[] } = sides[s]!;
      const before = ring[(ring.indexOf(spot) + ring.length - 1) % ring.length]!;
      s = edges.get(`${spot} ${before}`);
    } while (s !== undefined && s !== first && fan.length < 12);
    if (s !== first) return;
    for (let i = 2; i < fan.length; i++) triangle(fan[0]!, fan[i - 1]!, fan[i]!);
  });
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  shape.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  shape.setAttribute('uv', new BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  shape.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  shape.setIndex(index);
  return shape;
}
