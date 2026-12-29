import { describe, expect, it } from 'vitest';
import { pieceInfo, type PieceId } from '../data';
import { findRooms, snap, type Placed } from './grid';
import { spoilsHouse, stateOf } from './houses';

const at = (id: PieceId, x: number, z: number, turn = 0): Placed => ({
  id,
  ...snap(pieceInfo(id).kind, x, z, turn),
});
/** Squares at 1 and 3 across, and down to `depth`. The doorway is at the bottom, on the right. */
const shell = (depth: number): Placed[] => [
  at('wall', 1, 0),
  at('wall', 3, 0),
  at('wall', 1, depth * 2),
  at('door', 3, depth * 2),
  ...Array.from({ length: depth }, (_, i) => [
    at('wall', 0, i * 2 + 1, 1),
    at('wall', 4, i * 2 + 1, 1),
  ]).flat(),
];
const state = (pieces: Placed[]) => stateOf(findRooms(pieces)[0]!, pieces);
const spoils = (added: Placed, pieces: Placed[]) => spoilsHouse(added, pieces, findRooms(pieces));

describe('a house', () => {
  it('has four squares and a bed that can be reached', () => {
    expect(state(shell(1))).toBe('small');
    expect(state(shell(2))).toBe('empty');
    expect(state([...shell(2), at('bed', 1, 1)])).toBe('house');
    // The bed stands in the corner, with furniture on both squares beside it.
    expect(state([...shell(2), at('bed', 1, 1), at('table', 3, 1), at('barrel', 1, 3)])).toBe('blocked');
    // Slim things leave room to pass.
    expect(state([...shell(2), at('bed', 1, 1), at('table', 3, 1), at('light', 1, 3)])).toBe('house');
    // Nobody climbs over the bed to get in.
    expect(state([...shell(2), at('bed', 3, 3)])).toBe('blocked');
  });
  it('refuses what would spoil it', () => {
    const home = [...shell(2), at('bed', 1, 1)];
    expect(spoils(at('bed', 3, 1), home)).toMatch(/One bed/);
    expect(spoils(at('table', 3, 3), home)).toMatch(/way/);
    expect(spoils(at('table', 3, 1), home)).toBe('');
    expect(spoils(at('barrel', 1, 3), [...home, at('table', 3, 1)])).toMatch(/way/);
    expect(spoils(at('fence', 3, 2), [...home, at('table', 1, 3)])).toMatch(/way/);
    expect(spoils(at('table', 9, 9), home)).toBe('');
    expect(spoils(at('bed', 1, 1), shell(1))).toMatch(/small/);
    expect(spoils(at('bed', 3, 3), shell(2))).toMatch(/doorway/);
  });
});
