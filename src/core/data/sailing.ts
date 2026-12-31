import type { RockKind } from './gathering';
import type { Goods } from './goods';

/** The dock can be paid for in parts. */
export const DOCK_COST: Goods = { wood: 40, stone: 20, bar: 6 };
interface BoatInfo {
  name: string;
  cost: Goods;
  /** Paces per second. */
  speed: number;
  /** Pieces that fit on board. */
  hold: number;
  /** What makes it better, one after the other. */
  upgrades: readonly BoatUpgrade[];
  /** What it takes to repair it after a storm. */
  mend: Goods;
  /** Radians per second with the rudder hard over, at speed. */
  turn: number;
  /** Paces from the closest coast. Further out needs a better boat. */
  reach: number;
  /** Paces from the coast where it can still float. */
  draught: number;
  /** From the middle of the dock to the middle of the boat beside it. */
  berth: number;
  /** Height of the deck, seen from the ground. */
  deck: number;
}
interface BoatUpgrade {
  name: string;
  cost: Goods;
  /** On top of what it had. */
  speed: number;
  hold: number;
}
/**
 * Every boat takes the place of the one before it. A new one is always a little faster and larger than the old one
 * with every upgrade, and has one more upgrade itself.
 */
export const BOATS = {
  raft: {
    name: 'Raft',
    cost: { wood: 20, stone: 10 },
    speed: 3.4,
    hold: 20,
    upgrades: [
      { name: 'A larger sail', cost: { oak: 20, bar: 8 }, speed: 0.2, hold: 8 },
      { name: 'A deck of planks', cost: { oak: 30, bronzebar: 8, nails: 16 }, speed: 0.2, hold: 8 },
    ],
    mend: { wood: 12 },
    turn: 1.05,
    reach: 52,
    draught: 1.9,
    berth: 2.75,
    deck: -0.14,
  },
  sailboat: {
    name: 'Sailboat',
    cost: { willow: 40, ironbar: 12, nails: 24 },
    speed: 4.2,
    hold: 42,
    upgrades: [
      { name: 'A deeper hold', cost: { oak: 50, bronzebar: 12 }, speed: 0.3, hold: 12 },
      { name: 'A copper hull', cost: { willow: 30, bar: 40, nails: 24 }, speed: 0.3, hold: 12 },
      { name: 'Masts of blossom wood', cost: { blossom: 30, ironbar: 16 }, speed: 0.3, hold: 12 },
    ],
    mend: { wood: 24, bar: 4 },
    turn: 0.9,
    reach: Infinity,
    draught: 2.4,
    berth: 3.5,
    deck: 0.3,
  },
  brig: {
    name: 'Brig',
    cost: { amberwood: 60, ironbar: 30, steelbar: 12, nails: 60 },
    speed: 5.5,
    hold: 84,
    upgrades: [
      { name: 'Iron ribs', cost: { oak: 80, ironbar: 30, nails: 40 }, speed: 0.3, hold: 14 },
      { name: 'Sails from the south', cost: { blossom: 60, goldbar: 16 }, speed: 0.3, hold: 14 },
      { name: 'An ice breaker', cost: { steelbar: 30, crystal: 30 }, speed: 0.3, hold: 14 },
      { name: 'A golden figurehead', cost: { goldbar: 40, crystal: 40 }, speed: 0.3, hold: 14 },
    ],
    mend: { wood: 40, ironbar: 6 },
    turn: 0.75,
    reach: Infinity,
    draught: 2.8,
    berth: 4.4,
    deck: 0.42,
  },
} as const satisfies Record<string, BoatInfo>;
export type BoatId = keyof typeof BOATS;
export const BOAT_IDS = Object.keys(BOATS) as BoatId[];
export const boatInfo = (id: BoatId): BoatInfo => BOATS[id];
/** How fast a boat is and how much it holds, after so many upgrades. */
export function boatWith(id: BoatId, level: number): { speed: number; hold: number } {
  const { speed, hold, upgrades } = boatInfo(id);
  const done = upgrades.slice(0, level);
  return {
    speed: done.reduce((sum, upgrade) => sum + upgrade.speed, speed),
    hold: done.reduce((sum, upgrade) => sum + upgrade.hold, hold),
  };
}

