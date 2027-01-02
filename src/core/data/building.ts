import type { CaptainId } from './captains';
import type { FishId } from './fishing';
import type { FolkId } from './folk';
import type { TreeKind } from './gathering';
import { PART_IDS, type Goods } from './goods';
import type { Needs, SkillId } from './skills';

/** Side of a building square. */
export const CELL = 2;
/** Largest closed room, in squares. */
export const MAX_ROOM = 24;
/** Smallest room that someone can live in, in squares. */
export const MIN_HOUSE = 4;

/**
 * edge: along the side of a square. floor: lies in a square. thing: stands in a square.
 * seed: goes anywhere. plan: a whole house, around a corner of four squares. hung: on one side of a wall.
 */
export type PieceKind = 'edge' | 'floor' | 'thing' | 'seed' | 'plan' | 'hung';
/** What a piece does in a house, whatever it is made of. */
export type PieceRole = 'wall' | 'door' | 'floor';
/** What a house can be made of. */
export const STYLES = {
  timber: 'Wooden house',
  oak: 'Oak house',
  willow: 'Willow house',
  amberwood: 'Amberwood house',
  stone: 'Stone house',
  blossom: 'Blossom house',
  golden: 'Golden house',
  ice: 'Ice house',
  frostpine: 'Frostpine house',
  starwood: 'Starwood house',
} as const;
export type StyleId = keyof typeof STYLES;
interface Piece {
  name: string;
  kind: PieceKind;
  cost: Goods;
  /** Furniture does nothing but this. Only the first of each kind in a house counts. */
  comfort?: number;
  note: string;
  /** Out of doors, around a campfire. Nothing under a roof grows. */
  outdoors?: true;
  /** A skill level that opens it. */
  needs?: Needs;
  role?: PieceRole;
  /** Needs a plan, which the trader has. */
  plan?: true;
  /** A neighbour shows how to build it once they are good friends. */
  giftOf?: FolkId;
  /** Opens when all four Great Fires burn. */
  fourFires?: true;
  /** What walls are made of. The roof follows. */
  style?: StyleId;
  /** It does everything that this older piece does, and can take its place. */
  betterThan?: 'furnace' | 'chest';
  /** Won from this captain instead of built. Its comfort is the rank of the trophy. */
  wonFrom?: CaptainId;
  /** The tree that comes out of a seed. Without one it depends on the island. */
  grows?: TreeKind;
  /** Comes with a skill that the player mastered. */
  masterOf?: SkillId;
  /** Opens when every old bone stands in the village. */
  fromBones?: true;
  /** Comes with the first full page of the collection book, or with the first quarter of it. */
  fromBook?: 'page' | 'quarter';
  /** The legend that hangs here. It was caught, and costs nothing. */
  caught?: FishId;
}

/** Where each one stands in the build menu is in `buildMenu.ts`. */
/** With the first tree or rock of an island comes its house. */
const BLOSSOM: Needs = { skill: 'woodcutting', level: 40, unless: 'blossom' };
const GOLD: Needs = { skill: 'mining', level: 30, unless: 'gold' };
const CRYSTAL: Needs = { skill: 'mining', level: 40, unless: 'crystal' };

