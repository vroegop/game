import { CHAPTERS } from './chapters';
import { ENTRY_IDS, stageSize } from './collection';
import { SKILL_IDS } from './skills';
import { SMELT } from './crafting';
import type { CropId } from './farming';
import { folkInfo, folkOf, type FolkId } from './folk';
import { GREAT_FIRES } from './greatFire';
import { BONE_IDS, CURIO_IDS, FIND_LEVELS, MINERAL_IDS } from './finds';
import type { LandmarkId } from './regions';
import { REPAIRS } from './repairs';
import { ROCKS, TIMBER, type RockKind } from './gathering';
import { WOOD_IDS, type WoodId } from './goods';
import type { IsleId } from './sailing';
import { VILLAGE, VILLAGE_STEPS } from './village';
import type { RankId, WeaponId } from './fighting';

const woodLevel = (id: WoodId) => `woodcutting level ${TIMBER[id].needs?.level}`;
const rockLevel = (id: RockKind) => `mining level ${ROCKS[id].needs?.level}`;

/** Things the player does that quests count. They count from the start, also when no quest asks for them yet. */
export type DeedId =
  | 'flint'
  | 'tree'
  | 'pick'
  | 'stone'
  | 'chest'
  | 'room'
  | 'bed'
  | 'sleep'
  /** Ways down that are clear, the hardest dungeon that was beaten, how many different ones, and every time. */
  | 'cleared'
  | 'dungeon'
  | 'dungeons'
  | 'delves'
  /** Skeletons that a cask ran over, and great casks that Grumm broke. */
  | 'bowled'
  | 'tun'
  /** Entrances that were seen. */
  | 'dungeonsfound'
  /** Things forged for people in Torben's book, and those that were exactly what they wished for. */
  | 'order'
  | 'pleased'
  | 'bar'
  | 'forge'
  /** Upgraded the queue of the furnace, and built a second one. */
  | 'largerfurnace'
  | 'secondfurnace'
  | 'betteranvil'
  | 'tin'
  | 'forge:bronze'
  | 'iron'
  /** Each part of a suit of iron or better. */
  | 'armor'
  /** Forged a ring or a necklace, sold an item, and put a suit on a stand. */
  | 'jewel'
  | 'sell'
  | 'stand'
  /** The first of each material of the far islands, and the first gear made of it. */
  | 'blossom'
  | 'oak'
  | 'willow'
  | 'amberwood'
  | 'gold'
  | 'crystal'
  | 'forge:steel'
  | 'forge:froststeel'
  | 'frostpine'
  | 'starwood'
  | 'star'
  | 'forge:embersteel'
  | 'forge:starmetal'
  /** Nails that were forged. */
  | 'nails'
  /** Gave a wall another style. */
  | 'restyle'
  | 'seed'
  | 'plant'
  | 'upgrade'
  /** Promised someone a home. */
  | 'meet'
  | 'helper'
  /** Sent a helper out to fetch something. */
  | 'errand'
  | 'furnish'
  | 'string'
  | 'fish'
  | 'eat'
  | 'cooking'
  | 'landmark'
  /** Old stones that light up. */
  | 'waystone'
  /** Found one landmark, and steps of its repair. */
  | `found:${LandmarkId}`
  | `mend:${LandmarkId}`
  /** Sent someone into the Deep Mine, emptied the cart, set a stone in jewelry, and layers that are open. */
  | 'miners'
  | 'cart'
  | 'setstone'
  | 'layer'
  /** Landmarks that work again. */
  | 'repaired'
  /** Steps of the Great Fire, neighbours that the player met and gave a home, and requests from the board. */
  | 'fire'
  | `fire:${IsleId}`
  /** Found the Great Fire of a far island, and has a house with a bed there. */
  | `ruin:${IsleId}`
  | `settle:${IsleId}`
  /** Great Fires that burn. */
  | 'allfires'
  | `met:${FolkId}`
  | `home:${FolkId}`
  | 'favor'
  /** The most hearts of one neighbour, and neighbours with all of them. */
  | 'hearts'
  | 'bestfriends'
  | 'dock'
  | 'islet'
  | 'sailboat'
  | 'brig'
  /** Upgraded a boat, and steps of the breakwater. */
  | 'outfit'
  | 'harbor'
  | 'isle'
  | 'seafish'
  /** Caught something by watching the float. */
  | 'float'
  /** Struck hot metal on gold, and forged something fine, or a masterpiece. */
  | 'goodblow'
  | 'fine'
  | 'masterpiece'
  /** Caught a legend of an island. */
  | 'legend'
  /** Woke up after a storm, met the trader, and got a treasure map. */
  | 'storm'
  | 'trader'
  /** Found the trading village. */
  | 'village'
  | 'treasuremap'
  /** Opened something on the beach, swapped something, and dug up a treasure. */
  | 'salvage'
  | 'trade'
  | 'dig'
  /** Made a hoe, built field beds, harvested beds, and what grew in them. */
  | 'hoe'
  | 'field'
  /** Picked a wild crop. */
  | 'wild'
  | 'milk'
  | 'cow'
  /** Went on a hunt, and what an arrow hit there. The white stag bowed. */
  | 'hunt'
  | 'hunthen'
  | 'huntsheep'
  | 'deer'
  | 'stag'
  | 'whitestag'
  /** Animals at home: their houses, what they gave, one from the wild, a young one, and the most hearts of one. */
  | 'henhouse'
  | 'egg'
  | 'wool'
  | 'homecow'
  | 'catchhen'
  | 'catchsheep'
  | 'keeper'
  | 'young'
  | 'bond'
  | 'watered'
  | 'harvest'
  | `grew:${CropId}`
  | 'perfect'
  /** The farming level, and meals of the harvest. */
  | 'farming'
  | 'soup'
  | 'bread'
  /** Captains that were beaten, those at their strongest, trophies on a wall, and pieces made of their parts. */
  | 'captains'
  | 'golden'
  | 'hang'
  | 'rare'
  /** Made a bow, arrows, a needle, and the parts of a suit of leather. */
  | 'bow'
  | 'arrows'
  | 'feathered'
  | 'needle'
  | 'leather'
  | 'staff'
  | 'runes'
  | 'cloth'
  | 'robe'
  /** Beat a skeleton with what it fears. */
  | 'feared'
  /** Skeletons that were beaten, by kind. */
  | `slay:${RankId}`
  /** With a weapon: everybody who fell, captains, and those who fear it. And perfect strikes. */
  | `by:${WeaponId}`
  | `boss:${WeaponId}`
  | `fears:${WeaponId}`
  | 'perfectblow'
  /** Only for the mastery of a skill: loads of rock, bars, meals that were cooked, pieces that were brought home, and catches in a row. */
  | 'load'
  | 'bars'
  | 'goldbars'
  | 'starbars'
  | 'cooked'
  | 'hauled'
  | 'streak'
  /** Tapped a tree that shakes, and a piece with a crack. Used a keg of powder. */
  | 'cleanfall'
  | 'glintbreak'
  | 'blast'
  /** Trees with something in them, and how many of the old things. */
  | 'bees'
  | 'nest'
  | 'hollow'
  | 'curio'
  /** Emptied a bucket of syrup, cut heartwood, and found elder trees. */
  | 'syrup'
  | 'heartwood'
  | 'elders'
  /** A round stone fell out of a deposit, was opened, and kinds of crystals. */
  | 'geode'
  | 'opened'
  | 'minerals'
  /** Saw old bones in the ground, and parts that stand in the village. */
  | 'bonesseen'
  | 'bones'
  /** Kinds of meals, things and full pages in the book, and skills with a cape and with all stars. */
  | 'meals'
  | 'collected'
  | 'pages'
  | 'capes'
  | 'masters';