interface HarborInfo {
  name: string;
  /** What it took to build. */
  cost: Goods;
  /** How likely a storm damages a boat at the dock, 0 to 1. */
  damage: number;
}
/** The dock, and the breakwater in front of it that grows with every step. */
export const HARBOR: readonly HarborInfo[] = [
  { name: 'An open dock', cost: {}, damage: 0.6 },
  { name: 'A breakwater', cost: { stone: 40, wood: 20 }, damage: 0.4 },
  { name: 'A longer breakwater', cost: { stone: 80, bronzebar: 12 }, damage: 0.2 },
  { name: 'A sea wall', cost: { stone: 160, ironbar: 24 }, damage: 0.05 },
];
export const STORM = {
  /** How likely a boat is damaged that lies at any other shore. */
  damage: 0.75,
  /** How fast a damaged boat still is. It always brings the player home. */
  pace: 0.5,
} as const;

interface IsletInfo {
  name: string;
  /** The middle. */
  at: readonly [x: number, z: number];
  radius: number;
  seed: number;
  trees: number;
  rocks: Partial<Record<RockKind, number>>;
  /** One large rock of this kind. */
  vein: RockKind;
}
/** Small islands around Homestead Isle. A mined out one has new rocks after a night. */
export const ISLETS = {
  copper: {
    name: 'Copper Rock',
    at: [-82, 80],
    radius: 15,
    seed: 2.1,
    trees: 5,
    rocks: { ore: 7, stone: 3 },
    vein: 'ore',
  },
  pine: {
    name: 'Pine Islet',
    at: [4, 124],
    radius: 17,
    seed: 4.7,
    trees: 22,
    rocks: { stone: 6 },
    vein: 'stone',
  },
  gull: {
    name: 'Gull Islet',
    at: [-126, -8],
    radius: 14,
    seed: 0.6,
    trees: 6,
    rocks: { stone: 3, ore: 3, tin: 3 },
    vein: 'ore',
  },
  iron: {
    name: 'Iron Tooth',
    at: [-112, -102],
    radius: 16,
    seed: 3.3,
    trees: 3,
    rocks: { iron: 8, stone: 3 },
    vein: 'iron',
  },
} as const satisfies Record<string, IsletInfo>;
export type IsletId = keyof typeof ISLETS;
export const ISLET_IDS = Object.keys(ISLETS) as IsletId[];
export const isletInfo = (id: IsletId): IsletInfo => ISLETS[id];

/** An outline of land or of a lake. */
export interface Lobe {
  /** The middle. */
  at: readonly [x: number, z: number];
  radius: number;
  seed: number;
}
/**
 * What Homestead Isle grew by, to the north and east. Trees, rocks and saves count on these numbers, so new land
 * needs a list of its own, as this one got.
 */
export const HOME_LOBES: readonly Lobe[] = [
  { at: [250, -300], radius: 135, seed: 0.9 },
  { at: [475, -175], radius: 285, seed: 2.6 },
  { at: [330, -520], radius: 245, seed: 4.1 },
  { at: [690, -450], radius: 260, seed: 5.5 },
  { at: [790, -150], radius: 205, seed: 3.2 },
];
export const HOME_LAKES: readonly Lobe[] = [
  { at: [400, -205], radius: 34, seed: 1.1 },
  { at: [500, -120], radius: 44, seed: 3.7 },
  { at: [560, -225], radius: 27, seed: 5.2 },
  { at: [290, -560], radius: 25, seed: 2.4 },
  { at: [800, -160], radius: 24, seed: 0.4 },
];

