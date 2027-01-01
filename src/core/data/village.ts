import { VILLAGE_GROUND } from './regions';

/**
 * A village by the sea where the player trades. It was always there and belongs to the people who live in it, so
 * nobody builds, plants or lights a fire close to it.
 */
export const VILLAGE = {
  name: 'Lantern Cove',
  ground: VILLAGE_GROUND,
  /** Paces around the middle of its ground where the player builds nothing. */
  keeps: 46,
  /** From this close to the square the player has found it. */
  found: 34,
  /** Gems of the welcome. */
  gems: 5,
  /** Paces of the map that clear up around it. */
  shows: 60,
  /** Swaps that Juno has at first. Every step adds some. */
  swaps: 3,
} as const;

interface VillageStep {
  /** Trades with Juno, of any kind, until then. */
  trades: number;
  /** What the village builds. */
  name: string;
  /** What it says when that is there. */
  text: string;
  /** More swaps on the table every day. */
  swaps?: number;
  /** More gems for every order: 0.5 is half as much again. */
  pays?: number;
  gives: string;
}
/** The village grows with every trade, and it never shrinks. How each step looks is in `villageLayout.ts`. */
export const VILLAGE_STEPS: readonly VillageStep[] = [
  {
    trades: 5,
    name: 'A flower market',
    text: 'Lantern Cove has a flower market now',
    swaps: 1,
    gives: 'One more swap at the stall',
  },
  {
    trades: 15,
    name: 'A travelling caravan',
    text: 'A caravan heard of the market, and stays in Lantern Cove',
    swaps: 1,
    gives: 'One more swap at the stall',
  },
  {
    trades: 30,
    name: 'A golden statue',
    text: 'The village put up a statue on the fountain. It looks like you!',
    pays: 0.5,
    gives: 'Half as many gems again for every order',
  },
];

/** People who live there. They work, walk around and meet on the square in the evening. */
export const VILLAGER_IDS = ['elder', 'smith', 'farmer', 'keeper', 'gardener', 'girl', 'boy'] as const;
export type VillagerId = (typeof VILLAGER_IDS)[number];
export const VILLAGERS = {
  /** Paces in a second. Children run. */
  walk: 1.7,
  run: 3.6,
  /** They look up when the player is this close, and wave once per visit. */
  notices: 4.2,
  /** The part of the day in which they go to the square. */
  evening: 0.6,
  /** How long they talk, and how long nobody else says anything after that. */
  talks: 4.5,
  quiet: 1.5,
  /** Nobody works while the player is this many paces away. */
  awake: 75,
} as const;

/** What they say when the player comes by. Until the first trade everybody knows who the player is looking for. */
export const VILLAGERS_SAY: Record<VillagerId, { toStall: string; hello: string }> = {
  elder: {
    toStall: 'Welcome! Juno trades with everyone. Look for the striped stall',
    hello: 'The lanterns burn brighter since you come here',
  },
  smith: {
    toStall: 'I sell nothing. Go to Juno, at the striped stall',
    hello: 'Juno buys gear. You forge it, they sell it. Good deal!',
  },
  farmer: {
    toStall: 'Too much wood or stone? Juno swaps it at the striped stall',
    hello: 'Good soil here. Juno has the seeds',
  },
  keeper: {
    toStall: 'Looking for trade? Juno has the striped stall on the square',
    hello: 'Sit down for a while. The square is lovely in the evening',
  },
  gardener: {
    toStall: "The flowers are mine. The stall with the stripes is Juno's",
    hello: 'Every trade makes our village a little prettier',
  },
  girl: { toStall: 'Juno has treasure maps! At the striped stall!', hello: 'You cannot catch me!' },
  boy: { toStall: 'Are you here for Juno? Over there, with the stripes!', hello: 'Did you bring your boat?' },
};