/** For these the highest number counts, and not the sum. */
export const BEST_DEEDS: readonly DeedId[] = [
  'cleared',
  'dungeon',
  'dungeons',
  'dungeonsfound',
  'order',
  'pleased',
  'captains',
  'golden',
  'meet',
  'helper',
  'furnish',
  'cooking',
  'farming',
  'landmark',
  'waystone',
  'mend:lighthouse',
  'mend:mill',
  'mend:oak',
  'mend:mine',
  'mend:wreck',
  'repaired',
  'layer',
  'fire',
  'fire:golden',
  'fire:blossom',
  'fire:frost',
  'allfires',
  'hearts',
  'bestfriends',
  'islet',
  'isle',
  'streak',
  'curio',
  'elders',
  'minerals',
  'bones',
  'meals',
  'collected',
  'pages',
  'capes',
  'masters',
];

/** In the order of the quest list: what brings the player further comes first. */
export const QUEST_GROUPS = {
  start: 'The first day',
  craft: 'Craft',
  fire: 'The Great Fire',
  golden: 'The Golden Coast',
  blossom: 'Blossom Isle',
  frost: 'Frostfell',
  farm: 'The fields',
  explore: 'Explore',
  mend: 'Landmarks to repair',
  home: 'Home',
  hunt: 'The hunt',
  wild: 'Dungeons',
  river: 'River and kitchen',
  finds: 'Woods and stone',
  glory: 'Mastery and your book',
} as const;
export type QuestGroup = keyof typeof QUEST_GROUPS;

interface QuestInfo {
  group: QuestGroup;
  icon: string;
  text: string;
  /** How to do it, for the quest list. */
  hint: string;
  deed: DeedId;
  of?: number;
  /** Opens after this quest. */
  after?: string;
  /** Opens after this deed too. */
  needs?: DeedId;
  gems?: number;
  /** Something else that the player gets out of it. */
  gives?: string;
}

/** What there is to do for the Great Fire of a far island, in this order. */
export const FIRE_QUESTS = [
  'find',
  'settle',
  'clear',
  'hearth',
  'meet1',
  'home1',
  'build',
  'meet2',
  'home2',
  'crown',
  'pyre',
  'light',
] as const;
export type FireQuest = (typeof FIRE_QUESTS)[number];
export type FarQuestId = `${IsleId}:${FireQuest}`;
/** Their pictures on the interface. */
const FIRE_ICONS = { golden: 'sunbowl', blossom: 'lanterntree', frost: 'icecrown' } as const;
type FireIcon = (typeof FIRE_ICONS)[IsleId] | FolkId | 'house';
/** The quests that a far island has. They only differ in what the data of its fire and its neighbours say. */
function questsOf<Isle extends IsleId>(
  isle: Isle,
  where: string,
): Record<`${Isle}:${FireQuest}`, QuestInfo & { icon: FireIcon }> {
  const { name, steps, gives } = GREAT_FIRES[isle];
  const [one, two] = folkOf(isle) as [FolkId, FolkId];
  const icon = FIRE_ICONS[isle];
  const step = (index: number, gems: number, more?: string) => ({
    icon,
    text: steps[index]!.text,
    deed: `fire:${isle}` as const,
    of: index + 1,
    gems,
    ...(more ? { gives: more } : {}),
  });
  const meet = (id: FolkId) => ({
    icon: id,
    text: `Meet the ${folkInfo(id).craft.toLowerCase()}`,
    hint: folkInfo(id).meets,
    deed: `met:${id}` as const,
  });
  const home = (id: FolkId) => ({
    icon: id,
    text: `Give ${folkInfo(id).name} a home`,
    hint: folkInfo(id).wants,
    deed: `home:${id}` as const,
    gems: 10,
  });
  const bring = 'Your ship brings what the isle does not have';
  const quests: Record<FireQuest, Omit<QuestInfo & { icon: FireIcon }, 'group'>> = {
    find: { icon, text: `Find ${lower(name)}`, hint: where, deed: `ruin:${isle}`, gems: 5 },
    settle: {
      icon: 'house',
      text: `Make a home on ${GREAT_FIRES[isle].isle}`,
      hint: 'A house with your bed beside a campfire. A chest there helps a lot',
      deed: `settle:${isle}`,
      gems: 5,
    },
    clear: { ...step(0, 5), hint: 'Stand beside it and use the button' },
    hearth: { ...step(1, 10, 'The first neighbour here'), hint: 'Bring stone and wood, as much as you can' },
    meet1: meet(one),
    home1: home(one),
    build: { ...step(2, 15, 'The second neighbour here'), hint: bring },
    meet2: meet(two),
    home2: home(two),
    crown: { ...step(3, 20), hint: bring },
    pyre: { ...step(4, 20), hint: bring },
    light: { ...step(5, 60, gives), hint: 'Everyone on the isle is waiting for you' },
  };
  const list = FIRE_QUESTS.map((id, i) => [
    `${isle}:${id}`,
    { group: isle, after: i ? `${isle}:${FIRE_QUESTS[i - 1]!}` : 'light', ...quests[id] },
  ]);
  return Object.fromEntries(list) as Record<`${Isle}:${FireQuest}`, QuestInfo & { icon: FireIcon }>;
}
const lower = (text: string) => text.replace(/^The/, 'the');

/**
 * The first day is a chain that teaches the game. The first night opens the rest, in any order.
 * When a quest is done, `QUEST_PATH` says what is next, unless the player picks another.
 */
