import type { DeedId } from './quests';
import type { RepairStep } from './repairs';
import { ISLE_IDS, type IsleId } from './sailing';

/**
 * Every isle once had a Great Fire with a village around it, and the player brings them back one by one. Each step
 * changes how a fire looks, and most of them need more people who live on that isle.
 */
export type FireStep = RepairStep & {
  /** What the board says about it. */
  text: string;
  /** Neighbours who have to live on the isle before it is finished. Goods can come sooner. */
  folk?: number;
  /** What the player hears when it is done. The last step has `lit`. */
  done?: readonly [title: string, text: string];
};
/** The isle that a fire belongs to. Each has one. */
export type FireId = 'home' | IsleId;
export const FIRE_IDS: readonly FireId[] = ['home', ...ISLE_IDS];

interface FireInfo {
  name: string;
  /** The isle, as it goes on after "on". */
  isle: string;
  /** In open ground. The first place where the player built nothing is the one. */
  spots: readonly { x: number; z: number }[];
  steps: readonly FireStep[];
  /** A page of the keepers' book for every step that is done. */
  story: readonly string[];
  /** What the player hears when it burns. */
  lit: string;
  /** What it gives from then on, in a few words and in a sentence. */
  gives: string;
  gift: string;
}

const LIGHT = (name: string) =>
  ({ text: `Light ${name}`, label: `Light ${name}`, move: 'use', blows: 1 }) as const;

