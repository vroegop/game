import type { Goods } from './goods';

/** Side of a building square. */
export const CELL = 2;
/** Largest closed room, in squares. */
export const MAX_ROOM = 24;
/** Smallest room that someone can live in, in squares. */
export const MIN_HOUSE = 4;

/**
 * edge: along the side of a square. floor: lies in a square. thing: stands in a square.
 * seed: goes anywhere. plan: a whole house, around a corner of four squares.
 */
export type PieceKind = 'edge' | 'floor' | 'thing' | 'seed' | 'plan';
interface Piece {
  name: string;
  kind: PieceKind;
  cost: Goods;
  /** Furniture does nothing but this. Only the first of each kind in a house counts. */
  comfort?: number;
  note: string;
}

/** The order is the order in the build menu. */
export const PIECES = {
  house: {
    name: 'House',
    kind: 'plan',
    cost: { wood: 16 },
    note: 'Choose a place first, then bring the wood',
  },
  chest: {
    name: 'Chest',
    kind: 'thing',
    cost: { wood: 8 },
    note: 'One for each campfire. All open the same storage',
  },
  furnace: { name: 'Furnace', kind: 'thing', cost: { stone: 4 }, note: 'Melts ore into bars' },
  anvil: { name: 'Anvil', kind: 'thing', cost: { stone: 4, wood: 2 }, note: 'Forges tools' },
  wall: { name: 'Wall', kind: 'edge', cost: { wood: 2 }, note: 'Closed rooms get a roof' },
  door: { name: 'Doorway', kind: 'edge', cost: { wood: 2 }, note: 'A room needs one' },
  bed: { name: 'Bed', kind: 'thing', cost: { wood: 6 }, note: 'Makes a room a house. The first is yours' },
  campfire: {
    name: 'Campfire',
    kind: 'thing',
    cost: { wood: 4, stone: 4 },
    note: 'Start a new camp. A house with your bed comes first',
  },
  floor: { name: 'Floor', kind: 'floor', cost: { wood: 1 }, note: 'Looks good under a roof' },
  seed: { name: 'Seed', kind: 'seed', cost: {}, note: 'Grows into a tree' },
  fence: { name: 'Fence', kind: 'edge', cost: { wood: 1 }, note: 'Keeps things tidy' },
  light: {
    name: 'Lantern',
    kind: 'thing',
    cost: { wood: 2, stone: 1 },
    comfort: 1,
    note: 'Glows at night. Cosy inside',
  },
  stool: { name: 'Stool', kind: 'thing', cost: { wood: 2 }, comfort: 1, note: 'A place to sit down' },
  table: { name: 'Table', kind: 'thing', cost: { wood: 3 }, comfort: 1, note: 'Every house needs one' },
  barrel: { name: 'Barrel', kind: 'thing', cost: { wood: 3 }, comfort: 1, note: 'Smells of apples' },
  rug: { name: 'Rug', kind: 'thing', cost: { wood: 5 }, comfort: 1, note: 'Soft, and you can walk on it' },
  plant: {
    name: 'Cactus',
    kind: 'thing',
    cost: { wood: 1, stone: 5 },
    comfort: 1,
    note: 'Never asks for water',
  },
  bookcase: { name: 'Bookcase', kind: 'thing', cost: { wood: 10 }, comfort: 1, note: 'For long evenings' },
  armchair: { name: 'Armchair', kind: 'thing', cost: { wood: 12 }, comfort: 1, note: 'The best seat' },
  banner: {
    name: 'Banner',
    kind: 'thing',
    cost: { wood: 2, bar: 1 },
    comfort: 2,
    note: 'Your own colors',
  },
  cabinet: {
    name: 'Cabinet',
    kind: 'thing',
    cost: { wood: 8, bar: 2 },
    comfort: 2,
    note: 'With copper knobs',
  },
  keg: { name: 'Keg', kind: 'thing', cost: { wood: 8, ironbar: 1 }, comfort: 2, note: 'Held by iron hoops' },
  dinner: {
    name: 'Laid table',
    kind: 'thing',
    cost: { wood: 10, ironbar: 2 },
    comfort: 2,
    note: 'Ready for guests',
  },
} satisfies Record<string, Piece>;
export type PieceId = keyof typeof PIECES;
export const PIECE_IDS = Object.keys(PIECES) as PieceId[];
export const pieceInfo = (id: PieceId): Piece => PIECES[id];

/** Everything that only makes a house more comfortable. */
export const FURNITURE = PIECE_IDS.filter((id) => pieceInfo(id).comfort);
export const comfortOf = (kinds: readonly PieceId[]) =>
  kinds.reduce((sum, id) => sum + (pieceInfo(id).comfort ?? 0), 0);

const SLIM: readonly PieceId[] = ['light', 'banner', 'stool', 'plant'];
/** Slim things leave more room to walk past, and a rug does not stand in the way at all. */
export const pieceRadius = (id: PieceId) => (id === 'rug' ? 0 : SLIM.includes(id) ? 0.35 : 0.78);

/** What can be built at a campfire before the player has a house with a bed there. */
export const HOUSE_PIECES: readonly PieceId[] = ['house', 'wall', 'door', 'bed', 'floor'];
export const CAMPFIRE = {
  /** How far from a new campfire the player can build. */
  radius: 14,
  /** Every item makes that a little more. */
  perItem: 0.3,
  /** Something older that stands just outside still belongs to the camp. */
  joins: 2,
  /** Paces between the ground of one camp and the fire of the next. */
  apart: 8,
};

export const GATE = { x: 7, z: -7, cost: { wood: 6, stone: 4 } satisfies Goods };