export const PIECES = {
  house: {
    name: 'House',
    kind: 'plan',
    cost: { wood: 16 },
    note: 'Choose a place first, then bring the wood',
  },
  chest: {
    name: 'Chest',
    kind: 'thing',
    cost: { wood: 8 },
    note: 'One for each campfire. All open the same storage',
  },
  furnace: { name: 'Furnace', kind: 'thing', cost: { stone: 4 }, note: 'Melts ore into bars' },
  greatfurnace: {
    name: 'Twin furnace',
    kind: 'thing',
    cost: { ember: 4, stone: 12, bar: 4 },
    betterThan: 'furnace',
    note: 'Melts two bars at once. Fits over your old furnace',
  },
  greatchest: {
    name: 'Clockwork chest',
    kind: 'thing',
    cost: { cog: 4, oak: 14, nails: 12 },
    betterThan: 'chest',
    note: 'Half as much room again. Fits over an old chest',
  },
  spiritlamp: {
    name: 'Spirit lantern',
    kind: 'thing',
    cost: { glass: 3, stone: 6, bar: 2 },
    note: 'Lights a whole camp. You work on there when tired',
  },
  trophyGrumm: {
    name: 'Trophy of Grumm',
    kind: 'hung',
    cost: {},
    wonFrom: 'grumm',
    note: 'Hang it on a wall in your house',
  },
  trophySkitter: {
    name: 'Trophy of Skitter',
    kind: 'hung',
    cost: {},
    wonFrom: 'skitter',
    note: 'Hang it on a wall in your house',
  },
  trophyWhisper: {
    name: 'Trophy of Whisper',
    kind: 'hung',
    cost: {},
    wonFrom: 'whisper',
    note: 'Hang it on a wall in your house',
  },
  catchMossback: {
    name: 'Old Mossback',
    kind: 'hung',
    cost: {},
    caught: 'mossback',
    comfort: 2,
    note: 'Hang it on a wall in your house',
  },
  catchSunscale: {
    name: 'Sunscale',
    kind: 'hung',
    cost: {},
    caught: 'sunscale',
    comfort: 2,
    note: 'Hang it on a wall in your house',
  },
  catchFrostfang: {
    name: 'Frostfang',
    kind: 'hung',
    cost: {},
    caught: 'frostfang',
    comfort: 2,
    note: 'Hang it on a wall in your house',
  },
  catchPetalqueen: {
    name: 'The Petal Queen',
    kind: 'hung',
    cost: {},
    caught: 'petalqueen',
    comfort: 2,
    note: 'Hang it on a wall in your house',
  },
  catchDeepking: {
    name: 'King of the Deep',
    kind: 'hung',
    cost: {},
    caught: 'deepking',
    comfort: 2,
    note: 'Hang it on a wall in your house',
  },
  fishpot: {
    name: 'Fish pot',
    kind: 'thing',
    cost: { willow: 6, ironbar: 1 },
    needs: { skill: 'fishing', level: 25 },
    note: 'Place it by the water. It catches fish while you are away',
  },
  saptree: {
    name: 'Syrup tree',
    kind: 'thing',
    cost: { amberwood: 4, heartwood: 1, ironbar: 1 },
    outdoors: true,
    needs: { skill: 'woodcutting', level: 35 },
    note: 'A tree with a tap. Its bucket fills with syrup while you are away',
  },
  anvil: { name: 'Anvil', kind: 'thing', cost: { stone: 4, wood: 2 }, note: 'Forges tools' },
  wall: {
    name: 'Wall',
    kind: 'edge',
    role: 'wall',
    style: 'timber',
    cost: { wood: 2 },
    note: 'Closed rooms get a roof',
  },
  door: {
    name: 'Doorway',
    kind: 'edge',
    role: 'door',
    style: 'timber',
    cost: { wood: 2 },
    note: 'A room needs one',
  },
  bed: { name: 'Bed', kind: 'thing', cost: { wood: 6 }, note: 'Makes a room a house. The first is yours' },
  campfire: {
    name: 'Campfire',
    kind: 'thing',
    cost: { wood: 4, stone: 4 },
    note: 'Start a new camp. A house with your bed comes first',
  },
  floor: {
    name: 'Floor',
    kind: 'floor',
    role: 'floor',
    style: 'timber',
    cost: { wood: 1 },
    note: 'Looks good under a roof',
  },
  seed: { name: 'Tree seed', kind: 'seed', cost: {}, note: 'Grows into a tree' },
  seedOak: {
    name: 'Oak seedling',
    kind: 'seed',
    grows: 'oak',
    cost: { oak: 1 },
    needs: { skill: 'woodcutting', level: 10 },
    note: 'A tree seed and a cutting grow into an oak',
  },
  seedWillow: {
    name: 'Willow seedling',
    kind: 'seed',
    grows: 'willow',
    cost: { willow: 1 },
    needs: { skill: 'woodcutting', level: 20 },
    note: 'A tree seed and a cutting grow into a willow',
  },
  seedAmberwood: {
    name: 'Amberwood seedling',
    kind: 'seed',
    grows: 'autumnRound',
    cost: { amberwood: 1 },
    needs: { skill: 'woodcutting', level: 30 },
    note: 'A tree seed and a cutting grow into an amber tree',
  },
  seedFrostpine: {
    name: 'Frostpine seedling',
    kind: 'seed',
    grows: 'snowPine',
    cost: { frostpine: 1 },
    needs: { skill: 'woodcutting', level: 50 },
    note: 'A tree seed and a cutting grow into a frostpine',
  },
  seedStarwood: {
    name: 'Starwood seedling',
    kind: 'seed',
    grows: 'starPine',
    cost: { starwood: 1 },
    needs: { skill: 'woodcutting', level: 60 },
    note: 'A tree seed and a cutting grow into a tree that shines at night',
  },
  fence: { name: 'Fence', kind: 'edge', cost: { wood: 1 }, note: 'Keeps things tidy' },
  field: {
    name: 'Field',
    kind: 'thing',
    // It is only earth. Farming sets how many there can be.
    cost: {},
    outdoors: true,
    note: 'Patches side by side become one field. Stand beside it to work the land',
  },
  well: {
    name: 'Well',
    kind: 'thing',
    cost: { stone: 12, wood: 6, bar: 1 },
    outdoors: true,
    needs: { skill: 'farming', level: 5 },
    note: 'Fills your watering can, close to your field',
  },
  scarecrow: {
    name: 'Scarecrow',
    kind: 'thing',
    cost: { wood: 6, wheat: 2 },
    outdoors: true,
    needs: { skill: 'farming', level: 16 },
    note: 'More crops grow perfect within eight paces',
  },
  henhouse: {
    name: 'Hen house',
    kind: 'thing',
    cost: { wood: 12, nails: 4 },
    outdoors: true,
    needs: { skill: 'farming', level: 5 },
    note: 'With a pen for wild hens. They lay eggs when their trough is full',
  },
  sheepfold: {
    name: 'Sheepfold',
    kind: 'thing',
    cost: { oak: 10, nails: 6 },
    outdoors: true,
    needs: { skill: 'farming', level: 9 },
    note: 'With a pen for wild sheep. Their wool is as good as cotton',
  },
  cowshed: {
    name: 'Cow shed',
    kind: 'thing',
    cost: { oak: 16, bronzebar: 2, nails: 6 },
    outdoors: true,
    needs: { skill: 'farming', level: 14 },
    note: 'For cows from the wild, who give milk at home',
  },
  light: {
    name: 'Lantern',
    kind: 'thing',
    cost: { wood: 2, stone: 1 },
    comfort: 1,
    note: 'Glows at night. Cosy inside',
  },
  stool: { name: 'Stool', kind: 'thing', cost: { wood: 2 }, comfort: 1, note: 'A place to sit down' },
  table: { name: 'Table', kind: 'thing', cost: { wood: 3 }, comfort: 1, note: 'Every house needs one' },
  barrel: { name: 'Barrel', kind: 'thing', cost: { wood: 3 }, comfort: 1, note: 'Smells of apples' },
  rug: { name: 'Rug', kind: 'thing', cost: { wood: 5 }, comfort: 1, note: 'Soft, and you can walk on it' },
  wallantlers: {
    name: 'Antlers',
    kind: 'hung',
    cost: { antler: 2, oak: 2 },
    comfort: 2,
    needs: { skill: 'hunting', level: 3 },
    note: 'Hang them on a wall in your house',
  },
  antlerlamp: {
    name: 'Antler candles',
    kind: 'thing',
    cost: { antler: 3, oak: 4, bronzebar: 1 },
    comfort: 2,
    needs: { skill: 'hunting', level: 6 },
    note: 'Three antlers, three small flames',
  },
  silverstag: {
    name: 'Silver antler',
    kind: 'thing',
    cost: { silverantler: 1, stone: 10 },
    comfort: 3,
    note: 'A gift from the white stag',
  },
  cowrug: {
    name: 'Cowhide rug',
    kind: 'thing',
    cost: { hide: 2 },
    comfort: 1,
    note: 'Every cow has other spots',
  },
  woolrug: {
    name: 'Sheepskin',
    kind: 'thing',
    cost: { wool: 8 },
    comfort: 2,
    note: 'So thick that feet disappear in it',
  },
  pillows: {
    name: 'Feather pillows',
    kind: 'thing',
    cost: { feather: 10, cloth: 2 },
    comfort: 2,
    note: 'A heap to fall into after a hunt',
  },
  plant: {
    name: 'Cactus',
    kind: 'thing',
    cost: { wood: 1, stone: 5 },
    comfort: 1,
    note: 'Never asks for water',
  },
  bookcase: {
    name: 'Bookcase',
    kind: 'thing',
    cost: { oak: 8, nails: 2 },
    comfort: 1,
    note: 'For long evenings',
  },
  armchair: {
    name: 'Armchair',
    kind: 'thing',
    cost: { oak: 8, nails: 2 },
    comfort: 1,
    note: 'The best seat',
  },
  banner: {
    name: 'Banner',
    kind: 'thing',
    cost: { wood: 2, bar: 1 },
    comfort: 2,
    note: 'Your own colors',
  },
  cabinet: {
    name: 'Cabinet',
    kind: 'thing',
    cost: { oak: 6, bar: 2 },
    comfort: 2,
    note: 'With copper knobs',
  },
  keg: { name: 'Keg', kind: 'thing', cost: { oak: 6, ironbar: 1 }, comfort: 2, note: 'Held by iron hoops' },
  dinner: {
    name: 'Laid table',
    kind: 'thing',
    cost: { willow: 8, ironbar: 2 },
    comfort: 2,
    note: 'Ready for guests',
  },
  candles: {
    name: 'Candle table',
    kind: 'thing',
    cost: { wood: 4, stone: 2 },
    comfort: 1,
    needs: { skill: 'building', level: 3 },
    note: 'For reading in the evening',
  },
  logs: {
    name: 'Firewood',
    kind: 'thing',
    cost: { wood: 12 },
    comfort: 1,
    needs: { skill: 'woodcutting', level: 4 },
    note: 'Ready for a cold night',
  },
  fishbarrel: {
    name: 'Fish barrel',
    kind: 'thing',
    cost: { wood: 4, fish: 5 },
    comfort: 1,
    needs: { skill: 'fishing', level: 5 },
    note: 'The catch of the day',
  },
  grindstone: {
    name: 'Grindstone',
    kind: 'thing',
    cost: { wood: 4, stone: 6, bar: 2 },
    comfort: 1,
    needs: { skill: 'smithing', level: 5 },
    note: 'Every smith wants one',
  },
  dummy: {
    name: 'Practice dummy',
    kind: 'thing',
    cost: { wood: 6, nails: 4 },
    note: 'Learn to use a sword, a bow or a staff, up to level 5',
  },
  loom: {
    name: 'Loom',
    kind: 'thing',
    cost: { oak: 12, nails: 10 },
    needs: { skill: 'crafting', level: 15 },
    note: 'Makes cloth of cotton or wool, for who casts spells',
  },
  crates: {
    name: 'Crates',
    kind: 'thing',
    cost: { wood: 8, nails: 4 },
    comfort: 1,
    needs: { skill: 'building', level: 6 },
    note: 'You never know when you need them',
  },
  trophy: {
    name: 'Shield banner',
    kind: 'thing',
    cost: { wood: 4, ironbar: 2 },
    comfort: 2,
    needs: { skill: 'combat', level: 6 },
    note: 'The colors of a fighter',
  },
  sofa: {
    name: 'Sofa',
    kind: 'thing',
    cost: { willow: 10, nails: 4 },
    comfort: 2,
    needs: { skill: 'building', level: 10 },
    note: 'Room for a friend',
  },
  lamp: {
    name: 'Floor lamp',
    kind: 'thing',
    cost: { willow: 3, ironbar: 2 },
    comfort: 2,
    needs: { skill: 'building', level: 14 },
    note: 'Soft light in a corner',
  },
  idol: {
    name: 'Golden statue',
    kind: 'thing',
    cost: { goldbar: 4, stone: 6 },
    comfort: 3,
    needs: { skill: 'smithing', level: 30 },
    note: 'Nobody knows who it is',
  },
  cluster: {
    name: 'Crystals',
    kind: 'thing',
    cost: { crystal: 8 },
    comfort: 3,
    needs: CRYSTAL,
    note: 'They shine like the north',
  },
  bonsai: {
    name: 'Blossom bonsai',
    kind: 'thing',
    cost: { blossom: 6, stone: 4 },
    comfort: 3,
    needs: BLOSSOM,
    note: 'A small tree with great patience',
  },
  treasure: {
    name: 'Treasure',
    kind: 'thing',
    cost: { amberwood: 6, goldbar: 3 },
    comfort: 3,
    needs: { skill: 'building', level: 18 },
    note: 'More than a few coins',
  },
  plush: {
    name: 'Plush chicken',
    kind: 'thing',
    cost: { wood: 6 },
    comfort: 1,
    plan: true,
    note: 'It listens to everything you say',
  },
  lavalamp: {
    name: 'Lava lamp',
    kind: 'thing',
    cost: { stone: 6, bar: 2 },
    comfort: 1,
    plan: true,
    note: 'Nobody knows how it works',
  },
  beacon: {
    name: 'Little lighthouse',
    kind: 'thing',
    cost: { wood: 8, stone: 8 },
    comfort: 1,
    plan: true,
    note: 'So you always find your bed',
  },
  parasol: {
    name: 'Parasol',
    kind: 'thing',
    cost: { wood: 6 },
    plan: true,
    note: 'Shade for a lazy afternoon',
  },
  sandcastle: {
    name: 'Sandcastle',
    kind: 'thing',
    cost: { stone: 8 },
    plan: true,
    note: 'Looks good near the sea',
  },
  cauldron: {
    name: 'Kitchen table',
    kind: 'thing',
    cost: { oak: 10, bar: 3 },
    comfort: 2,
    giftOf: 'poppy',
    note: 'Smells of soup and secrets',
  },
  workbench: {
    name: 'Workbench',
    kind: 'thing',
    cost: { oak: 10, bronzebar: 2 },
    comfort: 2,
    giftOf: 'torben',
    note: 'Everything has its place, says Torben',
  },
  gearchest: {
    name: 'Gear chest',
    kind: 'thing',
    cost: { wood: 10, nails: 8 },
    note: 'For tools, armour and jewelry. All open the same storage',
  },
  armorstand: {
    name: 'Armour stand',
    kind: 'thing',
    cost: { wood: 4 },
    comfort: 2,
    note: 'Shows a suit from your gear chest. Take it down to wear the suit again',
  },
  wheelbarrow: {
    name: 'Wheelbarrow',
    kind: 'thing',
    cost: { oak: 8, bronzebar: 1 },
    comfort: 2,
    giftOf: 'wren',
    note: 'Full of things that will grow',
  },
  modelship: {
    name: 'Model ship',
    kind: 'thing',
    cost: { willow: 6, cloth: 1, nails: 4 },
    comfort: 2,
    giftOf: 'kiri',
    note: 'The only ship of Kiri that never leaked',
  },
  goldmirror: {
    name: 'Golden mirror',
    kind: 'thing',
    cost: { goldbar: 2, crystal: 1 },
    comfort: 2,
    giftOf: 'idris',
    note: 'Idris says that it only shows your good side',
  },
  roundrug: {
    name: 'Woven rug',
    kind: 'thing',
    cost: { cloth: 3 },
    comfort: 2,
    giftOf: 'hana',
    note: 'Your name is on the inside',
  },
  mushroombasket: {
    name: 'Mushroom basket',
    kind: 'thing',
    cost: { willow: 4, wood: 2 },
    comfort: 2,
    giftOf: 'moss',
    note: 'They are still growing. Moss calls that fresh',
  },
  sled: {
    name: 'Sled',
    kind: 'thing',
    cost: { oak: 8, ironbar: 1 },
    comfort: 2,
    giftOf: 'nils',
    note: 'Faster than Nils. Most things are',
  },
  moonbasin: {
    name: 'Moon basin',
    kind: 'thing',
    cost: { stone: 12, crystal: 2 },
    comfort: 2,
    giftOf: 'runa',
    note: 'The water in it never freezes',
  },
  fourlamp: {
    name: 'Lamp of four fires',
    kind: 'thing',
    cost: { bar: 4, goldbar: 4, blossom: 4, crystal: 4 },
    comfort: 4,
    fourFires: true,
    note: 'A little of every Great Fire, for beside your bed',
  },
  elderclock: {
    name: 'Heartwood clock',
    kind: 'thing',
    cost: { heartwood: 5, oak: 4, bronzebar: 1 },
    comfort: 2,
    needs: { skill: 'woodcutting', level: 25 },
    note: 'It ticks as slowly as the tree grew',
  },
  mushroomlamp: {
    name: 'Mushroom lamp',
    kind: 'thing',
    cost: { mushroom: 6, heartwood: 1 },
    comfort: 1,
    needs: { skill: 'woodcutting', level: 25 },
    note: 'Three caps that glow in the dark',
  },
  crystalcase: {
    name: 'Crystal case',
    kind: 'thing',
    cost: { heartwood: 2, oak: 6, nails: 6 },
    comfort: 2,
    needs: { skill: 'mining', level: 25 },
    note: 'Every kind of crystal that you find gets a place in it',
  },
  tuskarch: {
    name: 'Mammoth gate',
    kind: 'thing',
    cost: { stone: 20, oak: 8 },
    outdoors: true,
    fromBones: true,
    note: 'Two great tusks with a lantern between them. Walk right through',
  },
  /** They tell what the player did, and give nothing else. So they have no comfort, and are no furniture for the book. */
  showcase: {
    name: 'Collector’s cabinet',
    kind: 'thing',
    cost: { wood: 16, nails: 8 },
    fromBook: 'page',
    note: 'Every full page of your book puts something on its shelves',
  },
  statue: {
    name: 'Your statue',
    kind: 'thing',
    cost: { stone: 30 },
    fromBook: 'quarter',
    note: 'Stone at first. It becomes bronze, silver and gold as your book fills up',
  },
  bannerWoodcutting: {
    name: 'Banner of woodcutting',
    kind: 'thing',
    cost: { wood: 10, goldbar: 2 },
    masterOf: 'woodcutting',
    note: 'It tells everybody what you are a master of',
  },
  bannerMining: {
    name: 'Banner of mining',
    kind: 'thing',
    cost: { wood: 10, goldbar: 2 },
    masterOf: 'mining',
    note: 'It tells everybody what you are a master of',
  },
  bannerSmelting: {
    name: 'Banner of smelting',
    kind: 'thing',
    cost: { wood: 10, goldbar: 2 },
    masterOf: 'smelting',
    note: 'It tells everybody what you are a master of',
  },
  bannerSmithing: {
    name: 'Banner of smithing',
    kind: 'thing',
    cost: { wood: 10, goldbar: 2 },
    masterOf: 'smithing',
    note: 'It tells everybody what you are a master of',
  },
  bannerBuilding: {
    name: 'Banner of building',
    kind: 'thing',
    cost: { wood: 10, goldbar: 2 },
    masterOf: 'building',
    note: 'It tells everybody what you are a master of',
  },
  bannerFarming: {
    name: 'Banner of farming',
    kind: 'thing',
    cost: { wood: 10, goldbar: 2 },
    masterOf: 'farming',
    note: 'It tells everybody what you are a master of',
  },
  bannerFishing: {
    name: 'Banner of fishing',
    kind: 'thing',
    cost: { wood: 10, goldbar: 2 },
    masterOf: 'fishing',
    note: 'It tells everybody what you are a master of',
  },
  bannerHunting: {
    name: 'Banner of hunting',
    kind: 'thing',
    cost: { wood: 10, goldbar: 2 },
    masterOf: 'hunting',
    note: 'It tells everybody what you are a master of',
  },
  bannerCooking: {
    name: 'Banner of cooking',
    kind: 'thing',
    cost: { wood: 10, goldbar: 2 },
    masterOf: 'cooking',
    note: 'It tells everybody what you are a master of',
  },
  bannerCarrying: {
    name: 'Banner of strength',
    kind: 'thing',
    cost: { wood: 10, goldbar: 2 },
    masterOf: 'carrying',
    note: 'It tells everybody what you are a master of',
  },
  bannerCrafting: {
    name: 'Banner of crafting',
    kind: 'thing',
    cost: { wood: 10, goldbar: 2 },
    masterOf: 'crafting',
    note: 'It tells everybody what you are a master of',
  },
  bannerCombat: {
    name: 'Banner of combat',
    kind: 'thing',
    cost: { wood: 10, goldbar: 2 },
    masterOf: 'combat',
    note: 'It tells everybody what you are a master of',
  },
  bannerSwords: {
    name: 'Banner of swords',
    kind: 'thing',
    cost: { wood: 10, goldbar: 2 },
    masterOf: 'swords',
    note: 'It tells everybody what you are a master of',
  },
  bannerArchery: {
    name: 'Banner of archery',
    kind: 'thing',
    cost: { wood: 10, goldbar: 2 },
    masterOf: 'archery',
    note: 'It tells everybody what you are a master of',
  },
  bannerMagic: {
    name: 'Banner of magic',
    kind: 'thing',
    cost: { wood: 10, goldbar: 2 },
    masterOf: 'magic',
    note: 'It tells everybody what you are a master of',
  },
  wallOak: {
    name: 'Oak wall',
    kind: 'edge',
    role: 'wall',
    style: 'oak',
    cost: { oak: 2, nails: 1 },
    needs: { skill: 'woodcutting', level: 10 },
    note: 'Place it over an old wall to change it',
  },
  doorOak: {
    name: 'Oak doorway',
    kind: 'edge',
    role: 'door',
    style: 'oak',
    cost: { oak: 2, nails: 1 },
    needs: { skill: 'woodcutting', level: 10 },
    note: 'Place it over an old doorway to change it',
  },
  floorOak: {
    name: 'Oak floor',
    kind: 'floor',
    role: 'floor',
    style: 'oak',
    cost: { oak: 1 },
    needs: { skill: 'woodcutting', level: 10 },
    note: 'Place it over an old floor to change it',
  },
  wallWillow: {
    name: 'Willow wall',
    kind: 'edge',
    role: 'wall',
    style: 'willow',
    cost: { willow: 2, nails: 1 },
    needs: { skill: 'woodcutting', level: 20 },
    note: 'Place it over an old wall to change it',
  },
  doorWillow: {
    name: 'Willow doorway',
    kind: 'edge',
    role: 'door',
    style: 'willow',
    cost: { willow: 2, nails: 1 },
    needs: { skill: 'woodcutting', level: 20 },
    note: 'Place it over an old doorway to change it',
  },
  floorWillow: {
    name: 'Willow floor',
    kind: 'floor',
    role: 'floor',
    style: 'willow',
    cost: { willow: 1 },
    needs: { skill: 'woodcutting', level: 20 },
    note: 'Place it over an old floor to change it',
  },
  wallAmberwood: {
    name: 'Amberwood wall',
    kind: 'edge',
    role: 'wall',
    style: 'amberwood',
    cost: { amberwood: 2, nails: 1 },
    needs: { skill: 'woodcutting', level: 30 },
    note: 'Place it over an old wall to change it',
  },
  doorAmberwood: {
    name: 'Amberwood doorway',
    kind: 'edge',
    role: 'door',
    style: 'amberwood',
    cost: { amberwood: 2, nails: 1 },
    needs: { skill: 'woodcutting', level: 30 },
    note: 'Place it over an old doorway to change it',
  },
  floorAmberwood: {
    name: 'Amberwood floor',
    kind: 'floor',
    role: 'floor',
    style: 'amberwood',
    cost: { amberwood: 1 },
    needs: { skill: 'woodcutting', level: 30 },
    note: 'Place it over an old floor to change it',
  },
  floorStone: {
    name: 'Stone floor',
    kind: 'floor',
    role: 'floor',
    style: 'stone',
    cost: { stone: 1 },
    needs: { skill: 'mining', level: 4 },
    note: 'Also makes a good path',
  },
  wallStone: {
    name: 'Stone wall',
    kind: 'edge',
    role: 'wall',
    style: 'stone',
    cost: { stone: 3 },
    needs: { skill: 'mining', level: 8 },
    note: 'Place it over an old wall to change it',
  },
  doorStone: {
    name: 'Stone doorway',
    kind: 'edge',
    role: 'door',
    style: 'stone',
    cost: { stone: 3 },
    needs: { skill: 'mining', level: 8 },
    note: 'Place it over an old doorway to change it',
  },
  wallBlossom: {
    name: 'Blossom wall',
    kind: 'edge',
    role: 'wall',
    style: 'blossom',
    cost: { blossom: 2 },
    needs: BLOSSOM,
    note: 'Place it over an old wall to change it',
  },
  doorBlossom: {
    name: 'Blossom door',
    kind: 'edge',
    role: 'door',
    style: 'blossom',
    cost: { blossom: 2 },
    needs: BLOSSOM,
    note: 'Place it over an old doorway to change it',
  },
  floorBlossom: {
    name: 'Blossom floor',
    kind: 'floor',
    role: 'floor',
    style: 'blossom',
    cost: { blossom: 1 },
    needs: BLOSSOM,
    note: 'Place it over an old floor to change it',
  },
  wallGolden: {
    name: 'Golden wall',
    kind: 'edge',
    role: 'wall',
    style: 'golden',
    cost: { stone: 2, gold: 1 },
    needs: GOLD,
    note: 'Place it over an old wall to change it',
  },
  doorGolden: {
    name: 'Golden door',
    kind: 'edge',
    role: 'door',
    style: 'golden',
    cost: { stone: 2, gold: 1 },
    needs: GOLD,
    note: 'Place it over an old doorway to change it',
  },
  floorGolden: {
    name: 'Golden floor',
    kind: 'floor',
    role: 'floor',
    style: 'golden',
    cost: { stone: 1, gold: 1 },
    needs: GOLD,
    note: 'Place it over an old floor to change it',
  },
  wallIce: {
    name: 'Ice wall',
    kind: 'edge',
    role: 'wall',
    style: 'ice',
    cost: { stone: 2, crystal: 1 },
    needs: CRYSTAL,
    note: 'Place it over an old wall to change it',
  },
  doorIce: {
    name: 'Ice doorway',
    kind: 'edge',
    role: 'door',
    style: 'ice',
    cost: { stone: 2, crystal: 1 },
    needs: CRYSTAL,
    note: 'Place it over an old doorway to change it',
  },
  floorIce: {
    name: 'Ice floor',
    kind: 'floor',
    role: 'floor',
    style: 'ice',
    cost: { stone: 1, crystal: 1 },
    needs: CRYSTAL,
    note: 'Place it over an old floor to change it',
  },
  wallFrostpine: {
    name: 'Frostpine wall',
    kind: 'edge',
    role: 'wall',
    style: 'frostpine',
    cost: { frostpine: 2, nails: 1 },
    needs: { skill: 'woodcutting', level: 50 },
    note: 'Place it over an old wall to change it',
  },
  doorFrostpine: {
    name: 'Frostpine doorway',
    kind: 'edge',
    role: 'door',
    style: 'frostpine',
    cost: { frostpine: 2, nails: 1 },
    needs: { skill: 'woodcutting', level: 50 },
    note: 'Place it over an old doorway to change it',
  },
  floorFrostpine: {
    name: 'Frostpine floor',
    kind: 'floor',
    role: 'floor',
    style: 'frostpine',
    cost: { frostpine: 1 },
    needs: { skill: 'woodcutting', level: 50 },
    note: 'Place it over an old floor to change it',
  },
  wallStarwood: {
    name: 'Starwood wall',
    kind: 'edge',
    role: 'wall',
    style: 'starwood',
    cost: { starwood: 2, nails: 1 },
    needs: { skill: 'woodcutting', level: 60 },
    note: 'Place it over an old wall to change it',
  },
  doorStarwood: {
    name: 'Starwood doorway',
    kind: 'edge',
    role: 'door',
    style: 'starwood',
    cost: { starwood: 2, nails: 1 },
    needs: { skill: 'woodcutting', level: 60 },
    note: 'Place it over an old doorway to change it',
  },
  floorStarwood: {
    name: 'Starwood floor',
    kind: 'floor',
    role: 'floor',
    style: 'starwood',
    cost: { starwood: 1 },
    needs: { skill: 'woodcutting', level: 60 },
    note: 'Place it over an old floor to change it',
  },
} satisfies Record<string, Piece>;
export type PieceId = keyof typeof PIECES;
export const PIECE_IDS = Object.keys(PIECES) as PieceId[];
export const pieceInfo = (id: PieceId): Piece => PIECES[id];
/** The wall of a style, and what it takes to build a house of it. */
export const wallOf = (style: StyleId): PieceId =>
  PIECE_IDS.find((id) => roleOf(id) === 'wall' && pieceInfo(id).style === style)!;
