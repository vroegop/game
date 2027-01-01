import type { PieceId, StyleId } from './building';
import type { BarId } from './crafting';
import type { GoodId } from './goods';
import type { FireId } from './greatFire';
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
  /** The isle where they want to live. */
  isle: FireId;
  /** Where they camp until they have a home, and in words as they go on after "New smoke rises". */
  camp: { x: number; z: number };
  place: string;
  /** Steps of the Great Fire of that isle after which they come back. */
  after: number;
  hello: string;
  waits: string;
  /** Once they live here. */
  home: string;
  /** What they do for the player every morning. */
  gives: string;
  /** For the quests to find them and to give them a home. */
  meets: string;
  wants: string;
  wishes: readonly Wish[];
  /** Their own furniture, once they trust the player. */
  gift: PieceId;
  /** A save knows them by number, so new ones go last. */
  favors: readonly Favor[];
  thanks: readonly string[];
}

/** The people of the old villages, in the order in which they come back. The order numbers their beds, so new ones go last. */
export const FOLK_IDS = ['poppy', 'torben', 'wren', 'kiri', 'idris', 'hana', 'moss', 'nils', 'runa'] as const;
export type FolkId = (typeof FOLK_IDS)[number];
const FOLK: Record<FolkId, FolkInfo> = {
  poppy: {
    name: 'Poppy',
    craft: 'Cook',
    isle: 'home',
    camp: { x: 22.5, z: 45 },
    place: 'from the meadows near the mill',
    after: 2,
    hello:
      'Is that smoke from the old hearth? I was a little girl when it went out. I am Poppy, and I cook. Give me a home on this isle and nobody here goes hungry again.',
    waits: 'My pots are packed. A home with a table to cook on, and a stool for my tired feet!',
    home: 'Something always simmers here. Come by hungry!',
    gives: 'Every morning she has a meal for you',
    meets: 'New smoke rises from the meadows near the mill',
    wants: 'A house with a bed, a table and a stool',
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
    isle: 'home',
    camp: { x: 58, z: -49 },
    place: 'from the highlands',
    after: 3,
    hello:
      'Hm. A new bowl for the Great Fire. Not bad. I am Torben. My father forged the first one. A smith needs walls of stone and a good grindstone. Then I stay.',
    waits: 'Stone walls, mind you. I burned down two wooden ones.',
    home: 'Good work wants a good fire. Come and see mine.',
    gives: 'Every morning he has fresh bars for you',
    meets: 'New smoke rises from the highlands',
    wants: 'A house with stone walls, a bed and a grindstone',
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
    isle: 'home',
    camp: { x: 94, z: 7 },
    place: 'from the woods near the Great Oak',
    after: 4,
    hello:
      'The birds told me: someone brings the Great Fire back! I am Wren. Things grow where I live, if I can hear the water. Do you know a place?',
    waits: 'I listen for a stream at night. Beside the water, that is where I want to wake up.',
    home: 'Look how green it is! Take some tree seeds along.',
    gives: 'Every morning they have tree seeds for you',
    meets: 'New smoke rises from the woods on the way to the Great Oak',
    wants: 'A house close to water, with a bed, a cactus and a rug',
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
  kiri: {
    name: 'Kiri',
    craft: 'Shipwright',
    isle: 'golden',
    camp: { x: -120, z: 353 },
    place: 'at the lower end of the coast',
    after: 2,
    hello:
      'I saw smoke from the sea, and I said: Kiri, that is no campfire! I build ships. My old one is full of holes, so I stay. Is there a house where I can hear the waves?',
    waits: 'My bed has to rock a little, or I cannot sleep. Close to the water, please!',
    home: 'Hear that? Every wave is different. I could listen all day, but the nails are calling.',
    gives: 'Every morning she sends you nails',
    meets: 'Somebody came by sea. New smoke rises at the lower end of the coast on the map',
    wants: 'A house close to the water, with a bed and a barrel',
    wishes: [
      { near: 'water', text: 'Close to the sea' },
      { has: 'barrel', text: 'A barrel for the rain' },
    ],
    gift: 'modelship',
    favors: [
      { good: 'wood', n: 16, text: 'Planks! My saw gets bored when there is nothing to cut.' },
      { good: 'willow', n: 8, text: 'Willow bends like a wave. Just right for a small boat.' },
      { good: 'fish', n: 5, after: 'fish', text: 'I eat fish, yes. We do not talk about it.' },
      { good: 'ironbar', n: 3, text: 'An anchor, a small one. It takes three bars.' },
      { good: 'bar', n: 6, text: 'Copper below the water keeps the worms out.' },
      { good: 'gold', n: 5, after: 'gold', text: 'A figurehead needs golden eyes, to see in the dark.' },
      { good: 'cloth', n: 3, after: 'cloth', text: 'A sail with a hole is a flag. Cloth, please!' },
      { good: 'amberwood', n: 8, after: 'amberwood', text: 'A rudder of amberwood never cracks.' },
    ],
    thanks: ['Fair winds!', 'You would be a good sailor.', 'I name the next boat after you.'],
  },
  idris: {
    name: 'Idris',
    craft: 'Goldsmith',
    isle: 'golden',
    camp: { x: -300, z: 239 },
    place: 'on the far beach of the Golden Coast',
    after: 3,
    hello:
      'My grandfather carried a piece of that bowl over the sea. He never sold it. He said: bring it home when somebody lights the fire. I am Idris. I think that somebody is you.',
    waits: 'I have waited my whole life. I can wait for golden walls.',
    home: 'The piece of my grandfather goes into the bowl. Here, on the inside, where only we know.',
    gives: 'Every morning there is a gold bar in your chest on the coast',
    meets: 'New smoke rises on the far beach, above the Sun Bowl on the map',
    wants: 'A house with golden walls, a bed and a cabinet',
    wishes: [
      { style: 'golden', text: 'Golden walls, for most of the house' },
      { has: 'cabinet', text: 'A cabinet for small tools' },
    ],
    gift: 'goldmirror',
    favors: [
      { good: 'gold', n: 8, after: 'gold', text: 'Gold ore, as it comes out of the sand. I do the rest.' },
      { good: 'stone', n: 16, text: 'My oven lost its door. Good stones, please.' },
      { good: 'wood', n: 16, text: 'Gold melts slowly. It wants a patient fire.' },
      { good: 'bronzebar', n: 3, text: 'A mould for rings. Bronze holds its shape.' },
      { good: 'steelbar', n: 2, after: 'forge:steel', text: 'Needle files. Only steel stays sharp enough.' },
      { good: 'crystal', n: 3, after: 'crystal', text: 'A ring with ice in it. For a cold beauty.' },
      {
        good: 'tomato',
        n: 6,
        after: 'grew:tomato',
        text: 'The sun of this coast makes everything sweet. Try!',
      },
      { good: 'goldbar', n: 1, after: 'gold', text: 'One bar for a small bell. The children asked.' },
    ],
    thanks: ['Worth more than gold.', 'My grandfather smiles.', 'You have a good eye.'],
  },
  hana: {
    name: 'Hana',
    craft: 'Weaver',
    isle: 'blossom',
    camp: { x: 330, z: 231 },
    place: 'on the other side of Blossom Isle',
    after: 2,
    hello:
      'Oh! Is it true? My grandmother always left a lantern outside, every night, for the great fire. I am Hana. I weave. Do you think there is a house for me here, with pink walls?',
    waits: 'I dream of a soft rug and a wall of blossom wood. Is that too much?',
    home: 'Every thread finds its place. So did I!',
    gives: 'Every morning there is cloth in your chest on Blossom Isle',
    meets: 'New smoke rises on the isle, to the right of the Lantern Tree on the map',
    wants: 'A house of blossom wood, with a bed and a rug',
    wishes: [
      { style: 'blossom', text: 'Walls of blossom wood, for most of the house' },
      { has: 'rug', text: 'A soft rug' },
    ],
    gift: 'roundrug',
    favors: [
      { good: 'cotton', n: 8, after: 'grew:cotton', text: 'Cotton, white as a cloud. I spin it at night.' },
      { good: 'blossom', n: 6, after: 'blossom', text: 'A new frame for my loom, of wood that smells nice.' },
      { good: 'bar', n: 4, text: 'Tiny bells for a festive dress. They are of copper.' },
      { good: 'goldbar', n: 1, after: 'gold', text: 'Golden thread. It begins with one bar.' },
      {
        good: 'onion',
        n: 8,
        after: 'grew:onion',
        text: 'Onion skins make the warmest yellow. Did you know?',
      },
      { good: 'oak', n: 10, text: 'Oak bark for a deep brown. I need some logs.' },
      { good: 'stone', n: 14, text: 'Flat stones along my path, so nobody walks on the petals.' },
      {
        good: 'flour',
        n: 4,
        after: 'grew:wheat',
        text: 'Little cakes for the lantern feast. They take flour.',
      },
    ],
    thanks: ['How lovely!', 'I sew your name on the inside.', 'You made my whole day.'],
  },
  moss: {
    name: 'Moss',
    craft: 'Seed keeper',
    isle: 'blossom',
    camp: { x: 330, z: 420 },
    place: 'deep in the woods of Blossom Isle',
    after: 3,
    hello:
      'Shh. They sleep. I have seeds here from before the mist. I am Moss. I kept them warm in my beard. But they want a real home, and so do I, I think.',
    waits: 'A table for sorting seeds. A cactus, because it listens. That is all.',
    home: 'This one is a carrot. This one is a bad carrot. I love them both.',
    gives: 'Every morning there are crop seeds in your chest on Blossom Isle',
    meets: 'Somebody lives in the woods, at the lower end of the isle on the map',
    wants: 'A house with a bed, a table and a cactus',
    wishes: [
      { has: 'table', text: 'A table for sorting seeds' },
      { has: 'plant', text: 'A cactus that listens' },
    ],
    gift: 'mushroombasket',
    favors: [
      {
        good: 'carrot',
        n: 8,
        after: 'grew:carrot',
        text: 'The best carrots keep their seeds. Show me yours.',
      },
      { good: 'potato', n: 8, after: 'grew:potato', text: 'A potato is a seed that you can eat. Clever.' },
      { good: 'wheat', n: 8, after: 'grew:wheat', text: 'Wheat for the birds. They carry seeds for me.' },
      {
        good: 'pumpkin',
        n: 2,
        after: 'grew:pumpkin',
        text: 'I want to live in a pumpkin. A small one is a start.',
      },
      { good: 'wood', n: 16, text: 'Boxes. Every seed wants a box of its own.' },
      { good: 'stone', n: 14, text: 'Stones keep the night warm for young plants.' },
      { good: 'fish', n: 4, after: 'fish', text: 'Fish below the roots. Old trick, strong smell.' },
      { good: 'milk', n: 2, after: 'milk', worth: 8, text: 'Milk. For me. Seeds do not like it.' },
    ],
    thanks: ['Mm. Good.', 'The seeds wiggled.', 'I plant something for you.'],
  },
  nils: {
    name: 'Nils',
    craft: 'Ice fisher',
    isle: 'frost',
    camp: { x: -346, z: -254 },
    place: 'along the coast of Frostfell',
    after: 2,
    hello:
      'You have a f-f-fire! I am Nils. I fish through a hole in the ice, and my toes are two blue pebbles. I would do anything for an armchair and a fur under my feet.',
    waits: 'I think of that armchair day and night. Mostly night. It is always night here.',
    home: 'I can feel my toes! All ten! Here, have a fish.',
    gives: 'Every morning there is fish in your chest on Frostfell',
    meets: 'Small smoke rises along the coast, to the left of the Ice Crown on the map',
    wants: 'A house with a bed, an armchair and a cowhide rug',
    wishes: [
      { has: 'armchair', text: 'An armchair' },
      { has: 'cowrug', text: 'A cowhide rug for cold feet' },
    ],
    gift: 'sled',
    favors: [
      { good: 'wood', n: 20, text: 'Firewood! You cannot have too much of it here.' },
      { good: 'oak', n: 12, text: 'Oak burns all night. Then I can sleep all night.' },
      { good: 'hide', n: 2, after: 'cow', worth: 12, text: 'Two hides make one pair of boots. My boots.' },
      { good: 'ironbar', n: 3, text: 'My ice saw bit on a stone. It needs new teeth.' },
      { good: 'milk', n: 2, after: 'milk', worth: 8, text: 'Warm milk. That is it. That is the wish.' },
      {
        good: 'potato',
        n: 8,
        after: 'grew:potato',
        text: 'Hot potatoes! One for each pocket, and then lunch.',
      },
      { good: 'cloth', n: 3, after: 'cloth', text: 'A scarf. A long one. Longer. Yes.' },
      {
        good: 'frostpine',
        n: 6,
        after: 'frostpine',
        text: 'A new sled of frostpine. The old one is under the ice.',
      },
    ],
    thanks: ['Oh, that is warm!', 'My toes thank you.', 'You are the best thing since soup.'],
  },
  runa: {
    name: 'Runa',
    craft: 'Rune carver',
    isle: 'frost',
    camp: { x: -241, z: -368 },
    place: 'in the white hills of Frostfell',
    after: 3,
    hello:
      'Keeper Ida was my great-grandmother. Everyone said that she fell asleep beside her fire. I never believed it. You have the book? Then read to me, and I will stay until we know.',
    waits: 'Walls of ice, as she had. And shelves. There is so much to write down.',
    home: 'I carved her name into the first stone. Now nobody forgets it.',
    gives: 'Every morning there is ice crystal in your chest on Frostfell',
    meets: 'A light shows in the white hills, at the top right of the isle on the map',
    wants: 'A house with walls of ice, a bed and a bookcase',
    wishes: [
      { style: 'ice', text: 'Walls of ice, for most of the house' },
      { has: 'bookcase', text: 'A bookcase for old stories' },
    ],
    gift: 'moonbasin',
    favors: [
      { good: 'stone', n: 20, text: 'Every stone holds a word. I need many words.' },
      {
        good: 'crystal',
        n: 6,
        after: 'crystal',
        text: 'Light stays inside a crystal, if you ask it kindly.',
      },
      {
        good: 'steelbar',
        n: 2,
        after: 'forge:steel',
        text: 'My chisel is blunt. Steel writes more clearly.',
      },
      { good: 'goldbar', n: 1, after: 'gold', text: 'Some names deserve golden letters.' },
      { good: 'willow', n: 8, text: 'Charcoal of willow, to draw before I carve.' },
      {
        good: 'hide',
        n: 2,
        after: 'cow',
        worth: 12,
        text: 'A cover for the book. It has to last another hundred years.',
      },
      {
        good: 'blossom',
        n: 6,
        after: 'blossom',
        text: 'Blossom wood. She wrote that she missed the smell of it.',
      },
      { good: 'bread', n: 1, after: 'bread', worth: 30, text: 'Bread. I forget to eat when I read.' },
    ],
    thanks: ['I will write it down.', 'Ida would have liked you.', 'A good word for you, in stone.'],
  },
};
export const folkInfo = (id: FolkId): FolkInfo => FOLK[id];
/** Those who belong to one isle, in the order in which they come back. */
export const folkOf = (isle: FireId): FolkId[] => FOLK_IDS.filter((id) => FOLK[id].isle === isle);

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
  nails: [6, 12],
  gold: [1, 2],
  cloth: [1, 2],
  cropSeeds: [2, 4],
  fish: [3, 6],
  crystal: [1, 2],
  /** Those further away than this from the player wait until somebody can see them. */
  seen: 110,
} as const;
/** The smith makes what the player has worked with. */
export const SMITH_BARS: readonly { bar: BarId; after?: DeedId }[] = [
  { bar: 'bar' },
  { bar: 'bronzebar', after: 'forge:bronze' },
  { bar: 'ironbar', after: 'armor' },
];
