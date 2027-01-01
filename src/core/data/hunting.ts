import type { Goods } from './goods';
import type { LivestockId } from './livestock';
import type { DeedId } from './quests';

/** What can be hunted. Deer and stags live in the same groups. */
export type QuarryId = 'deer' | 'stag' | LivestockId;
export interface Quarry {
  name: string;
  /** What it leaves behind. */
  gives: Goods;
  xp: number;
  /** What quests count. */
  deed: DeedId;
  /** How well it sees, and how fast it gets sure that somebody is there, both next to a deer. */
  sees: number;
  sure: number;
  /** What its size leaves of the golden part of the ring. */
  gold: number;
}
export const QUARRIES: Record<QuarryId, Quarry> = {
  deer: { name: 'Deer', gives: { venison: 2, hide: 1 }, xp: 70, deed: 'deer', sees: 1, sure: 1, gold: 1 },
  stag: {
    name: 'Stag',
    gives: { venison: 3, hide: 1, antler: 1 },
    xp: 120,
    deed: 'stag',
    sees: 1,
    sure: 1,
    gold: 1,
  },
  // Who grazes in the meadows knows people, and is easier to get close to. It also teaches less.
  cow: { name: 'Cow', gives: { beef: 1, hide: 1 }, xp: 32, deed: 'cow', sees: 0.5, sure: 0.5, gold: 1.1 },
  sheep: {
    name: 'Sheep',
    gives: { mutton: 1, wool: 2 },
    xp: 30,
    deed: 'huntsheep',
    sees: 0.62,
    sure: 0.65,
    gold: 0.95,
  },
  hen: {
    name: 'Hen',
    gives: { chicken: 1, feather: 3 },
    xp: 24,
    deed: 'hunthen',
    sees: 0.55,
    sure: 0.75,
    gold: 0.78,
  },
};

/** The groups of deer on the isles, by who is in them. There are no more until the next morning. */
export const DEER_GROUPS: readonly (readonly QuarryId[])[] = [['deer', 'deer'], ['stag'], ['deer']];

export const DEER = {
  /** Paces a second. In the water everybody is slow. They always run faster than the hero does. */
  walk: 1.1,
  run: 7.6,
  faster: 1.3,
  swim: 1.5,
  /** How far they go from the middle of their group, and how far the group runs. */
  roams: 7,
  flees: [30, 42],
  /** Paces between them and campfires with something around them, or the village. */
  shy: 46,
  /** Groups keep this far from each other, so that a hunter never walks into a crowd. */
  apart: 48,
  /** They like to be this close to water. */
  byWater: 12,
  /** A group that nobody sees walks on after this many seconds. */
  staysFor: [70, 130],
  /** Seconds after a fright in which they notice everything sooner. */
  wary: 30,
  waryBy: 1.25,
  /** Far from a hunter who means it, they only run when somebody comes this close. */
  startle: 11,
} as const;

/** The way a hunter moves. What the thumb says is a part of its whole way. */
export const STEALTH = {
  /** Up to this part of the stick the hero sneaks. */
  sneaks: 0.72,
  sneakSpeed: [0.9, 2.3],
  /**
   * How fast a whole push to the side turns the hunter, in radians a second. Up to `straight` a thumb only means
   * forward, and after that it turns slowly at first.
   */
  turns: 0.85,
  straight: 0.2,
  runSpeed: [3.4, 6],
  /** How far steps can be heard, in paces. */
  noise: { still: 0, sneak: [2.2, 4.6], run: [11, 19], draw: 2.5 },
  /** Paces between two steps, for who sneaks and who runs. */
  steps: { sneak: 1.15, run: 1.9 },
  /** A dry twig below a foot. */
  twig: 13,
  /** How long that can be heard. */
  twigSeconds: 0.5,
  /** Hunters learn to put their feet down: part of the noise per level, and the most of it. */
  perLevel: 0.012,
  mostQuiet: 0.36,
  /** The wind brings a sound further, or takes it away. */
  windFor: 1.35,
  windAgainst: 0.6,
  /** By the river nobody hears much. */
  river: 0.65,
  riverReach: 5,
  /** Suits that make no sound, and suits that do. */
  suits: { leather: 0.85, cloth: 0.95, metal: 1.25 },
} as const;

/** How far a deer sees a hero who walks upright in the open: in front, beside it and behind it. */
export const SIGHT = {
  front: 17,
  side: 9.5,
  back: 4,
  sneaking: 0.72,
  still: 0.42,
  /** Behind leaves, and with a tree in between. */
  hidden: 0.45,
  behindTree: 0.6,
  night: 0.78,
  /** With its head down, and while it looks around. */
  grazing: 0.66,
  looking: 1.12,
} as const;

/** How sure a deer has to be that somebody is there, from 0 to 1, and how fast that grows and goes. */
export const ALARM = {
  /** It lifts its head. */
  looks: 0.35,
  /** Every second at the very edge, and right beside it. */
  heard: [0.3, 1.5],
  seen: [0.28, 1.7],
  /** What a twig adds at once. */
  twig: [0.2, 0.75],
  calms: 0.2,
  /** Seconds that it keeps looking before it believes that nobody is there. */
  waits: 1.6,
} as const;

export const SHOT = {
  /** Paces. */
  reach: 13.5,
  /** An arrow goes to the deer that is this close to the middle of the view, in radians. */
  cone: 0.3,
  /** How fast the bow finds it once the string is pulled. */
  follows: 5,
  /** But not for so many seconds after a finger turned the view by more than this, in radians. */
  steered: 0.35,
  steady: 0.004,
  /** Seconds to pull the string, and for the ring to close and open once after that. */
  draw: 0.55,
  swing: 1.5,
  /** The golden part of the way of the ring: at a level of 1, right beside it. */
  gold: 0.34,
  perLevel: 0.006,
  /** What the furthest shot and an animal that walks leave of it. */
  far: 0.62,
  walking: 0.75,
  /** A better bow is easier to hold still, by this part for every tier. */
  perTier: 0.05,
  widest: 0.6,
  /** Paces a second. */
  speed: 34,
  /** Seconds that the hero can hold the string. */
  holds: 6,
} as const;

export const HUNT = {
  /** Paces between a hunter and the closest home. */
  fromHome: 32,
  /** A group comes at least this close when a hunt starts, and never closer. */
  near: [34, 62],
  /** Seconds between the sounds of a group, and how far they can be heard. */
  sounds: [3.4, 6],
  heardFrom: 90,
  /** The same for cows, sheep and hens, which call less often. */
  calls: [7, 13],
  callsFrom: 42,
  /** How wrong the ear of a hunter is, at this distance. */
  blur: 0.16,
  /** Practice with the bow. */
  archeryXp: 12,
} as const;

/** A white stag shows itself on some mornings. Nobody shoots at it. */
export const WHITE_STAG = {
  level: 10,
  chance: 0.25,
  /** From this close it bows. */
  bows: 4.2,
  xp: 300,
  /** The first time it leaves its antler, and after that gems. */
  gives: { silverantler: 1 } satisfies Goods,
  gems: 10,
} as const;

/** Bushes and dry twigs in the wild, one chance for every square of this size. */
export const COVER = {
  cell: 7,
  bushes: 0.3,
  twigs: 0.4,
  bush: 1.15,
  twig: 0.42,
  /** Nothing of it grows this close to a campfire with something around it. */
  fromHome: 24,
} as const;
