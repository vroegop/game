import { CELL, MAX_ROOM, roleOf, type PieceId, type PieceKind, type PieceRole } from '../data';
import type { Vec2 } from '../math';

/** A place on the building grid. Squares are 2 x 2 and named by their middle. */
export interface Spot extends Vec2 {
  /** Quarter turns. */
  turn: number;
  /** Two pieces with the same key would stand in the same place. */
  key: string;
}
export interface Placed extends Spot {
  id: PieceId;
}
export type Square = [x: number, z: number];
export interface Room {
  squares: Square[];
  key: string;
}

const HALF = CELL / 2;
const middle = (v: number) => Math.floor(v / CELL) * CELL + HALF;
const line = (v: number) => Math.round(v / CELL) * CELL;

/** How far from the middle of a wall something hangs. */
const HANGS = 0.26;
/** Trophies hang on the sides of walls that the camera sees: the ones that look along +z or +x. */
export function hungOn(wall: Spot): Spot {
  const { x, z, turn } = wall;
  return { x: x + (turn ? HANGS : 0), z: z + (turn ? 0 : HANGS), turn, key: `w${x},${z}` };
}

/** Snaps a loose position to where the piece would stand. */
export function snap(kind: PieceKind, x: number, z: number, turn: number): Spot {
  if (kind === 'seed') {
    x = Math.round(x * 2) / 2;
    z = Math.round(z * 2) / 2;
    return { x, z, turn: 0, key: `s${x},${z}` };
  }
  turn = ((turn % 4) + 4) % 4;
  if (kind === 'edge') {
    turn %= 2;
    x = turn ? line(x) : middle(x);
    z = turn ? middle(z) : line(z);
    return { x, z, turn, key: `e${x},${z}` };
  }
  if (kind === 'hung') {
    const alongX = Math.abs(z - line(z)) <= Math.abs(x - line(x));
    return hungOn(snap('edge', x, z, alongX ? 0 : 1));
  }
  if (kind === 'plan') {
    x = line(x);
    z = line(z);
    return { x, z, turn, key: `h${x},${z}` };
  }
  x = middle(x);
  z = middle(z);
  return { x, z, turn, key: `${kind === 'floor' ? 'f' : 'o'}${x},${z}` };
}

function ends(p: Spot): [Vec2, Vec2] {
  return p.turn % 2
    ? [
        { x: p.x, z: p.z - HALF },
        { x: p.x, z: p.z + HALF },
      ]
    : [
        { x: p.x - HALF, z: p.z },
        { x: p.x + HALF, z: p.z },
      ];
}
const touches = (a: Spot, b: Spot) => ends(a).some((p) => ends(b).some((q) => p.x === q.x && p.z === q.z));

/** Turning a wall swings it round one of its ends, preferably one that joins other walls. */
export function swing(at: Spot, walls: readonly Spot[]): Spot {
  const turn = (at.turn + 1) % 2;
  const taken = new Set(walls.map((w) => w.key));
  const score = (o: Spot) => (taken.has(o.key) ? -9 : 0) + walls.filter((w) => touches(w, o)).length;
  const options = [
    snap('edge', at.x + HALF, at.z + HALF, turn),
    snap('edge', at.x + HALF, at.z - HALF, turn),
    snap('edge', at.x - HALF, at.z + HALF, turn),
    snap('edge', at.x - HALF, at.z - HALF, turn),
  ];
  return options.reduce((best, o) => (score(o) > score(best) ? o : best));
}

const AROUND: Square[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 1],
  [-1, -1],
];

/** Where the next piece most likely goes: straight on for walls, beside the last one for the rest. */
export function follow(kind: PieceKind, at: Spot, last: Spot | null, taken: ReadonlySet<string>): Spot {
  if (kind === 'edge') {
    const [dx, dz] = at.turn ? [0, CELL] : [CELL, 0];
    const back = last?.turn === at.turn && (last.x - at.x) * dx + (last.z - at.z) * dz > 0;
    for (const way of back ? [-1, 1] : [1, -1]) {
      const spot = snap(kind, at.x + dx * way, at.z + dz * way, at.turn);
      if (!taken.has(spot.key)) return spot;
    }
    return at;
  }
  for (const [dx, dz] of AROUND) {
    const spot = snap(kind, at.x + dx * CELL, at.z + dz * CELL, at.turn);
    if (!taken.has(spot.key)) return spot;
  }
  return at;
}

/** All closed rooms: squares with walls or doorways all round, and at least one doorway. */
export function findRooms(pieces: readonly Placed[]): Room[] {
  const edges = new Map<string, PieceRole>();
  const beside: Square[] = [];
  for (const { id, x, z } of pieces) {
    const role = roleOf(id);
    if (role !== 'wall' && role !== 'door') continue;
    edges.set(`${x},${z}`, role);
    // The middle of a wall along x has an odd x, because squares are centred on odd numbers.
    if (x % 2) beside.push([x, z - HALF], [x, z + HALF]);
    else beside.push([x - HALF, z], [x + HALF, z]);
  }
  if (edges.size < 4) return [];

  const seen = new Set<string>();
  const rooms: Room[] = [];
  for (const start of beside) {
    if (seen.has(start.join())) continue;
    const squares: Square[] = [];
    const mine = new Set([start.join()]);
    const todo = [start];
    let doors = 0;
    while (todo.length && squares.length <= MAX_ROOM) {
      const [x, z] = todo.pop()!;
      squares.push([x, z]);
      for (const [dx, dz] of AROUND.slice(0, 4)) {
        const edge = edges.get(`${x + dx * HALF},${z + dz * HALF}`);
        if (edge) {
          if (edge === 'door') doors += 1;
          continue;
        }
        const next: Square = [x + dx * CELL, z + dz * CELL];
        if (mine.has(next.join())) continue;
        mine.add(next.join());
        todo.push(next);
      }
    }
    for (const key of mine) seen.add(key);
    if (squares.length > MAX_ROOM || !doors) continue;
    rooms.push({ squares, key: squares.map(String).sort().join(';') });
  }
  return rooms;
}

export const inRoom = (room: Room, p: Vec2) =>
  room.squares.some(([x, z]) => x === middle(p.x) && z === middle(p.z));

/** Half the thickness of a wall, and half the opening of a doorway. */
export const WALL_GAP = 0.18;
export const DOOR_HALF = 0.55;

/** Keeps a round body out of walls. Doorways leave a gap in the middle. */
export function blockWalls(p: Vec2, radius: number, walls: readonly Placed[]): void {
  const reach = radius + WALL_GAP;
  for (const w of walls) {
    const along = w.turn ? p.z - w.z : p.x - w.x;
    const off = w.turn ? p.x - w.x : p.z - w.z;
    if (Math.abs(along) > HALF + radius * 0.6 || Math.abs(off) > reach) continue;
    if (roleOf(w.id) === 'door' && Math.abs(along) < DOOR_HALF) continue;
    const side = off < 0 ? -reach : reach;
    if (w.turn) p.x = w.x + side;
    else p.z = w.z + side;
  }
}
