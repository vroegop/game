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
    gift: 'Its beam clears a large part of your map',
  },
  mill: {
    steps: [
      { label: 'Cut up the old sails', move: 'chop', blows: 7 },
      { bring: { wood: 30 } },
      { bring: { bar: 4 } },
      { label: 'Release the brake', move: 'use', blows: 1 },
    ],
    title: 'The mill turns again',
    gift: 'Fresh flour gives you one more meal a day',
  },
  oak: {
    steps: [
      { label: 'Cut the thorns', move: 'chop', blows: 8 },
      { bring: { fish: 6 } },
      { bring: { wood: 20 } },
      { label: 'Water the roots', move: 'use', blows: 1 },
    ],
    title: 'The Great Oak is green again',
    gift: 'Trees that you plant now grow twice as fast',
  },
  mine: {
    steps: [
      { label: 'Break the rubble', move: 'mine', blows: 12 },
      { bring: { wood: 30 } },
      { bring: { ironbar: 4 } },
      { label: 'Light the lanterns', move: 'use', blows: 1 },
    ],
    title: 'The mine is open again',
    gift: 'Every morning it sends you copper and iron ore',
  },
  wreck: {
    steps: [
      { label: 'Cut away the wreckage', move: 'chop', blows: 8 },
      { bring: { wood: 40 } },
      { bring: { wood: 10, ironbar: 3 } },
      { label: 'Hoist the sails', move: 'use', blows: 1 },
    ],
    title: 'The ship stands proud again',
    gift: 'You learned how strong ships are built: storms damage your boat half as often',
  },
} as const satisfies Record<LandmarkId, RepairInfo>;
export const repairInfo = (id: LandmarkId): RepairInfo => REPAIRS[id];

/** What repaired landmarks give. */
export const GIFTS = {
  /** The lighthouse shows the map this many paces around it. */
  light: 85,
  /** Meals a day from the mill. */
  meals: 1,
  /** How fast planted trees grow with the oak. */
  growth: 2,
  /** Ore from the mine, every morning. */
  ore: { ore: 4, iron: 3 } as Goods,
  /** How likely storms damage a boat with what the ship taught, compared to before. */
  hull: 0.5,
} as const;
/** The hero works on a landmark from this close to its edge. */
export const REPAIR_REACH = 2.4;