export const roleOf = (id: PieceId) => pieceInfo(id).role;
/** The same part of a house in another style can take its place, wherever it stands. */
export const restyles = (id: PieceId, old: PieceId) =>
  id !== old && ((!!roleOf(id) && roleOf(id) === roleOf(old)) || pieceInfo(id).betterThan === old);
/** Whether a piece does what another one does: a twin furnace is a furnace too. */
export const worksAs = (id: PieceId, as: PieceId) => id === as || pieceInfo(id).betterThan === as;
/** Parts of a house that are not made of plain wood. */
export const STYLED = PIECE_IDS.filter((id) => (pieceInfo(id).style ?? 'timber') !== 'timber');

/** Everything that only makes a house more comfortable. */
export const FURNITURE = PIECE_IDS.filter((id) => pieceInfo(id).comfort);

/** From the captains of the dungeons, for on a wall. */
export const TROPHIES = PIECE_IDS.filter((id) => pieceInfo(id).wonFrom);
export const trophyOf = (captain: CaptainId) => TROPHIES.find((id) => pieceInfo(id).wonFrom === captain)!;
/** The legends of the islands, for on a wall. They count as furniture. */
export const CATCH_TROPHIES = PIECE_IDS.filter((id) => pieceInfo(id).caught);
/** What needs a part that only a captain has. */
export const RARE_PIECES = PIECE_IDS.filter((id) => PART_IDS.some((part) => pieceInfo(id).cost[part]));