/** `at` and `radius` are those of the part that boats from home reach first. It was the whole island once. */
interface IsleInfo extends Lobe {
  name: string;
  /** What it grew by, away from Homestead Isle. */
  lobes: readonly Lobe[];
  /** The fire near the shore that boats from home reach first. */
  fire: readonly [x: number, z: number];
}
/** Large islands far out. They are land to live on: nothing here is renewed, and everything built stays. */
export const ISLES = {
  golden: {
    name: 'The Golden Coast',
    at: [-165, 290],
    radius: 88,
    seed: 5.2,
    fire: [-139, 238],
    lobes: [
      { at: [-300, 430], radius: 215, seed: 2.2 },
      { at: [-190, 560], radius: 175, seed: 4.6 },
    ],
  },
  frost: {
    name: 'Frostfell',
    at: [-270, -285],
    radius: 94,
    seed: 1.9,
    fire: [-230, -243],
    lobes: [
      { at: [-405, -400], radius: 200, seed: 0.7 },
      { at: [-255, -525], radius: 168, seed: 3.4 },
      { at: [-520, -560], radius: 130, seed: 5.9 },
    ],
  },
  blossom: {
    name: 'Blossom Isle',
    at: [300, 300],
    radius: 82,
    seed: 3.8,
    fire: [263, 263],
    lobes: [
      { at: [415, 475], radius: 186, seed: 1.3 },
      { at: [262, 568], radius: 163, seed: 4.9 },
    ],
  },
} as const satisfies Record<string, IsleInfo>;
export type IsleId = keyof typeof ISLES;
export const ISLE_IDS = Object.keys(ISLES) as IsleId[];
export const isleInfo = (id: IsleId): IsleInfo => ISLES[id];

/** Land across the water. */
export type OuterId = IsletId | IsleId;
export const OUTER_IDS: readonly OuterId[] = [...ISLET_IDS, ...ISLE_IDS];
export const isIslet = (id: OuterId): id is IsletId => id in ISLETS;
export const outerName = (id: OuterId): string => (isIslet(id) ? isletInfo(id) : isleInfo(id)).name;

/** The part of the sea that can be explored, in paces. The map clears up in squares of `cell`. */
export const WORLD = { x: -722, z: -798, size: 1760, cell: 8 } as const;

/** The wind at sea. Angles are in radians. */
export const WIND = {
  /** Seconds between two turns, and how far it turns. */
  every: 30,
  turns: [0.5, 1.3],
  /** How quickly it turns, per second. */
  settles: 0.7,
  /** No boat sails closer to where the wind comes from than this: about 40 degrees. */
  closest: 0.7,
  /** Part of its speed that a boat gets: as close to the wind as it can, and along with it. */
  pace: [0.55, 1.15],
  /** Radians per second that the wind pushes a bow aside that points too close to it. */
  pushes: 0.3,
  /** How quickly it gets to its speed, per second, for the same two courses. */
  gain: [0.35, 0.8],
  /** The crew rows the last bit to the shore, whatever the wind does. */
  rowing: 0.45,
} as const;
/** How a boat is sailed: the thumb sets the rudder and the sail, and both stay as they are. */
export const HELM = {
  /** Part of its speed that a boat gets, for no sail, half of it and all of it. */
  sails: [0, 0.55, 1],
  /** The same for the crew that rows it backwards. */
  back: -0.35,
  /** How quickly the rudder turns, from the middle to one side, per second. */
  rudder: 2,
  /** The thumb this far from the middle does not mean the rudder, 0 to 1. */
  straight: 0.22,
  /** The thumb this far up or down changes the sail, and again after so many seconds. */
  pull: 0.62,
  again: 0.7,
  /** What is left of a turn without any speed, so nobody is ever stuck. */
  still: 0.35,
  /** Speed that a turn costs with the rudder hard over. */
  drag: 0.2,
} as const;
