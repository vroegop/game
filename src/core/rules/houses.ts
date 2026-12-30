import { CELL, MIN_HOUSE, pieceInfo, pieceRadius, roleOf, type PieceRole, type StyleId } from '../data';
import { inRoom, type Placed, type Room, type Square } from './grid';

/** What a closed room is to someone who wants to live in it. */
export type RoomState = 'small' | 'empty' | 'blocked' | 'house';

const HALF = CELL / 2;
const SIDES: readonly Square[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

/** Whether someone can walk from a doorway to a bed, over squares without furniture. */
export function reachesBed(room: Room, pieces: readonly Placed[], bed: Placed): boolean {
  const edges = new Map<string, PieceRole | 'fence'>();
  const taken = new Set<string>();
  for (const p of pieces) {
    const { kind } = pieceInfo(p.id);
    if (kind === 'edge') edges.set(`${p.x},${p.z}`, roleOf(p.id) ?? 'fence');
    if (kind === 'thing' && pieceRadius(p.id) > CELL / 4) taken.add(`${p.x},${p.z}`);
  }
  const inside = new Set(room.squares.map(String));
  const goal = `${bed.x},${bed.z}`;
  taken.delete(goal);
  const edgeAt = ([x, z]: Square, [dx, dz]: Square) => edges.get(`${x + dx * HALF},${z + dz * HALF}`);
  const beyond = ([x, z]: Square, [dx, dz]: Square): Square => [x + dx * CELL, z + dz * CELL];

  const todo = room.squares.filter(
    (square) =>
      String(square) !== goal &&
      !taken.has(String(square)) &&
      SIDES.some((side) => edgeAt(square, side) === 'door' && !inside.has(String(beyond(square, side)))),
  );
  const seen = new Set(todo.map(String));
  for (let square = todo.pop(); square; square = todo.pop())
    for (const side of SIDES) {
      const edge = edgeAt(square, side);
      if (edge && edge !== 'door') continue;
      const next = beyond(square, side);
      const key = String(next);
      if (key === goal) return true;
      if (!inside.has(key) || taken.has(key) || seen.has(key)) continue;
      seen.add(key);
      todo.push(next);
    }
  return false;
}

export function stateOf(room: Room, pieces: readonly Placed[]): RoomState {
  if (room.squares.length < MIN_HOUSE) return 'small';
  const bed = pieces.find((p) => p.id === 'bed' && inRoom(room, p));
  if (!bed) return 'empty';
  return reachesBed(room, pieces, bed) ? 'house' : 'blocked';
}

/** Why something would spoil a house, or an empty string. `pieces` are the others that stand there. */
export function spoilsHouse(added: Placed, pieces: readonly Placed[], rooms: readonly Room[]): string {
  const { kind } = pieceInfo(added.id);
  if (kind === 'floor' || kind === 'seed') return '';
  const [dx, dz] = added.turn % 2 ? [HALF, 0] : [0, HALF];
  const around =
    kind === 'edge'
      ? [
          { x: added.x + dx, z: added.z + dz },
          { x: added.x - dx, z: added.z - dz },
        ]
      : [added];
  const room = rooms.find((r) => around.every((at) => inRoom(r, at)));
  if (!room) return '';
  const bed = pieces.find((p) => p.id === 'bed' && inRoom(room, p));
  if (added.id === 'bed') {
    if (room.squares.length < MIN_HOUSE) return 'This room is too small';
    if (bed) return 'One bed for each house';
    return reachesBed(room, [...pieces, added], added) ? '' : 'No way in from the doorway';
  }
  if (!bed || !reachesBed(room, pieces, bed)) return '';
  return reachesBed(room, [...pieces, added], bed) ? '' : 'Keep a way to the bed';
}

/** What most of the walls around a room are made of. The roof follows it. */
export function styleOf(room: Room, pieces: readonly Placed[]): StyleId {
  const at = new Map(pieces.map((p) => [p.key, p.id]));
  const inside = new Set(room.squares.map(String));
  const count = new Map<StyleId, number>();
  for (const [x, z] of room.squares)
    for (const [dx, dz] of SIDES) {
      if (inside.has(`${x + dx * CELL},${z + dz * CELL}`)) continue;
      const id = at.get(`e${x + (dx * CELL) / 2},${z + (dz * CELL) / 2}`);
      const style = id && pieceInfo(id).style;
      if (style) count.set(style, (count.get(style) ?? 0) + 1);
    }
  let most: StyleId = 'timber';
  for (const [style, n] of count) if (n > (count.get(most) ?? 0)) most = style;
  return most;
}