/** One for every skill. They share a card in the build menu, as the styles of a wall do. */
export const MASTER_BANNERS = PIECE_IDS.filter((id) => pieceInfo(id).masterOf);

const SLIM: readonly PieceId[] = [
  'light',
  'banner',
  'stool',
  'plant',
  'trophy',
  'lamp',
  'bonsai',
  'idol',
  'plush',
  'lavalamp',
  'parasol',
  'spiritlamp',
  'scarecrow',
  'armorstand',
  'mushroomlamp',
  ...MASTER_BANNERS,
];
/** Slim things leave more room to walk past, and nobody walks around a rug or a field. */
export const pieceRadius = (id: PieceId) =>
  id === 'rug' ||
  id === 'cowrug' ||
  id === 'woolrug' ||
  id === 'roundrug' ||
  id === 'field' ||
  id === 'tuskarch'
    ? 0
    : SLIM.includes(id)
      ? 0.35
      : 0.78;

/** What can be built at a campfire before the player has a house with a bed there. */
export const HOUSE_PIECES = PIECE_IDS.filter((id) => id === 'house' || id === 'bed' || roleOf(id));
/** What build mode shows until the player's first bed stands. The rest would only be in the way. */
export const FIRST_PIECES: readonly PieceId[] = ['house', 'wall', 'door', 'bed'];
export const CAMPFIRE = {
  /** How far from a new campfire the player can build. */
  radius: 14,
  /** Every item makes that a little more. */
  perItem: 0.3,
  /** Something older that stands just outside still belongs to the camp. */
  joins: 2,
  /** Paces between the ground of one camp and the fire of the next. */
  apart: 8,
};
