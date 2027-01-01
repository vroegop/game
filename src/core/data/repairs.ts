import type { Goods } from './goods';
import type { LandmarkId } from './regions';

/** How the hero works on something broken. */
export type RepairMove = 'mine' | 'chop' | 'hammer' | 'use';
/** Something to do with the button, in a few blows. */
interface WorkStep {
  label: string;
  move: RepairMove;
  blows: number;
}
/** Material that is brought bit by bit. */
interface BringStep {
  bring: Goods;
}
export type RepairStep = WorkStep | BringStep;

interface RepairInfo {
  /** Clear up, bring material, and one last thing that brings it back to life. */
  steps: readonly RepairStep[];
  /** What the player reads when it works again. */
  title: string;
  /** The reward in a few words, that also fit in "Repair it for a stronger boat". Signs, quests and the map show it. */
  gives: string;
  /** What it does for the player from then on. */
  gift: string;
}
/** Every landmark is a ruin until the player repairs it. Each step changes how it looks. */
export const REPAIRS = {
  lighthouse: {
    steps: [
      { label: 'Clear the fallen stones', move: 'mine', blows: 8 },
      { bring: { stone: 25, wood: 10 } },
      { bring: { bar: 4 } },
      { label: 'Light the lamp', move: 'use', blows: 1 },
    ],
    title: 'The light burns again',
    gives: 'A clearer map and longer days',
    gift: 'It clears a large part of your map, and its light makes every day 20 seconds longer',
  },
  mill: {
    steps: [
      { label: 'Cut up the old sails', move: 'chop', blows: 7 },
      { bring: { wood: 30 } },
      { bring: { bar: 4 } },
      { label: 'Release the brake', move: 'use', blows: 1 },
    ],
    title: 'The mill turns again',
    gives: 'One more meal every day',
    gift: 'You can eat one more meal a day, and grind your wheat into flour here',
  },
  oak: {
    steps: [
      { label: 'Cut the thorns', move: 'chop', blows: 8 },
      { bring: { fish: 6 } },
      { bring: { wood: 20 } },
      { label: 'Water the roots', move: 'use', blows: 1 },
    ],
    title: 'The Great Oak is green again',
    gives: 'Planted trees that grow twice as fast',
    gift: 'Trees that you plant now grow twice as fast',
  },
  mine: {
    steps: [
      { label: 'Break the rubble', move: 'mine', blows: 12 },
      { bring: { oak: 24 } },
      { bring: { ironbar: 4 } },
      { label: 'Light the lanterns', move: 'use', blows: 1 },
    ],
    title: 'The mine is open again',
    gives: 'A crew that digs for you, and precious stones',
    gift: 'It sends you ore every morning. And a shaft goes down much deeper: look into it',
  },
  wreck: {
    steps: [
      { label: 'Cut away the wreckage', move: 'chop', blows: 8 },
      { bring: { oak: 30 } },
      { bring: { willow: 12, ironbar: 3 } },
      { label: 'Hoist the sails', move: 'use', blows: 1 },
    ],
    title: 'The ship stands proud again',
    gives: 'A stronger boat',
    gift: 'You learned how strong ships are built: storms damage your boat half as often',
  },
} as const satisfies Record<LandmarkId, RepairInfo>;
export const repairInfo = (id: LandmarkId): RepairInfo => REPAIRS[id];

/** What repaired landmarks give. */
export const GIFTS = {
  /** The lighthouse shows the map this many paces around it. */
  light: 85,
  /** Seconds that every day is longer with its light. */
  longerDay: 20,
  /** Meals a day from the mill. */
  meals: 1,
  /** How fast planted trees grow with the oak. */
  growth: 2,
  /** Ore from the mine, when it opens and every morning. */
  ore: { ore: 4, iron: 3 } as Goods,
  /** How likely storms damage a boat with what the ship taught, compared to before. */
  hull: 0.5,
} as const;
/** The hero works on a landmark from this close to its edge. */
export const REPAIR_REACH = 2.4;
