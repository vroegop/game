import type { DeedId } from './quests';
import type { RepairStep } from './repairs';

/**
 * Every isle once had a Great Fire with a village around it. This is the one of Homestead Isle. Each step
 * changes how it looks, and most of them need more people who live here.
 */
export type FireStep = RepairStep & {
  /** What the board says about it. */
  text: string;
  /** Neighbours who have to live on the isle before it is finished. Goods can come sooner. */
  folk?: number;
};

export const GREAT_FIRE = {
  /** After this deed the player hears of it. */
  opens: 'forge' as DeedId,
  /** In open ground close to the start. The first place where the player built nothing is the one. */
  spots: [
    { x: -4.5, z: 21 },
    { x: 9, z: 37 },
    { x: -36, z: -12 },
  ],
  steps: [
    { text: 'Clear the old stones', label: 'Clear the old stones', move: 'mine', blows: 10 },
    { text: 'Rebuild the hearth', bring: { stone: 40, wood: 20 } },
    { text: 'Forge a new bowl', bring: { stone: 20, bar: 6 }, folk: 1 },
    { text: 'Raise the pillars', bring: { stone: 60, bronzebar: 6 }, folk: 2 },
    { text: 'Stack the wood', bring: { wood: 40, oak: 30, willow: 10, ironbar: 4 }, folk: 3 },
    { text: 'Light the Great Fire', label: 'Light the Great Fire', move: 'use', blows: 1 },
  ] as readonly FireStep[],
  /** Steps after which the notice board stands again. */
  board: 2,
  /** Seconds that every day is longer once it burns. */
  longerDay: 60,
  /** Radius of its foot, and of the ground around it where nobody builds. */
  radius: 1.9,
  clear: 5.4,
  /** The player works on it from this close to its foot, and has to be this close to see a step finish. */
  reach: 2.6,
  sees: 13,
};

/** Requests on the board. */
export const FAVORS = {
  /** Of the storage of one kind of goods, the most that anyone asks for. */
  asks: 0.6,
  /** Gems for what something is worth. */
  pays: 0.16,
  least: 2,
  most: 6,
  /** Requests done for one neighbour until each heart. */
  hearts: [1, 3, 6, 10, 15],
  /** Hearts from which their craft gives more, and from which they show how to build their own furniture. */
  more: 2,
  gift: 3,
  /** Gems that come with a heart. */
  gems: { 4: 15, 5: 40 } as Partial<Record<number, number>>,
};
