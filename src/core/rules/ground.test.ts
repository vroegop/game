import { describe, expect, it } from 'vitest';
import type { PieceId } from '../data';
import type { Vec2 } from '../math';
import { blockWalls, findRooms, follow, inRoom, snap, swing, type Placed } from './grid';
import { Near } from './near';
import { findPath, Ground, type Circle } from './path';

const standing = (circles: Circle[]) => {
  const near = new Near(circles);
  return (p: Vec2, reach: number) => near.around(p, reach);
};

const piece = (id: PieceId, x: number, z: number, turn = 0): Placed => ({ id, ...snap('edge', x, z, turn) });
/** Two by two squares from 0,0 to 4,4, with an opening at 3,4. */
const room = (opening: PieceId): Placed[] => [
  piece('wall', 1, 0),
  piece('wall', 3, 0),
  piece('wall', 1, 4),
  piece(opening, 3, 4),
  piece('wall', 0, 1, 1),
  piece('wall', 0, 3, 1),
  piece('wall', 4, 1, 1),
  piece('wall', 4, 3, 1),
];

describe('rooms', () => {
  it('need walls all round and a doorway', () => {
    expect(findRooms(room('door'))).toHaveLength(1);
    expect(findRooms(room('wall'))).toHaveLength(0);
    expect(findRooms(room('door').slice(1))).toHaveLength(0);
    const [found] = findRooms(room('door'));
    expect(found!.squares).toHaveLength(4);
    expect(inRoom(found!, { x: 1.2, z: 3.9 })).toBe(true);
    expect(inRoom(found!, { x: 5, z: 1 })).toBe(false);
  });
  it('work on every side of the island', () => {
    const moved = room('door').map((p) => ({ ...p, x: p.x - 10, z: p.z - 10 }));
    expect(findRooms(moved)).toHaveLength(1);
  });
});

describe('placing', () => {
  it('turns a wall round a corner it shares, and continues a row of walls', () => {
    const walls = room('door');
    const turned = swing(walls[0]!, walls);
    expect(turned.turn).toBe(1);
    const keys = new Set(walls.map((w) => w.key));
    expect(keys.has(follow('edge', walls[0]!, null, keys).key)).toBe(false);
    const next = follow('edge', snap('edge', 1, 10, 0), null, new Set());
    expect(next).toMatchObject({ x: 3, z: 10, turn: 0 });
    // Someone who builds to the left keeps going left.
    expect(follow('edge', snap('edge', 1, 10, 0), next, new Set())).toMatchObject({ x: -1, z: 10 });
  });
});

describe('paths', () => {
  const RADIUS = 0.28;
  /** Walks the path while walls push back, as in the game, and returns where that ends. */
  const walk = (from: Vec2, path: Vec2[] | null, walls: Placed[]) => {
    const p = { ...from };
    for (const next of path ?? [])
      for (let i = 0; i < 4000; i++) {
        const d = Math.hypot(next.x - p.x, next.z - p.z);
        if (d < 0.06) break;
        p.x += ((next.x - p.x) / d) * Math.min(d, 0.04);
        p.z += ((next.z - p.z) / d) * Math.min(d, 0.04);
        blockWalls(p, RADIUS, walls);
      }
    return p;
  };
  const bed: Circle = { x: 1, z: 1, r: 0.78, soft: true };

  it.each([
    ['out of a house', { x: 1, z: 2.6 }, { x: 2, z: -6 }],
    ['into a house', { x: -5, z: 1 }, { x: 1, z: 2.6 }],
  ])('leads %s through the doorway', (_, from, to) => {
    const walls = room('door');
    const end = walk(from, findPath(new Ground(RADIUS, standing([bed]), walls), from, to), walls);
    expect(Math.hypot(end.x - to.x, end.z - to.z)).toBeLessThan(0.1);
  });
  it('squeezes past a bed right behind the door', () => {
    const ground = new Ground(RADIUS, standing([{ x: 3, z: 3, r: 0.78, soft: true }]), room('door'));
    expect(findPath(ground, { x: 1, z: 1 }, { x: 3, z: 8 })).not.toBeNull();
  });
  it('knows when there is no way', () => {
    const ground = new Ground(RADIUS, standing([]), room('wall'));
    expect(findPath(ground, { x: 1, z: 1 }, { x: 3, z: 8 }, 5000)).toBeNull();
  });
  it('goes round a row of trees, and finds a free place between them', () => {
    const trees = Array.from({ length: 9 }, (_, i) => ({ x: 0, z: i - 4, r: 0.5 }));
    const ground = new Ground(0.3, standing(trees), []);
    expect(findPath(ground, { x: -3, z: 0 }, { x: 3, z: 0 })!.length).toBeGreaterThanOrEqual(3);
    expect(Math.abs(ground.freeSpot({ x: 0, z: 0 })!.x)).toBeGreaterThan(0.5);
  });
  it('lets someone step out of something that was built around them', () => {
    const ground = new Ground(RADIUS, standing([{ x: 0, z: 0, r: 0.8 }]), []);
    expect(findPath(ground, { x: 0, z: 0 }, { x: 4, z: 0 })).not.toBeNull();
  });
});
