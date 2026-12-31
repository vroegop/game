import type { RegionId } from './regions';

/** How the land rises and falls. It is only drawn: whoever walks, builds or works does it on flat ground. */
export const RELIEF = {
  /** The land goes up and down softly, over this many paces and by this share of the height of a hill. */
  swells: 34,
  swell: 0.3,
  /** Every square of this many paces has one hill, or none in this part of them. */
  apart: 27,
  none: 0.15,
  /** Places in a square that are looked at for it. */
  tries: 5,
  /** From the top of a hill to its foot, and how much longer it is than wide at most. */
  wide: [7, 15],
  longer: 1.5,
  /** The height of a hill for every pace that it is wide, so that small ones are low. */
  steep: 0.42,
  /** Nothing rises this close to water, and further away it goes up this steeply at most. */
  shore: 4,
  climb: 0.32,
  /** Paces over which level ground runs out into the hills. */
  runsOut: 13,
  /** The same around a cliff, and how far the ground stays level at its foot. */
  cliffRunsOut: 8,
  cliffFoot: 1.5,
  /** Level ground around a deposit. */
  aroundDeposit: 3,
  /** Cliffs closer to each other than this stand on the same height. */
  cliffJoins: 5,
  /** Paces of level ground beyond the edge of a camp. It grows in steps of `inSteps`, so the land rarely changes. */
  beyondCamp: 3,
  inSteps: 6,
  /** Level places closer to each other than this have the same height. */
  joins: 8,
  /** Level ground around something that the player built in the wild, and around single things that were always there. */
  aroundPiece: 4,
  aroundPlace: 4,
} as const;

/** How high the hills of a region get, in paces. */
export const HILLS: Record<RegionId, number> = {
  vale: 3.4,
  pines: 4.2,
  meadows: 4,
  woods: 4,
  highlands: 5.4,
  golden: 4,
  frost: 4.6,
  blossom: 4,
  giants: 4.2,
  heath: 4.2,
  lakes: 3,
  downs: 5.4,
  crags: 5.4,
  dunes: 4.6,
  glacier: 5,
  petals: 4,
};