export const QUESTS = {
  flint: {
    group: 'start',
    icon: 'flint',
    text: 'Find flint by the river',
    hint: 'It lies on the bank',
    deed: 'flint',
  },
  tree: {
    group: 'start',
    after: 'flint',
    icon: 'tree',
    text: 'Fell a tree with the flint',
    hint: 'Stand beside it and let go',
    deed: 'tree',
  },
  pick: {
    group: 'start',
    after: 'tree',
    icon: 'pick1',
    text: 'Make a pickaxe',
    hint: 'One flint and two wood',
    deed: 'pick',
  },
  stone: {
    group: 'start',
    after: 'pick',
    icon: 'stone',
    text: 'Break a grey rock',
    hint: 'Stand beside it and let go',
    deed: 'stone',
  },
  room: {
    group: 'start',
    after: 'stone',
    icon: 'house',
    text: 'Build your first house',
    hint: 'Choose a place, then bring wood to it',
    deed: 'room',
  },
  bed: {
    group: 'start',
    after: 'room',
    icon: 'bed',
    text: 'Put your bed inside',
    hint: 'This house is yours',
    deed: 'bed',
  },
  chest: {
    group: 'start',
    after: 'bed',
    icon: 'chest',
    text: 'Build a chest',
    hint: 'It holds more of everything',
    deed: 'chest',
  },
  sleep: {
    group: 'start',
    after: 'chest',
    icon: 'bed',
    text: 'Sleep in your bed',
    hint: 'Stand beside it and tap Sleep',
    deed: 'sleep',
  },

  meet: {
    group: 'home',
    after: 'sleep',
    icon: 'fern',
    text: 'Find out whose smoke that is',
    hint: 'It rises from the Whispering Pines, not far from your camp',
    deed: 'meet',
  },
  helper: {
    group: 'home',
    after: 'sleep',
    needs: 'meet',
    icon: 'fern',
    text: 'Build a home for Fern',
    hint: 'Walls, a doorway and a bed',
    deed: 'helper',
    gives: 'A helper',
  },
  errand: {
    group: 'home',
    after: 'helper',
    icon: 'basket',
    text: 'Ask Fern to fetch something',
    hint: 'Walk up to Fern, and choose what to bring',
    deed: 'errand',
    gems: 2,
  },
  rubble: {
    group: 'wild',
    after: 'sleep',
    icon: 'dungeon',
    text: 'Clear the way down to the cellar',
    hint: 'A small skeleton shows up at your camp now and then. Follow it. Somebody clears the rubble for you',
    deed: 'cleared',
    gives: 'The Rattling Cellar',
  },
  dungeon1: {
    group: 'wild',
    after: 'rubble',
    icon: 'sabre',
    text: 'Beat the Rattling Cellar',
    hint: 'Its captain waits in the last room. Step out of the red before a blow falls',
    deed: 'dungeon',
    gems: 5,
    gives: 'A trophy',
  },
  smelt: {
    group: 'craft',
    after: 'sleep',
    icon: 'bar',
    text: 'Smelt five copper bars',
    hint: 'Build a furnace and bring it ore and wood',
    deed: 'bar',
    of: 5,
    gems: 3,
  },
  forge: {
    group: 'craft',
    after: 'smelt',
    icon: 'anvil',
    text: 'Forge something from copper',
    hint: 'Build an anvil and choose what to make',
    deed: 'forge',
    gems: 5,
  },
  embers: {
    group: 'fire',
    after: 'forge',
    icon: 'greatfire',
    text: 'Clear the old Great Fire',
    hint: 'A village stood around it once. The ruin is right beside your camp',
    deed: 'fire',
    gems: 3,
  },
  hearth: {
    group: 'fire',
    after: 'embers',
    icon: 'greatfire',
    text: 'Rebuild the hearth',
    hint: 'Bring stone and wood, as much as you can carry at a time',
    deed: 'fire',
    of: 2,
    gems: 5,
    gives: 'The first neighbour',
  },
  meetPoppy: {
    group: 'fire',
    after: 'hearth',
    icon: 'poppy',
    text: 'See who came back',
    hint: 'New smoke rises from the meadows near the mill',
    deed: 'met:poppy',
  },
  homePoppy: {
    group: 'fire',
    after: 'meetPoppy',
    icon: 'poppy',
    text: 'Give Poppy a home',
    hint: 'A house with a bed, a table and a stool',
    deed: 'home:poppy',
    gems: 5,
    gives: 'A meal every morning',
  },
  favor: {
    group: 'fire',
    after: 'homePoppy',
    icon: 'board',
    text: 'Fill a request on the board',
    hint: 'It stands beside the Great Fire. Requests wait as long as you like',
    deed: 'favor',
    gems: 3,
  },
  bowl: {
    group: 'fire',
    after: 'homePoppy',
    icon: 'greatfire',
    text: 'Forge a bowl for the fire',
    hint: 'Bring stone and copper bars to the Great Fire',
    deed: 'fire',
    of: 3,
    gems: 5,
    gives: 'The second neighbour',
  },
  meetTorben: {
    group: 'fire',
    after: 'bowl',
    icon: 'torben',
    text: 'Meet the smith of old',
    hint: 'New smoke rises from the Highlands, where the iron lies',
    deed: 'met:torben',
  },
  homeTorben: {
    group: 'fire',
    after: 'meetTorben',
    icon: 'torben',
    text: 'Give Torben a home',
    hint: 'A house with stone walls, a bed and a grindstone',
    deed: 'home:torben',
    gems: 5,
    gives: 'Bars every morning',
  },
  order: {
    group: 'craft',
    after: 'homeTorben',
    icon: 'orderbook',
    text: 'Make something from Torben’s book',
    hint: 'People write in it what they want. It is at every anvil',
    deed: 'order',
    gems: 5,
  },
  pleased: {
    group: 'craft',
    after: 'order',
    icon: 'orderbook',
    text: 'Please 6 people in Torben’s book',
    hint: 'Choose what makes both wishes come true, and strike when it is gold',
    deed: 'pleased',
    of: 6,
    gems: 15,
  },
  pillars: {
    group: 'fire',
    after: 'homeTorben',
    icon: 'greatfire',
    text: 'Raise the four pillars',
    hint: 'Bring stone and bronze bars to the Great Fire',
    deed: 'fire',
    of: 4,
    gems: 10,
    gives: 'The third neighbour',
  },
  meetWren: {
    group: 'fire',
    after: 'pillars',
    icon: 'wren',
    text: 'Find the gardener',
    hint: 'New smoke rises from the woods on the way to the Great Oak',
    deed: 'met:wren',
  },
  homeWren: {
    group: 'fire',
    after: 'meetWren',
    icon: 'wren',
    text: 'Give Wren a home',
    hint: 'A house close to water, with a bed, a cactus and a rug',
    deed: 'home:wren',
    gems: 5,
    gives: 'Tree seeds every morning',
  },
  pyre: {
    group: 'fire',
    after: 'homeWren',
    icon: 'greatfire',
    text: 'Stack wood for the Great Fire',
    hint: 'A lot of wood, and iron bars to hold it',
    deed: 'fire',
    of: 5,
    gems: 10,
  },
  light: {
    group: 'fire',
    after: 'pyre',
    icon: 'greatfire',
    text: 'Light the Great Fire',
    hint: 'The whole village is waiting for you',
    deed: 'fire',
    of: 6,
    gems: 30,
    gives: 'Longer days, and an isle without mist',
  },
  favors: {
    group: 'fire',
    after: 'favor',
    icon: 'board',
    text: 'Fill twenty requests',
    hint: 'Each neighbour pins a new one to the board in the morning',
    deed: 'favor',
    of: 20,
    gems: 15,
  },
  friend: {
    group: 'fire',
    after: 'favor',
    icon: 'heart',
    text: 'Win a best friend',
    hint: 'Five hearts with one neighbour. Requests from the board bring you closer',
    deed: 'hearts',
    of: 5,
    gems: 10,
  },
  friends: {
    group: 'fire',
    after: 'friend',
    needs: 'home:wren',
    icon: 'heart',
    text: 'Win three best friends',
    hint: 'Five hearts with each of them, on any isle',
    deed: 'bestfriends',
    of: 3,
    gems: 50,
  },
  fourfires: {
    group: 'fire',
    after: 'light',
    icon: 'greatfire',
    text: 'Light all four Great Fires',
    hint: 'One on every large island. The book of fires tells their story',
    deed: 'allfires',
    of: 4,
    gems: 50,
    gives: 'Even longer days',
  },
  allfriends: {
    group: 'fire',
    after: 'friends',
    needs: 'home:runa',
    icon: 'heart',
    text: 'Be best friends with all nine',
    hint: 'Every neighbour of every isle',
    deed: 'bestfriends',
    of: 9,
    gems: 150,
  },
  ...questsOf('golden', 'Below the sand of the Golden Coast, at the left of the map. It takes a sailboat'),
  ...questsOf('blossom', 'Between the roots of Blossom Isle, at the bottom of the map. It takes a sailboat'),
  ...questsOf('frost', 'In the ice of Frostfell, at the top of the map. It takes a sailboat'),
  hoe: {
    group: 'farm',
    after: 'forge',
    icon: 'hoe2',
    text: 'Forge a hoe',
    hint: 'At the anvil, from copper and wood. A watering can comes with it',
    deed: 'hoe',
    gives: 'A new skill: farming',
  },
  field: {
    group: 'farm',
    after: 'hoe',
    icon: 'field',
    text: 'Dig three patches of field',
    hint: 'Close to your fire, side by side. Near the river is handy',
    deed: 'field',
    of: 3,
  },
  wild: {
    group: 'farm',
    after: 'field',
    icon: 'carrotseed',
    text: 'Pick three wild carrots',
    hint: 'They grow not far from your camp, and are full of seeds',
    deed: 'wild',
    of: 3,
    gives: 'Your first seeds',
  },
  carrots: {
    group: 'farm',
    after: 'wild',
    icon: 'carrot',
    text: 'Harvest three patches of carrots',
    hint: 'Stand beside your field: you till, sow and water by yourself. Then let them grow',
    deed: 'harvest',
    of: 3,
    gems: 3,
  },
  soup: {
    group: 'farm',
    after: 'carrots',
    icon: 'carrotsoup',
    text: 'Eat your own carrot soup',
    hint: 'Three carrots, cooked at the campfire',
    deed: 'soup',
    gems: 5,
    gives: 'Faster work and quick feet',
  },
  milk: {
    group: 'farm',
    after: 'soup',
    icon: 'milk',
    text: 'Milk a cow',
    hint: 'A herd grazes in Mill Meadows, across the river from your camp. Your map shows where. Later one can live with you',
    deed: 'milk',
    gems: 3,
    gives: 'Milk for soup and pancakes',
  },
  henhouse: {
    group: 'farm',
    after: 'nails',
    icon: 'henhouse',
    text: 'Build a hen house',
    hint: 'With a fence around it, for hens from the wild. You say how large it is, and where the gate comes',
    deed: 'henhouse',
    gems: 5,
    gives: 'A place for hens',
  },
  catchhen: {
    group: 'farm',
    after: 'henhouse',
    icon: 'hen',
    text: 'Catch a wild hen',
    hint: 'It runs around in circles, and stumbles now and then. Stay behind it, and grab it when the ring closes',
    deed: 'catchhen',
    gems: 5,
    gives: 'Hens of your own',
  },
  eggs: {
    group: 'farm',
    after: 'catchhen',
    icon: 'egg',
    text: 'Collect 6 eggs',
    hint: 'Fill the trough, and come back later. Hens lay while the game is closed too',
    deed: 'egg',
    of: 6,
    gems: 5,
    gives: 'Eggs for omelettes',
  },
  sheep: {
    group: 'farm',
    after: 'eggs',
    icon: 'sheepfold',
    text: 'Shear 8 pieces of wool',
    hint: 'Build a sheepfold. Walk behind wild sheep, and they go ahead of you, into your pen. A loom makes cloth of wool',
    deed: 'wool',
    of: 8,
    gems: 5,
    gives: 'Cloth without a cotton field',
  },
  homecow: {
    group: 'farm',
    after: 'eggs',
    icon: 'cowshed',
    text: 'Bring a cow home',
    hint: 'Build a cow shed. Then throw a lasso around a cow in the wild, and lead it into the pen',
    deed: 'homecow',
    gems: 10,
    gives: 'Milk right at home',
  },
  keeper: {
    group: 'farm',
    after: 'eggs',
    icon: 'basket',
    text: 'Give your animals a keeper',
    hint: 'Stand beside their home and tap Keeper. Someone who lives with you fills the trough and brings the eggs',
    deed: 'keeper',
    gems: 5,
    gives: 'Eggs, wool and milk, straight into your chest',
  },
  young: {
    group: 'farm',
    after: 'eggs',
    icon: 'hen',
    text: 'Wake up to a young animal',
    hint: 'Leave the eggs of two hens in the nest, with room in the pen. After a few nights a chick hatches',
    deed: 'young',
    gems: 10,
  },
  bond: {
    group: 'farm',
    after: 'eggs',
    icon: 'heart',
    text: 'Be best friends with an animal',
    hint: 'Pet it once a day. A best friend walks along with you in the pen',
    deed: 'bond',
    gems: 15,
  },
  farmer: {
    group: 'farm',
    after: 'soup',
    icon: 'tomato',
    text: 'Reach farming level 10',
    hint: 'Everything that grows helps. Slow crops teach you more',
    deed: 'farming',
    of: 10,
    gems: 10,
    gives: 'Tomatoes',
  },
  bread: {
    group: 'farm',
    after: 'farmer',
    icon: 'bread',
    text: 'Bake bread',
    hint: 'Sow wheat, grind it at the red mill, and bake at your fire',
    deed: 'bread',
    gems: 10,
  },
  perfect: {
    group: 'farm',
    after: 'soup',
    icon: 'scarecrow',
    text: 'Grow ten perfect crops',
    hint: 'Crops that get water sometimes shine. They give twice as much',
    deed: 'perfect',
    of: 10,
    gems: 10,
  },
  pumpkin: {
    group: 'farm',
    after: 'farmer',
    icon: 'pumpkin',
    text: 'Grow a pumpkin',
    hint: 'At farming level 20. It takes half a day, with water',
    deed: 'grew:pumpkin',
    gems: 15,
  },
  string: {
    group: 'river',
    after: 'sleep',
    icon: 'string',
    text: 'Find a piece of string',
    hint: 'It lies near a landmark. The first one you find will do',
    deed: 'string',
    gives: 'A fishing rod',
  },
  fish: {
    group: 'river',
    after: 'string',
    icon: 'fish',
    text: 'Catch three fish',
    hint: 'Make a rod where the river ripples. Pull when the float goes under',
    deed: 'fish',
    of: 3,
    gems: 3,
  },
  meal: {
    group: 'river',
    after: 'fish',
    icon: 'grilled',
    text: 'Cook a fish and eat it',
    hint: 'Grill it at the campfire',
    deed: 'eat',
    gems: 3,
    gives: 'Faster work all day',
  },
  chef: {
    group: 'river',
    after: 'meal',
    icon: 'stew',
    text: 'Reach cooking level 10',
    hint: 'Everything you cook helps',
    deed: 'cooking',
    of: 10,
    gives: 'Fish stew',
  },
  landmarks: {
    group: 'explore',
    after: 'sleep',
    icon: 'map',
    text: 'Find the five landmarks',
    hint: 'They fell into ruin. Your map shows where to look',
    deed: 'landmark',
    of: 5,
    gems: 10,
  },
  stones: {
    group: 'explore',
    after: 'sleep',
    icon: 'waystone',
    text: 'Wake three old stones',
    hint: 'They stand far from home. Each one shows the land around it, and you can move there quickly from then on',
    deed: 'waystone',
    of: 3,
    gems: 15,
  },
  mendLighthouse: {
    group: 'mend',
    after: 'sleep',
    icon: 'lighthouse',
    text: 'Light the old lighthouse',
    hint: 'By the sea, not far from your camp. Clear it and bring what it takes. A helper rebuilds it',
    deed: 'mend:lighthouse',
    of: 4,
    gems: 10,
    gives: REPAIRS.lighthouse.gives,
  },
  mendMill: {
    group: 'mend',
    after: 'sleep',
    icon: 'mill',
    text: 'Make the red mill turn',
    hint: 'In the meadows close to your camp. A helper makes new sails from wood and copper',
    deed: 'mend:mill',
    of: 4,
    gems: 10,
    gives: REPAIRS.mill.gives,
  },
  mendOak: {
    group: 'mend',
    after: 'sleep',
    needs: 'found:oak',
    icon: 'greatoak',
    text: 'Heal the Great Oak',
    hint: 'Cut the thorns, feed the roots with fish, prop up the branches',
    deed: 'mend:oak',
    of: 4,
    gems: 10,
    gives: REPAIRS.oak.gives,
  },
  mendMine: {
    group: 'mend',
    after: 'sleep',
    needs: 'found:mine',
    icon: 'mine',
    text: 'Open the lost mine',
    hint: 'Break the rubble, then bring oak for props and iron for rails',
    deed: 'mend:mine',
    of: 4,
    gems: 10,
    gives: REPAIRS.mine.gives,
  },
  miners: {
    group: 'craft',
    after: 'mendMine',
    icon: 'mine',
    text: 'Send someone into the Deep Mine',
    hint: 'Stand at the mine and look down the shaft. Your crew digs on while you are away',
    deed: 'miners',
    gives: 'Ore, metal and precious stones',
  },
  setstone: {
    group: 'craft',
    after: 'miners',
    icon: 'amber',
    text: 'Set a precious stone',
    hint: 'In a ring or a necklace, at the anvil. Each stone does something else, and you can always take it out again',
    deed: 'setstone',
    gems: 5,
  },
  layer2: {
    group: 'craft',
    after: 'miners',
    icon: 'moonstone',
    text: 'Break through to the iron seams',
    hint: 'Your crew digs until a wall stops them. Bring what it takes, and break it yourself',
    deed: 'layer',
    of: 2,
    gems: 5,
    gives: 'Another precious stone',
  },
  layer4: {
    group: 'craft',
    after: 'layer2',
    icon: 'aquamarine',
    text: 'Reach the drowned caves',
    hint: 'Eighty metres down. Better picks and a stronger lift help your crew',
    deed: 'layer',
    of: 4,
    gems: 15,
  },
  layer7: {
    group: 'craft',
    after: 'layer4',
    icon: 'diamond',
    text: 'Reach the endless deep',
    hint: 'Nobody has ever been there. They say that the stones shine by themselves',
    deed: 'layer',
    of: 7,
    gems: 50,
  },
  mendWreck: {
    group: 'mend',
    after: 'sleep',
    needs: 'found:wreck',
    icon: 'wreck',
    text: 'Restore the broken ship',
    hint: 'Planks of oak, masts of willow, and sails to hoist',
    deed: 'mend:wreck',
    of: 4,
    gems: 10,
    gives: REPAIRS.wreck.gives,
  },
  restored: {
    group: 'mend',
    after: 'landmarks',
    icon: 'hammer',
    text: 'Repair all five landmarks',
    hint: 'Each one gives you something back',
    deed: 'repaired',
    of: 5,
    gems: 25,
  },
  dock: {
    group: 'explore',
    after: 'smelt',
    icon: 'dock',
    text: 'Build the dock',
    hint: 'In the harbor bay. Bring the material bit by bit',
    deed: 'dock',
    gives: 'The plan for a raft',
  },
  sail: {
    group: 'explore',
    after: 'dock',
    icon: 'raft',
    text: 'Sail to an islet',
    hint: 'Build a raft at the dock and go on board',
    deed: 'islet',
    gems: 10,
  },
  islets: {
    group: 'explore',
    after: 'sail',
    icon: 'map',
    text: 'Set foot on all four islets',
    hint: 'Each has other rocks, and new ones after a night',
    deed: 'islet',
    of: 4,
    gems: 10,
  },
  sailboat: {
    group: 'explore',
    after: 'sail',
    needs: 'iron',
    icon: 'sailboat',
    text: 'Build a sailboat',
    hint: 'On the dock. It crosses the open sea',
    deed: 'sailboat',
    gives: 'The far islands',
  },
  outfit: {
    group: 'explore',
    after: 'sail',
    icon: 'raft',
    text: 'Upgrade your boat',
    hint: 'On the dock, with the button for your boat',
    deed: 'outfit',
    gems: 10,
    gives: 'More speed and room on board',
  },
  harbor: {
    group: 'explore',
    after: 'sail',
    icon: 'dock',
    text: 'Build a breakwater',
    hint: 'On the dock. Storms damage fewer boats behind it',
    deed: 'harbor',
    gems: 5,
    gives: 'A safer harbor',
  },
  brig: {
    group: 'explore',
    after: 'gold',
    icon: 'brig',
    text: 'Build a brig',
    hint: 'On the dock, from amberwood and steel',
    deed: 'brig',
    gems: 30,
    gives: 'The largest ship',
  },
  blossom: {
    group: 'explore',
    after: 'sailboat',
    icon: 'blossom',
    text: 'Fell a blossom tree',
    hint: `On Blossom Isle, at the bottom of the map. It takes ${woodLevel('blossom')} and an iron axe`,
    deed: 'blossom',
    gems: 5,
  },
  gold: {
    group: 'explore',
    after: 'sailboat',
    icon: 'gold',
    text: 'Mine gold',
    hint: `On the Golden Coast, at the left of the map. It takes ${rockLevel('gold')} and an iron pickaxe`,
    deed: 'gold',
    gems: 5,
  },
  crystal: {
    group: 'explore',
    after: 'sailboat',
    needs: 'forge:steel',
    icon: 'crystal',
    text: 'Break ice crystal',
    hint: `In Frostfell, at the top of the map. It takes ${rockLevel('crystal')} and a steel pickaxe`,
    deed: 'crystal',
    gems: 10,
  },
  steel: {
    group: 'craft',
    after: 'iron',
    icon: 'pick5',
    text: 'Forge something from steel',
    hint: `Iron and oak make steel, at smelting level ${SMELT.steel.level}. Handles are of amberwood`,
    deed: 'forge:steel',
    gems: 10,
  },
  froststeel: {
    group: 'craft',
    after: 'crystal',
    icon: 'sword6',
    text: 'Forge something from froststeel',
    hint: `Steel and ice crystal, at smelting level ${SMELT.froststeel.level}. Handles are of blossom wood`,
    deed: 'forge:froststeel',
    gems: 20,
  },
  frostpine: {
    group: 'explore',
    after: 'crystal',
    icon: 'treeFrostpine',
    text: 'Fell a frostpine',
    hint: `The tall white pines of Frostfell. It takes ${woodLevel('frostpine')} and a steel axe`,
    deed: 'frostpine',
    gems: 15,
    gives: 'Wood that burns hot enough for embersteel',
  },
  embersteel: {
    group: 'craft',
    after: 'froststeel',
    icon: 'sword7',
    text: 'Forge something from embersteel',
    hint: `Froststeel, frostpine and embers of the Great Fire, at smelting level ${SMELT.embersteel.level}`,
    deed: 'forge:embersteel',
    gems: 30,
  },
  star: {
    group: 'explore',
    after: 'embersteel',
    icon: 'star',
    text: 'Break a fallen star',
    hint: `Stars fall in the Highlands at night. It takes ${rockLevel('star')} and an embersteel pickaxe`,
    deed: 'star',
    gems: 20,
  },
  starwood: {
    group: 'explore',
    after: 'embersteel',
    icon: 'treeStarwood',
    text: 'Fell a starwood tree',
    hint: `They grow where stars fell. It takes ${woodLevel('starwood')} and an embersteel axe`,
    deed: 'starwood',
    gems: 20,
    gives: 'Wood for starmetal tools',
  },
  starmetal: {
    group: 'craft',
    after: 'star',
    icon: 'sword8',
    text: 'Forge something from starmetal',
    hint: `Star shards and starwood, at smelting level ${SMELT.starmetal.level}`,
    deed: 'forge:starmetal',
    gems: 60,
    gives: 'The best tools there are',
  },
  restyle: {
    group: 'home',
    after: 'furnish',
    icon: 'wallStone',
    text: 'Give a wall another style',
    hint: 'Place a stone wall over an old one, at mining level 8',
    deed: 'restyle',
    gems: 5,
  },
  beach: {
    group: 'explore',
    after: 'forge',
    needs: 'storm',
    icon: 'flotsam',
    text: 'See what the storm left',
    hint: 'Break the crates on the beach open',
    deed: 'salvage',
    of: 3,
    gems: 3,
  },
  village: {
    group: 'explore',
    after: 'forge',
    icon: 'village',
    text: 'Find the village by the bay',
    hint: 'Down and to the right on the map, past the Great Oak. People trade there, and their lanterns burn all night',
    deed: 'village',
    gems: 10,
    gives: 'A place to trade',
  },
  trade: {
    group: 'explore',
    after: 'village',
    icon: 'trader',
    text: 'Swap something with Juno',
    hint: `The stall stands on the square of ${VILLAGE.name}`,
    deed: 'trade',
    gems: 3,
  },
  cove: {
    group: 'explore',
    after: 'trade',
    icon: 'village',
    text: `Help ${VILLAGE.name} grow`,
    hint: 'Every trade helps. The village builds something new three times',
    deed: 'trade',
    of: VILLAGE_STEPS.at(-1)!.trades,
    gems: 30,
    gives: 'More to trade, and a statue',
  },
  dig: {
    group: 'explore',
    after: 'forge',
    needs: 'treasuremap',
    icon: 'treasuremap',
    text: 'Dig up a treasure',
    hint: 'A cross on your map marks the place',
    deed: 'dig',
    gems: 5,
  },
  isles: {
    group: 'explore',
    after: 'sailboat',
    icon: 'map',
    text: 'Set foot on the three far islands',
    hint: 'At the top, the left and the bottom of the map, in the mist',
    deed: 'isle',
    of: 3,
    gems: 20,
  },
  seafish: {
    group: 'river',
    after: 'dock',
    icon: 'fish',
    text: 'Catch three times at sea',
    hint: 'From a boat without sail or the end of the dock, at fishing level 10',
    deed: 'seafish',
    of: 3,
    gems: 5,
  },
  legends: {
    group: 'river',
    after: 'seafish',
    icon: 'moonfish',
    text: 'Catch the legend of every island',
    hint: 'They bite from fishing level 30. Your book tells where, when and on what bait',
    deed: 'legend',
    of: 5,
    gems: 50,
  },
  furnish: {
    group: 'home',
    after: 'sleep',
    icon: 'table',
    text: 'Reach comfort 5',
    hint: 'Put different furniture in your house',
    deed: 'furnish',
    of: 5,
    gems: 5,
    gives: 'Longer days',
  },
  upgrade: {
    group: 'home',
    after: 'sleep',
    icon: 'chest',
    text: 'Make more room in the chest',
    hint: 'Give up a full stock and a few gems',
    deed: 'upgrade',
    gems: 3,
  },
  plant: {
    group: 'home',
    after: 'sleep',
    needs: 'seed',
    icon: 'seed',
    text: 'Plant five trees',
    hint: 'Felled trees sometimes drop a tree seed',
    deed: 'plant',
    of: 5,
    gems: 5,
  },
  oak: {
    group: 'craft',
    after: 'forge',
    icon: 'treeOak',
    text: 'Fell an oak',
    hint: `The broad trees behind the beaches. It takes ${woodLevel('oak')} and a copper axe`,
    deed: 'oak',
    gems: 3,
    gives: 'Wood for better tools and houses',
  },
  nails: {
    group: 'craft',
    after: 'forge',
    icon: 'nails',
    text: 'Forge a dozen nails',
    hint: 'From any bar at the anvil. It is the best way to learn smithing',
    deed: 'nails',
    of: 12,
    gems: 3,
  },
  willow: {
    group: 'craft',
    after: 'bronze',
    icon: 'treeWillow',
    text: 'Fell a willow',
    hint: `They hang over rivers and lakes. It takes ${woodLevel('willow')} and a bronze axe`,
    deed: 'willow',
    gems: 5,
    gives: 'Wood for iron tools and a sailboat',
  },
  amberwood: {
    group: 'craft',
    after: 'willow',
    icon: 'treeAmberwood',
    text: 'Fell an amber tree',
    hint: `The orange trees of the Amber Woods, and by the lakes. It takes ${woodLevel('amberwood')} and an iron axe`,
    deed: 'amberwood',
    gems: 10,
    gives: 'Wood for steel tools',
  },
  largerfurnace: {
    group: 'craft',
    after: 'forge',
    icon: 'furnace',
    text: 'Make your furnace larger',
    hint: 'Stand at your furnace. More bars wait in line, and melt while you do something else',
    deed: 'largerfurnace',
    gems: 5,
  },
  secondfurnace: {
    group: 'craft',
    after: 'crystal',
    icon: 'furnace',
    text: 'Build a furnace at another campfire',
    hint: 'There is room for one at each. It takes steel and ice crystal, after every upgrade of the first',
    deed: 'secondfurnace',
    gems: 20,
  },
  betteranvil: {
    group: 'craft',
    after: 'forge',
    icon: 'anvil',
    text: 'Make your anvil better',
    hint: 'A better anvil sometimes saves a bar. You find the upgrade at the anvil',
    deed: 'betteranvil',
    gems: 5,
  },
  bronze: {
    group: 'craft',
    after: 'forge',
    icon: 'bronzebar',
    text: 'Forge something from bronze',
    hint: `Four copper ore and two tin make a bar, at smelting level ${SMELT.tin.level}. Handles are of oak`,
    deed: 'forge:bronze',
    gems: 5,
  },
  iron: {
    group: 'craft',
    after: 'bronze',
    icon: 'iron',
    text: 'Mine iron',
    hint: `At the foot of hills on the outskirts of the island. It takes ${rockLevel('iron')} and a bronze pickaxe`,
    deed: 'iron',
    gems: 5,
  },
  bow: {
    group: 'craft',
    after: 'rubble',
    icon: 'bow2',
    text: 'Make a bow',
    hint: 'At the anvil, from wood and two copper bars. It hits from far away',
    deed: 'bow',
    gems: 3,
  },
  arrows: {
    group: 'craft',
    after: 'bow',
    icon: 'arrow',
    text: 'Make 30 arrows',
    hint: 'At the anvil, from wood and a bar. Every shot takes one, and you find half of them back',
    deed: 'arrows',
    of: 30,
    gems: 3,
  },
  leather: {
    group: 'craft',
    after: 'arrows',
    icon: 'leatherplate2',
    text: 'Make a suit of leather',
    hint: 'Five pieces from seven hides. Cows, deer and stags give one each on a hunt. Metal makes shooting slower',
    deed: 'leather',
    of: 5,
    gems: 5,
    gives: 'Arrows that hit harder',
  },
  deerhunt: {
    group: 'hunt',
    after: 'arrows',
    icon: 'deer',
    text: 'Go on a hunt',
    hint: 'Walk far away from home with your bow. The button for a hunt shows up there',
    deed: 'hunt',
    gems: 3,
  },
  henhunt: {
    group: 'hunt',
    after: 'deerhunt',
    icon: 'feather',
    text: 'Bring home a hen from a hunt',
    hint: 'Hens, sheep and cows in the wild notice you later than deer do. Sneak up, and let go on gold',
    deed: 'hunthen',
    gems: 3,
    gives: 'Chicken and feathers',
  },
  feathers: {
    group: 'hunt',
    after: 'henhunt',
    icon: 'featherarrow',
    text: 'Put feathers on 10 arrows',
    hint: 'At the anvil, on the page for bows. They fly further, in a hunt and in a fight',
    deed: 'feathered',
    of: 10,
    gems: 5,
    gives: 'Arrows that fly further',
  },
  deer: {
    group: 'hunt',
    after: 'deerhunt',
    icon: 'venison',
    text: 'Bring home a deer',
    hint: 'Listen, sneak up from behind against the wind, and let go when the ring is on the gold',
    deed: 'deer',
    gems: 5,
    gives: 'Venison and a hide',
  },
  stag: {
    group: 'hunt',
    after: 'deer',
    icon: 'stag',
    text: 'Bring home a stag',
    hint: 'They walk alone, or with two deer. Their antlers make fine furniture',
    deed: 'stag',
    gems: 5,
    gives: 'Antlers',
  },
  hunter: {
    group: 'hunt',
    after: 'stag',
    icon: 'bow4',
    text: 'Bring home 15 deer and stags',
    hint: 'A better bow and more practice make the golden ring wider',
    deed: 'deer',
    of: 15,
    gems: 15,
  },
  whitestag: {
    group: 'hunt',
    after: 'stag',
    icon: 'whitestag',
    text: 'Get close to the white stag',
    hint: 'From hunting level 10 it shows itself on some mornings. Leave your bow where it is, and do not let it notice you',
    deed: 'whitestag',
    gems: 15,
    gives: 'A silver antler',
  },
  staff: {
    group: 'craft',
    after: 'bow',
    icon: 'staff2',
    text: 'Make a staff',
    hint: 'At the anvil, from wood, stone and two copper bars. Spells go right through shields',
    deed: 'staff',
    gems: 3,
  },
  runes: {
    group: 'craft',
    after: 'staff',
    icon: 'rune',
    text: 'Make 24 runes',
    hint: 'At the anvil, from nothing but stone. Every spell takes one',
    deed: 'runes',
    of: 24,
    gems: 3,
  },
  feared: {
    group: 'wild',
    after: 'staff',
    icon: 'boneShield',
    text: 'Beat 10 skeletons with what they fear',
    hint: 'Shields fear spells, archers fear your sword, and mages fear arrows',
    deed: 'feared',
    of: 10,
    gems: 5,
  },
  cloth: {
    group: 'craft',
    after: 'runes',
    icon: 'cloth',
    text: 'Weave 8 pieces of cloth',
    hint: 'Grow cotton on your field, and put it in a loom',
    deed: 'cloth',
    of: 8,
    gems: 5,
  },
  robe: {
    group: 'craft',
    after: 'cloth',
    icon: 'clothplate4',
    text: 'Make a suit of cloth',
    hint: 'Five pieces at the anvil, with a needle of iron. Cloth is for who casts spells',
    deed: 'robe',
    of: 5,
    gems: 10,
    gives: 'Spells that hit harder',
  },
  dungeon2: {
    group: 'wild',
    after: 'dungeon1',
    icon: 'gem',
    text: 'Beat the Hollow Roots',
    hint: 'In the Whispering Pines. A copper sword and more combat levels help',
    deed: 'dungeon',
    of: 2,
    gems: 5,
  },
  hang: {
    group: 'wild',
    after: 'dungeon1',
    icon: 'trophyGrumm',
    text: 'Hang your first trophy',
    hint: 'On a wall in your house. It gives comfort',
    deed: 'hang',
    gives: 'Longer days',
  },
  rare: {
    group: 'wild',
    after: 'dungeon1',
    icon: 'ember',
    text: 'Build with parts of a captain',
    hint: 'Every captain leaves its own. Each of the first three dungeons has another one',
    deed: 'rare',
    gems: 5,
  },
  hunt: {
    group: 'wild',
    after: 'dungeon2',
    icon: 'trophySkitter',
    text: 'Beat all three captains',
    hint: 'They rule the first three dungeons, and come back stronger in others',
    deed: 'captains',
    of: 3,
    gems: 15,
  },
  golden: {
    group: 'wild',
    after: 'dungeon5',
    icon: 'trophyWhisper',
    text: 'Win three golden trophies',
    hint: 'Captains are at their strongest in the last three dungeons',
    deed: 'golden',
    of: 3,
    gems: 50,
  },
  armor: {
    group: 'craft',
    after: 'iron',
    icon: 'plate4',
    text: 'Forge a suit of iron armour',
    hint: 'A helmet, chestplate, gauntlets, legguards and boots. Better metals count too',
    deed: 'armor',
    of: 5,
    gems: 10,
    gives: 'Three hearts in a fight',
  },
  jewel: {
    group: 'craft',
    after: 'gold',
    icon: 'minerring',
    text: 'Forge a ring or a necklace',
    hint: 'Gold is too soft for tools. At the anvil it becomes jewelry that helps with your work',
    deed: 'jewel',
    gems: 10,
  },
  sell: {
    group: 'explore',
    after: 'trade',
    icon: 'coin',
    text: 'Sell something to Juno',
    hint: 'They pay coins for nearly everything: wood, ore, crops, meals, and tools that you do not need',
    deed: 'sell',
    gems: 3,
  },
  stand: {
    group: 'home',
    after: 'armor',
    icon: 'armorstand',
    text: 'Show a suit on an armour stand',
    hint: 'Put all five pieces of one metal in a gear chest',
    deed: 'stand',
    gems: 10,
  },
  dungeon5: {
    group: 'wild',
    after: 'hunt',
    icon: 'sword2',
    text: 'Beat the Iron Keep',
    hint: 'In the Highlands. An iron sword makes all the difference',
    deed: 'dungeon',
    of: 5,
    gems: 15,
  },
  dungeons: {
    group: 'wild',
    after: 'dungeon5',
    icon: 'sword4',
    text: 'Beat all nine dungeons',
    hint: 'Three of them lie on islands across the sea. The last one is below the Stormcrags',
    deed: 'dungeons',
    of: 9,
    gems: 75,
  },
  cleanfall: {
    group: 'finds',
    after: 'forge',
    icon: 'tree',
    text: 'Fell five trees cleanly',
    hint: `When a tree shakes, tap it. It takes woodcutting level ${FIND_LEVELS.creak.level}`,
    deed: 'cleanfall',
    of: 5,
    gems: 2,
    gives: 'One more log every time',
  },
  honey: {
    group: 'finds',
    after: 'cleanfall',
    icon: 'honey',
    text: 'Find a tree with bees',
    hint: 'Look for a golden nest in the leaves, with bees around it. Then fell the tree',
    deed: 'bees',
    gems: 3,
    gives: 'Honey',
  },
  hollow: {
    group: 'finds',
    after: 'honey',
    icon: 'mushroom',
    text: 'Find a hollow trunk',
    hint: `Something shines at the foot of the tree. It takes woodcutting level ${FIND_LEVELS.hollow.level}`,
    deed: 'hollow',
    gems: 3,
    gives: 'Coins, and now and then something old',
  },
  heartwood: {
    group: 'finds',
    after: 'hollow',
    icon: 'heartwood',
    text: 'Cut heartwood from an elder tree',
    hint: `One grows behind the camp, in Whispering Pines. It is twice as high as the others. It takes woodcutting level ${FIND_LEVELS.elder.level}`,
    deed: 'heartwood',
    gems: 5,
    gives: 'Wood for a clock',
  },
  curios: {
    group: 'finds',
    after: 'hollow',
    icon: 'compass',
    text: 'Find all six forgotten things',
    hint: 'They lie in hollow trunks. Nobody knows who put them there',
    deed: 'curio',
    of: CURIO_IDS.length,
    gems: 20,
  },
  elders: {
    group: 'finds',
    after: 'heartwood',
    icon: 'heartwood',
    text: 'Find all seven elder trees',
    hint: 'One for every kind of wood. Your book says where each of them grows',
    deed: 'elders',
    of: WOOD_IDS.length,
    gems: 30,
  },
  glints: {
    group: 'finds',
    after: 'bronze',
    icon: 'pick2',
    text: 'Break five cracked pieces',
    hint: `When a piece of a deposit gets a crack, tap it. The one beside it breaks too. It takes mining level ${FIND_LEVELS.glint.level}`,
    deed: 'glintbreak',
    of: 5,
    gems: 2,
    gives: 'Two pieces at once',
  },
  geode: {
    group: 'finds',
    after: 'glints',
    icon: 'geode',
    text: 'Open a geode at the anvil',
    hint: `Round stones fall out of deposits now and then. It takes mining level ${FIND_LEVELS.geode.level}`,
    deed: 'opened',
    gems: 5,
    gives: 'A crystal for your book',
  },
  crystals: {
    group: 'finds',
    after: 'geode',
    icon: 'starstone',
    text: 'Find all twelve crystals',
    hint: 'Far isles and fallen stars hold geodes of their own',
    deed: 'minerals',
    of: MINERAL_IDS.length,
    gems: 40,
  },
  bones: {
    group: 'finds',
    after: 'glints',
    icon: 'bones',
    text: 'Dig up old bones',
    hint: `Something large sticks out of the ground in the Mill Meadows. It takes mining level ${FIND_LEVELS.bones.level}`,
    deed: 'bones',
    gives: 'They stand in Lantern Cove from then on',
  },
  mammoth: {
    group: 'finds',
    after: 'bones',
    icon: 'mammoth',
    text: 'Put the whole mammoth together',
    hint: 'Two parts lie on each of the four isles. Your book says where',
    deed: 'bones',
    of: BONE_IDS.length,
    gives: 'A gate of mammoth tusks',
  },
  page: {
    group: 'glory',
    after: 'bronze',
    icon: 'book',
    text: 'Fill a whole page of your book',
    hint: 'Your book writes down what you find, make and meet. Some pages are short',
    deed: 'pages',
    gems: 10,
    gives: 'A cabinet for your collection',
  },
  bookquarter: {
    group: 'glory',
    after: 'bronze',
    icon: 'statue',
    text: 'Fill a quarter of your book',
    hint: 'Tap an empty place in the book, and it tells where to look',
    deed: 'collected',
    of: stageSize(0),
    gives: 'A statue of you',
  },
  bookhalf: {
    group: 'glory',
    after: 'bookquarter',
    icon: 'statue2',
    text: 'Fill half of your book',
    hint: 'Far islands, neighbours and animals have pages too',
    deed: 'collected',
    of: stageSize(1),
    gives: 'A statue of bronze',
  },
  bookmost: {
    group: 'glory',
    after: 'bookhalf',
    icon: 'statue3',
    text: 'Fill three quarters of your book',
    hint: 'Rare fish, rare animals and the best armour are still out there',
    deed: 'collected',
    of: stageSize(2),
    gives: 'A statue of silver',
  },
  bookfull: {
    group: 'glory',
    after: 'bookmost',
    icon: 'statue4',
    text: 'Fill your whole book',
    hint: 'Everything there is to find on the Campfire Isles',
    deed: 'collected',
    of: ENTRY_IDS.length,
    gives: 'A statue of gold and a cape',
  },
  cape: {
    group: 'glory',
    after: 'iron',
    icon: 'capeWoodcutting',
    text: 'Win your first cape',
    hint: 'Every skill has five feats. Three of them give you its cape',
    deed: 'capes',
    gems: 10,
  },
  master: {
    group: 'glory',
    after: 'cape',
    icon: 'bannerWoodcutting',
    text: 'Master a skill',
    hint: 'Do all five feats of one skill. Its cape gets a border of gold',
    deed: 'masters',
    gems: 20,
    gives: 'A banner and a title',
  },
  master5: {
    group: 'glory',
    after: 'master',
    icon: 'bannerMining',
    text: 'Master five skills',
    hint: 'What you did before counts too, so one may be closer than you think',
    deed: 'masters',
    of: 5,
    gems: 50,
  },
  masterall: {
    group: 'glory',
    after: 'master5',
    icon: 'capeKeeper',
    text: 'Master every skill',
    hint: 'The last goal of all. Nobody did this before you',
    deed: 'masters',
    of: SKILL_IDS.length,
    gems: 200,
    gives: 'The cape of the keeper',
  },
  /** Never ends: the chest of a captain is full again every time. */
  beyond: {
    group: 'wild',
    after: 'hunt',
    icon: 'sword4',
    text: 'Beat a dungeon once more',
    hint: 'Every visit has other rooms, and the chest at the end is full again',
    deed: 'delves',
  },
} as const satisfies Record<string, QuestInfo>;