export const GREAT_FIRES: Record<FireId, FireInfo> = {
  home: {
    name: 'The Great Fire',
    isle: 'Homestead Isle',
    spots: [
      { x: -4.5, z: 21 },
      { x: 9, z: 37 },
      { x: -36, z: -12 },
    ],
    steps: [
      {
        text: 'Clear the old stones',
        label: 'Clear the old stones',
        move: 'mine',
        blows: 10,
        done: ['The old stones are gone', 'Now the hearth can come back'],
      },
      {
        text: 'Rebuild the hearth',
        bring: { stone: 20, wood: 10 },
        done: ['The hearth is warm again', 'And the notice board stands. Who will see the smoke?'],
      },
      {
        text: 'Forge a new bowl',
        bring: { stone: 20, bar: 6 },
        folk: 1,
        done: ['A bowl of copper', 'It shines all the way to the highlands'],
      },
      {
        text: 'Raise the pillars',
        bring: { stone: 60, bronzebar: 6 },
        folk: 2,
        done: ['Four proud pillars', 'It looks like a village again'],
      },
      {
        text: 'Stack the wood',
        bring: { wood: 40, oak: 30, willow: 10, ironbar: 4 },
        folk: 3,
        done: ['Wood for a hundred nights', 'All it needs now is you'],
      },
      LIGHT('the Great Fire'),
    ],
    story: [
      'Once every isle had a Great Fire, and a keeper who never let it go out.',
      'On clear nights the four fires could see each other. No boat was ever lost.',
      'Then, one winter, the fire in the north went dark. Nobody knew why.',
      'The mist came in where its light had been. The other keepers were afraid, and one fire went out after the other.',
      'People left while they could still see the shore. I stay, with one ember, and write this book.',
      'It burns again! Across the water, three more are waiting.',
    ],
    lit: 'The mist leaves the isle, and every day is a minute longer',
    gives: 'Longer days, and an isle without mist',
    gift: 'Every day is a minute longer',
  },
  golden: {
    name: 'The Sun Bowl',
    isle: 'the Golden Coast',
    spots: [
      { x: -160, z: 219 },
      { x: -111, z: 239 },
      { x: -135, z: 371 },
    ],
    steps: [
      {
        text: 'Dig it out of the sand',
        label: 'Dig it out of the sand',
        move: 'mine',
        blows: 12,
        done: ['Out of the sand', 'It was larger than it looked. Now it needs a hearth'],
      },
      {
        text: 'Rebuild the hearth in the sand',
        bring: { stone: 40, wood: 20 },
        done: ['Smoke over the palms', 'The notice board stands. Somebody at sea will see this'],
      },
      {
        text: 'Raise a mast in every corner',
        bring: { wood: 50, willow: 20, nails: 30 },
        folk: 1,
        done: ['Four masts with sails', 'They keep the sand out of the fire'],
      },
      {
        text: 'Give the gold back',
        bring: { goldbar: 12, steelbar: 4 },
        folk: 2,
        done: ['A bowl like the sun', 'The gold is back where it belongs'],
      },
      {
        text: 'Stack wood for the Sun Bowl',
        bring: { wood: 60, amberwood: 30 },
        folk: 2,
        done: ['Wood up to the rim', 'The whole coast looks at you now'],
      },
      LIGHT('the Sun Bowl'),
    ],
    story: [
      'The Sun Bowl was made of pure gold. Ships from everywhere followed its light.',
      'When the north went dark, the first ship did not come back. Everyone blamed the keeper.',
      'So they took the gold out of the bowl, a piece for every family, to pay for the way out.',
      'Without its bowl the fire fell into the sand. They had gold, and no light to sail by.',
      'Keeper Amaro kept his piece for years. “Gold is warm only when a fire shines on it,” he wrote to me.',
      'It burns again! The gold is back, and so are the ships.',
    ],
    lit: 'A warm wind rises. All your ships sail faster from now on',
    gives: 'A warm wind for all your ships',
    gift: 'A warm wind makes all your ships faster',
  },
  blossom: {
    name: 'The Lantern Tree',
    isle: 'Blossom Isle',
    spots: [
      { x: 288, z: 273 },
      { x: 247, z: 285 },
      { x: 360, z: 300 },
    ],
    steps: [
      {
        text: 'Clear the roots',
        label: 'Clear the roots',
        move: 'chop',
        blows: 12,
        done: ['The roots are gone', 'There is still warm earth below them'],
      },
      {
        text: 'Rebuild the hearth under the blossoms',
        bring: { stone: 40, wood: 20 },
        done: ['The hearth smells of blossom', 'The notice board stands. Who will come back first?'],
      },
      {
        text: 'Build the four gates',
        bring: { blossom: 40, nails: 40 },
        folk: 1,
        done: ['Four red gates', 'One for every wind, says the book'],
      },
      {
        text: 'Hang the lanterns',
        bring: { cloth: 12, goldbar: 4 },
        folk: 2,
        done: ['A hundred lanterns', 'Now they only need their light'],
      },
      {
        text: 'Stack wood for the Lantern Tree',
        bring: { blossom: 60, willow: 30 },
        folk: 2,
        done: ['The sweetest wood there is', 'Everyone holds a lantern already'],
      },
      LIGHT('the Lantern Tree'),
    ],
    story: [
      'On Blossom Isle every family had a lantern, lit at one great fire.',
      'When the mist came, they were afraid to lose their light. Each took a lantern home and closed the door.',
      'For one evening there was a light behind every window. It was the most beautiful night of the isle.',
      'But a lantern burns for one night only. And nobody had stayed with the great fire.',
      'Keeper Sayo went from door to door the next morning. “A light that you hide goes out,” she wrote to me.',
      'It burns again! And every lantern hangs outside, where all can see it.',
    ],
    lit: 'The earth is warm. Everything in your fields ripens faster from now on',
    gives: 'Fields that ripen faster',
    gift: 'Warm earth makes everything in your fields ripen faster',
  },
  frost: {
    name: 'The Ice Crown',
    isle: 'Frostfell',
    spots: [
      { x: -259, z: -251 },
      { x: -226, z: -272 },
      { x: -334, z: -269 },
    ],
    steps: [
      {
        text: 'Break it out of the ice',
        label: 'Break the ice',
        move: 'mine',
        blows: 14,
        done: ['Out of the ice', 'The oldest fire of all. It went dark first'],
      },
      {
        text: 'Rebuild the hearth in the snow',
        bring: { stone: 60, wood: 30 },
        done: ['The first warm stones', 'The notice board stands. Somebody out there is cold'],
      },
      {
        text: 'Raise the ring of crystal',
        bring: { crystal: 40, steelbar: 6 },
        folk: 1,
        done: ['A ring of crystal', 'It catches every bit of light'],
      },
      {
        text: 'Forge the crown',
        bring: { froststeelbar: 8, goldbar: 6 },
        folk: 2,
        done: ['A crown for the north', 'It is as cold as it is beautiful. Not for long'],
      },
      {
        text: 'Stack wood for the Ice Crown',
        bring: { frostpine: 50, blossom: 20 },
        folk: 2,
        done: ['Enough for the longest winter', 'This time there is wood for everyone'],
      },
      LIGHT('the Ice Crown'),
    ],
    story: [
      'The Ice Crown was the oldest fire, and the first to go dark. Here I find out why.',
      'That winter was the longest of all. There was hardly any wood left on Frostfell.',
      'Keeper Ida had enough for her fire until spring. And around it stood twelve cold houses.',
      'So she carried the wood from door to door, until there was nothing left to keep.',
      'The fire went out, and the mist came. But nobody on Frostfell froze. She let it go out for them.',
      'It burns again, Ida. And now everybody knows.',
    ],
    lit: 'Its light goes deep into the rock. What you mined fills up twice as fast from now on',
    gives: 'Deposits that fill up twice as fast',
    gift: 'Deposits that you mined fill up twice as fast',
  },
};

export const GREAT_FIRE = {
  /** After this deed the player hears of the one on Homestead Isle. The others follow when that one burns. */
  opens: 'forge' as DeedId,
  /** Steps after which the notice board stands again. */
  board: 2,
  /** Seconds that every day is longer once the one at home burns, and again when all four do. */
  longerDay: 60,
  /** What the others give: speed of ships, of growing crops, and of deposits that fill up in the night. */
  sails: 1.15,
  ripens: 1.3,
  refills: 2,
  /** Gems when all four burn. */
  gems: 100,
  /** Radius of its foot, and of the ground around it where nobody builds. */
  radius: 1.9,
  clear: 5.4,
  /** The player works on it from this close to its foot, and has to be this close to see a step finish. */
  reach: 2.6,
  sees: 13,
  /** From this close the player knows what it is. */
  finds: 11,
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
