import type { PieceId, StyleId } from './building';
import type { BarId } from './crafting';
import type { GoodId } from './goods';
import type { DeedId } from './quests';

/** Something that a neighbour wants in their home. */
export type Wish =
  { has: PieceId; text: string } | { style: StyleId; text: string } | { near: 'water'; text: string };

/** Something that a neighbour can ask for on the board, and what the player must have done to know it. */
interface Favor {
  good: GoodId;
  n: number;
  after?: DeedId;
  text: string;
  /** For goods that the trader does not price. */
  worth?: number;
}
interface FolkInfo {
  name: string;
  /** What they are. */
  craft: string;
  /** Where they camp until they have a home. */
  camp: { x: number; z: number };
  /** Steps of the Great Fire after which they come back to the isle. */
  after: number;
  hello: string;
  waits: string;
  /** Once they live here. */
  home: string;
  /** What they do for the player every morning. */
  gives: string;
  wishes: readonly Wish[];
  /** Their own furniture, once they trust the player. */
  gift: PieceId;
  /** A save knows them by number, so new ones go last. */
  favors: readonly Favor[];
  thanks: readonly string[];
}

/** People of the old village, in the order in which they come back. The order numbers their beds, so new ones go last. */
export const FOLK_IDS = ['poppy', 'torben', 'wren'] as const;
export type FolkId = (typeof FOLK_IDS)[number];
const FOLK: Record<FolkId, FolkInfo> = {
  poppy: {
    name: 'Poppy',
    craft: 'Cook',
    camp: { x: 22.5, z: 45 },
    after: 2,
    hello:
      'Is that smoke from the old hearth? I was a little girl when it went out. I am Poppy, and I cook. Give me a home on this isle and nobody here goes hungry again.',
    waits: 'My pots are packed. A home with a table to cook on, and a stool for my tired feet!',
    home: 'Something always simmers here. Come by hungry!',
    gives: 'Every morning she has a meal for you',
    wishes: [
      { has: 'table', text: 'A table to cook on' },
      { has: 'stool', text: 'A stool to rest on' },
    ],
    gift: 'cauldron',
    favors: [
      { good: 'wood', n: 12, text: 'My stove eats more than I do. Some wood, please!' },
      { good: 'fish', n: 4, after: 'fish', text: 'Fish soup tonight. All I miss is the fish.' },
      { good: 'stone', n: 10, text: 'I want an oven of my own. It starts with stones.' },
      { good: 'bar', n: 3, text: 'My best pan has a hole. Copper would mend it.' },
      {
        good: 'grilled',
        n: 2,
        after: 'eat',
        worth: 6,
        text: 'Let me taste your cooking for once. Two grilled fish?',
      },
      { good: 'bronzebar', n: 2, after: 'forge:bronze', text: 'A dinner bell! It has to be bronze.' },
      { good: 'blossom', n: 3, after: 'blossom', text: 'Blossom wood gives smoked fish the finest taste.' },
      { good: 'carrot', n: 6, after: 'grew:carrot', text: 'Carrots, fresh from the ground! I smell soup.' },
      {
        good: 'potato',
        n: 6,
        after: 'grew:potato',
        text: 'Everyone likes my potatoes. Now I need potatoes.',
      },
      { good: 'tomato', n: 6, after: 'grew:tomato', text: 'Red ones, please. For a sauce with a secret.' },
      {
        good: 'flour',
        n: 4,
        after: 'grew:wheat',
        text: 'I dream of cake. It takes flour, and no questions.',
      },
      { good: 'oak', n: 8, after: 'oak', text: 'An oak chest keeps the mice from my flour.' },
    ],
    thanks: ['You are a treasure!', 'I saved you the first spoon.', 'Now it smells like home again.'],
  },
  torben: {
    name: 'Torben',
    craft: 'Smith',
    camp: { x: 58, z: -49 },
    after: 3,
    hello:
      'Hm. A new bowl for the Great Fire. Not bad. I am Torben. My father forged the first one. A smith needs walls of stone and a good grindstone. Then I stay.',
    waits: 'Stone walls, mind you. I burned down two wooden ones.',
    home: 'Good work wants a good fire. Come and see mine.',
    gives: 'Every morning he has fresh bars for you',
    wishes: [
      { style: 'stone', text: 'Walls of stone, for most of the house' },
      { has: 'grindstone', text: 'A grindstone' },
    ],
    gift: 'workbench',
    favors: [
      { good: 'ore', n: 10, text: 'Copper ore. A smith can never have enough.' },
      { good: 'stone', n: 12, text: 'My chimney leans. A few good stones would help.' },
      { good: 'wood', n: 12, text: 'Handles break. Bring me wood for new ones.' },
      { good: 'tin', n: 6, after: 'tin', text: 'Tin! Without it bronze is only copper.' },
      { good: 'iron', n: 6, after: 'iron', text: 'I want to try a new kind of steel. Iron, please.' },
      { good: 'bronzebar', n: 3, after: 'forge:bronze', text: 'Hinges for every door of the village.' },
      { good: 'ironbar', n: 2, after: 'armor', text: 'A ploughshare. Swords are not everything.' },
      { good: 'gold', n: 2, after: 'gold', text: 'A ring. No questions, please.' },
      { good: 'onion', n: 5, after: 'grew:onion', text: 'Onions. No, I am not crying. It is the smoke.' },
      { good: 'oak', n: 8, after: 'oak', text: 'Oak for hammers. Pine splits.' },
      { good: 'amberwood', n: 5, after: 'amberwood', text: 'Amberwood. For a good axe, not for the fire.' },
    ],
    thanks: ['Solid.', 'You know good material.', 'Hm! My father would have liked you.'],
  },
  wren: {
    name: 'Wren',
    craft: 'Gardener',
    camp: { x: 94, z: 7 },
    after: 4,
    hello:
      'The birds told me: someone brings the Great Fire back! I am Wren. Things grow where I live, if I can hear the water. Do you know a place?',
    waits: 'I listen for a stream at night. Beside the water, that is where I want to wake up.',
    home: 'Look how green it is! Take some tree seeds along.',
    gives: 'Every morning they have tree seeds for you',
    wishes: [
      { near: 'water', text: 'Close to the river or the sea' },
      { has: 'plant', text: 'A cactus to talk to' },
      { has: 'rug', text: 'A soft rug' },
    ],
    gift: 'wheelbarrow',
    favors: [
      { good: 'wood', n: 14, text: 'My beans want something to climb. Wood for poles?' },
      { good: 'stone', n: 12, text: 'A little wall keeps the hares out. Stones, please!' },
      { good: 'fish', n: 3, after: 'fish', text: 'An old trick: fish heads make roses grow.' },
      { good: 'bar', n: 3, text: 'A watering can of copper never rusts.' },
      { good: 'ironbar', n: 1, after: 'armor', text: 'A spade that does not bend. One bar will do.' },
      { good: 'blossom', n: 3, after: 'blossom', text: 'Blossom wood! I want to try a graft.' },
      { good: 'crystal', n: 2, after: 'crystal', text: 'Ice that never melts. Imagine a summer garden!' },
      {
        good: 'wheat',
        n: 6,
        after: 'grew:wheat',
        text: 'The sparrows had a hard winter. Some wheat for them?',
      },
      { good: 'pumpkin', n: 1, after: 'grew:pumpkin', text: 'One pumpkin. I want to carve a friendly face.' },
      {
        good: 'willow',
        n: 6,
        after: 'willow',
        text: 'Willow bends and never breaks. I weave baskets of it.',
      },
    ],
    thanks: ['The garden says thank you.', 'Oh, perfect!', 'I will name a flower after you.'],
  },
};
export const folkInfo = (id: FolkId): FolkInfo => FOLK[id];

export const NEIGHBOR = {
  speed: 2.2,
  /** They walk to the Great Fire when it is this close to their bed. */
  toFire: 60,
  /** And look around this far from their door. */
  around: 7,
  /** The hour of the day, 0 to 1, from which they sit by the fire. */
  evening: 0.62,
  /** This close to a river or the sea counts as beside the water. */
  water: 11,
  /** Bars and seeds in the morning, at first and once they are friends. */
  bars: [2, 4],
  seeds: [1, 2],
  meals: [1, 2],
} as const;
/** The smith makes what the player has worked with. */
export const SMITH_BARS: readonly { bar: BarId; after?: DeedId }[] = [
  { bar: 'bar' },
  { bar: 'bronzebar', after: 'forge:bronze' },
  { bar: 'ironbar', after: 'armor' },
];