export type QuestId = keyof typeof QUESTS;
export type QuestIcon = (typeof QUESTS)[QuestId]['icon'];
export const QUEST_IDS = Object.keys(QUESTS) as QuestId[];

function pathOf(isle: IsleId): FarQuestId[] {
  return FIRE_QUESTS.map((quest): FarQuestId => `${isle}:${quest}`);
}
/**
 * What the game suggests after the first day: the first open quest of this path. It starts with the chapters. These open new materials,
 * tools and places, or bring something on the island back to life. The steps of the Great Fire come in between, so
 * there is always one large goal to go on with. The dungeons are a side road, so they never
 * stand between the player and the next place. Quests that are not here, such as fishing, are only suggested when
 * nothing on the path is open.
 */
export const QUEST_PATH: readonly QuestId[] = [
  ...CHAPTERS.slice(1).flatMap(({ quests }) => quests),
  'bowl',
  'oak',
  'nails',
  'cleanfall',
  'milk',
  'largerfurnace',
  'betteranvil',
  'bronze',
  'henhouse',
  'catchhen',
  'eggs',
  'mendMill',
  'stones',
  'village',
  'trade',
  'glints',
  'iron',
  'willow',
  'honey',
  'furnish',
  'meetTorben',
  'homeTorben',
  'order',
  'keeper',
  'dock',
  'sail',
  'outfit',
  'pillars',
  'armor',
  'hollow',
  'geode',
  'meetWren',
  'homeWren',
  'pyre',
  'light',
  'rubble',
  'bow',
  'arrows',
  'dungeon1',
  'leather',
  'deerhunt',
  'henhunt',
  'feathers',
  'deer',
  'staff',
  'runes',
  'feared',
  'sailboat',
  'heartwood',
  'bones',
  'gold',
  'jewel',
  'amberwood',
  'steel',
  ...pathOf('golden'),
  'cloth',
  'robe',
  'blossom',
  ...pathOf('blossom'),
  'crystal',
  'froststeel',
  'secondfurnace',
  'frostpine',
  ...pathOf('frost'),
  'fourfires',
  'embersteel',
  'star',
  'starwood',
  'starmetal',
  'isles',
  'harbor',
  'page',
  'cape',
  'landmarks',
  'mendOak',
  'mendMine',
  'miners',
  'setstone',
  'layer2',
  'mendWreck',
  'sheep',
  'farmer',
  'homecow',
  'bread',
  'restored',
  'brig',
  'bookquarter',
  'layer4',
  'stag',
  'friend',
  'favors',
  'friends',
  'allfriends',
  'hang',
  'dungeon2',
  'rare',
  'hunt',
  'elders',
  'curios',
  'mammoth',
  'crystals',
  'dungeon5',
  'layer7',
  'bookhalf',
  'master',
  'bookmost',
  'master5',
  'dungeons',
  'masterall',
  'bookfull',
];
/** A quest for the Great Fire of a far island: which island, and what there is to do. */
export function farQuest(id: FarQuestId): { isle: IsleId; quest: FireQuest } {
  const [isle, quest] = id.split(':') as [IsleId, FireQuest];
  return { isle, quest };
}
export const isFarQuest = (id: QuestId): id is FarQuestId => id.includes(':');
export const questInfo = (id: QuestId) => QUESTS[id] as QuestInfo & { icon: QuestIcon; after?: QuestId };
