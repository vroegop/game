import { CELL } from '../data';
import type { Vec2 } from '../math';
import { snap, type Square } from './grid';

/** The ground of animals: squares around their home, with a fence and one gate. */
export interface PenState {
  /** Without the square of the home itself, which is always a part of it. */
  squares: Square[];
  /** The side of a square where the gate is, by the name that a wall would have there. */
  gate: string;
}
/** One piece of fence, between a square of the pen and the world. */
export interface Fence extends Vec2 {
  turn: number;
  key: string;
  isGate: boolean;
  /** From the pen to the world. */
  out: Vec2;
}

const HALF = CELL / 2;
export const SIDES: readonly Vec2[] = [
  { x: 1, z: 0 },
  { x: 0, z: 1 },
  { x: -1, z: 0 },
  { x: 0, z: -1 },
];
export const squareOf = ({ x, z }: Vec2): Square => [
  Math.floor(x / CELL) * CELL + HALF,
  Math.floor(z / CELL) * CELL + HALF,
];
const nextTo = ([x, z]: Square, side: Vec2): Square => [x + side.x * CELL, z + side.z * CELL];
export const middleOf = ([x, z]: Square): Vec2 => ({ x, z });

/** The ground of a pen, with the questions that walkers and builders have about it. */
export class Pen {
  /** The home first. */
  readonly squares: readonly Square[];
  readonly fences: readonly Fence[];
  private readonly taken: ReadonlySet<string>;

  constructor(home: Vec2, { squares, gate }: PenState) {
    this.squares = [squareOf(home), ...squares];
    this.taken = new Set(this.squares.map(String));
    this.fences = this.squares.flatMap((square) =>
      SIDES.filter((side) => !this.has(nextTo(square, side))).map((out) => {
        const spot = snap('edge', square[0] + out.x * HALF, square[1] + out.z * HALF, out.x ? 1 : 0);
        return { x: spot.x, z: spot.z, turn: spot.turn, key: spot.key, isGate: spot.key === gate, out };
      }),
    );
  }

  get gate(): Fence | null {
    return this.fences.find(({ isGate }) => isGate) ?? null;
  }
  has(square: Square): boolean {
    return this.taken.has(String(square));
  }
  covers(at: Vec2): boolean {
    return this.has(squareOf(at));
  }
  /** Squares beside the pen, where it could go on. */
  get beside(): Square[] {
    const all = this.squares.flatMap((square) => SIDES.map((side) => nextTo(square, side)));
    return [...new Map(all.filter((square) => !this.has(square)).map((s) => [String(s), s])).values()];
  }
  /** Whether everything still hangs together without one square. */
  holdsWithout(square: Square): boolean {
    const left = this.squares.filter((one) => String(one) !== String(square));
    return connected(left).length === left.length;
  }
  /** Whether somebody round stands inside, clear of the fence. */
  fits(p: Vec2, radius: number): boolean {
    const at = { x: p.x, z: p.z };
    this.keepIn(at, radius);
    return this.covers(p) && Math.abs(at.x - p.x) + Math.abs(at.z - p.z) < 1e-6;
  }
  /** Whether somebody can go straight on without leaving. */
  clear(from: Vec2, to: Vec2, radius: number): boolean {
    const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.3) || 1;
    for (let i = 1; i <= steps; i++) {
      const k = i / steps;
      if (!this.fits({ x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k }, radius))
        return false;
    }
    return true;
  }
  /** Back to the inside of the fence. */
  keepIn(p: Vec2, radius: number): void {
    if (!this.covers(p)) Object.assign(p, this.closest(p));
    const square = squareOf(p);
    const most = HALF - radius;
    const [dx, dz] = [p.x - square[0], p.z - square[1]];
    const sideX = { x: Math.sign(dx), z: 0 };
    const sideZ = { x: 0, z: Math.sign(dz) };
    const [beyondX, beyondZ] = [Math.abs(dx) > most, Math.abs(dz) > most];
    if (beyondX && !this.has(nextTo(square, sideX))) p.x = square[0] + sideX.x * most;
    if (beyondZ && !this.has(nextTo(square, sideZ))) p.z = square[1] + sideZ.z * most;
    // Where the fence comes towards the inside, its post is in the way.
    if (!beyondX || !beyondZ || p.x !== square[0] + dx || p.z !== square[1] + dz) return;
    if (this.has([square[0] + sideX.x * CELL, square[1] + sideZ.z * CELL])) return;
    if (Math.abs(dx) < Math.abs(dz)) p.x = square[0] + sideX.x * most;
    else p.z = square[1] + sideZ.z * most;
  }
  /** The closest point on any of its squares. */
  private closest(p: Vec2): Vec2 {
    const inside = HALF - 0.01;
    let best: Vec2 = middleOf(this.squares[0]!);
    let least = Infinity;
    for (const [x, z] of this.squares) {
      const at = {
        x: Math.min(x + inside, Math.max(x - inside, p.x)),
        z: Math.min(z + inside, Math.max(z - inside, p.z)),
      };
      const off = Math.hypot(at.x - p.x, at.z - p.z);
      if (off < least) [best, least] = [at, off];
    }
    return best;
  }
}

/** The squares that can be reached from the first one. */
export function connected(squares: readonly Square[]): Square[] {
  const open = new Map(squares.map((square) => [String(square), square]));
  const found: Square[] = [];
  const todo = squares.slice(0, 1);
  open.delete(String(squares[0]));
  while (todo.length) {
    const square = todo.pop()!;
    found.push(square);
    for (const side of SIDES) {
      const key = String(nextTo(square, side));
      const next = open.get(key);
      if (!next) continue;
      open.delete(key);
      todo.push(next);
    }
  }
  return found;
}
