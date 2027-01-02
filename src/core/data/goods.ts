/** Everything that goes in the backpack and the chest. Lists and stowing follow this order. */
export const GOODS = {
  wood: { name: 'Wood' },
  oak: { name: 'Oak' },
  willow: { name: 'Willow' },
  amberwood: { name: 'Amberwood' },
  blossom: { name: 'Blossom wood' },
  frostpine: { name: 'Frostpine' },
  starwood: { name: 'Starwood' },
  heartwood: { name: 'Heartwood' },
  charcoal: { name: 'Charcoal' },
  stone: { name: 'Stone' },
  sand: { name: 'Fine sand' },
  ore: { name: 'Copper ore' },
  bar: { name: 'Copper bar' },
  tin: { name: 'Tin ore' },
  bronzebar: { name: 'Bronze bar' },
  iron: { name: 'Iron ore' },
  ironbar: { name: 'Iron bar' },
  gold: { name: 'Gold ore' },
  goldbar: { name: 'Gold bar' },
  steelbar: { name: 'Steel bar' },
  froststeelbar: { name: 'Froststeel bar' },
  crystal: { name: 'Ice crystal' },
  embersteelbar: { name: 'Embersteel bar' },
  star: { name: 'Star shard' },
  starbar: { name: 'Starmetal bar' },
  amber: { name: 'Amber' },
  moonstone: { name: 'Moonstone' },
  jade: { name: 'Jade' },
  aquamarine: { name: 'Aquamarine' },
  sapphire: { name: 'Sapphire' },
  amethyst: { name: 'Amethyst' },
  diamond: { name: 'Diamond' },
  geode: { name: 'Geode' },
  farstone: { name: 'Far geode' },
  starstone: { name: 'Star geode' },
  nails: { name: 'Nails' },
  arrow: { name: 'Arrows' },
  featherarrow: { name: 'Feathered arrows' },
  rune: { name: 'Runes' },
  flint: { name: 'Flint' },
  ember: { name: 'Ember stone' },
  cog: { name: 'Old gear' },
  glass: { name: 'Spirit glass' },
  string: { name: 'String' },
  carrot: { name: 'Carrots' },
  potato: { name: 'Potatoes' },
  onion: { name: 'Onions' },
  cotton: { name: 'Cotton' },
  tomato: { name: 'Tomatoes' },
  wheat: { name: 'Wheat' },
  pumpkin: { name: 'Pumpkins' },
  honey: { name: 'Honey' },
  mushroom: { name: 'Mushrooms' },
  syrup: { name: 'Syrup' },
  flour: { name: 'Flour' },
  cloth: { name: 'Cloth' },
  carrotseed: { name: 'Carrot seeds' },
  potatoseed: { name: 'Potato seeds' },
  onionseed: { name: 'Onion seeds' },
  cottonseed: { name: 'Cotton seeds' },
  tomatoseed: { name: 'Tomato seeds' },
  wheatseed: { name: 'Wheat seeds' },
  pumpkinseed: { name: 'Pumpkin seeds' },
  worm: { name: 'Worm' },
  glowcap: { name: 'Glowcap' },
  milk: { name: 'Milk' },
  egg: { name: 'Eggs' },
  wool: { name: 'Wool' },
  feather: { name: 'Feathers' },
  chicken: { name: 'Chicken' },
  mutton: { name: 'Mutton' },
  beef: { name: 'Beef' },
  hide: { name: 'Hide' },
  venison: { name: 'Venison' },
  antler: { name: 'Antler' },
  silverantler: { name: 'Silver antler' },
  fish: { name: 'Fish' },
  grilled: { name: 'Grilled fish' },
  platter: { name: 'Fish platter' },
  stew: { name: 'Fish stew' },
  roast: { name: 'Blossom roast' },
  feast: { name: 'Feast' },
  carrotsoup: { name: 'Carrot soup' },
  minerstew: { name: 'Miner’s stew' },
  fisherpie: { name: 'Fisher’s pie' },
  tomatosoup: { name: 'Tomato soup' },
  steak: { name: 'Grilled steak' },
  roastchicken: { name: 'Roast chicken' },
  chickensoup: { name: 'Chicken soup' },
  muttonstew: { name: 'Mutton stew' },
  creamsoup: { name: 'Creamy potato soup' },
  beefstew: { name: 'Beef stew' },
  bread: { name: 'Fresh bread' },
  pancakes: { name: 'Pancakes' },
  pumpkinpie: { name: 'Pumpkin pie' },
  omelette: { name: 'Omelette' },
  cake: { name: 'Cream cake' },
  venisonroast: { name: 'Roast venison' },
  gamepie: { name: 'Hunter’s pie' },
  mushroomsoup: { name: 'Mushroom soup' },
  honeycake: { name: 'Honey cakes' },
  waffles: { name: 'Syrup waffles' },
} as const;

export type GoodId = keyof typeof GOODS;
/** Every kind of wood, the simplest first. */
export const WOOD_IDS = [
  'wood',
  'oak',
  'willow',
  'amberwood',
  'blossom',
  'frostpine',
  'starwood',
] as const satisfies readonly GoodId[];
export type WoodId = (typeof WOOD_IDS)[number];
export const isWood = (good: GoodId): good is WoodId => (WOOD_IDS as readonly GoodId[]).includes(good);
export const GOOD_IDS = Object.keys(GOODS) as GoodId[];
/** Parts of a long list, each from one kind up to the next part. */
const GROUPS = [
  { name: 'Wood and stone', from: 'wood', sign: 'wood' },
  { name: 'Ore and metal', from: 'ore', sign: 'ironbar' },
  { name: 'Small things', from: 'amber', sign: 'amber' },
  { name: 'From the fields', from: 'carrot', sign: 'carrot' },
  { name: 'Animals and fish', from: 'milk', sign: 'fish' },
  { name: 'Meals', from: 'grilled', sign: 'carrotsoup' },
] as const satisfies readonly { name: string; from: GoodId; sign: GoodId }[];
export type GroupName = (typeof GROUPS)[number]['name'];
/** The same goods in parts with a name. Parts without anything are left out. */
export const grouped = (goods: readonly GoodId[]) =>
  GROUPS.map(({ name, from, sign }, i) => {
    const next = GROUPS[i + 1];
    const part = GOOD_IDS.slice(GOOD_IDS.indexOf(from), next && GOOD_IDS.indexOf(next.from));
    return { name, sign, goods: part.filter((good) => goods.includes(good)) };
  }).filter((group) => group.goods.length);
/** Only the captains of the dungeons have these. There is always room for them. */
export const PART_IDS = ['ember', 'cog', 'glass'] as const satisfies readonly GoodId[];
export type PartId = (typeof PART_IDS)[number];
export const isPart = (good: GoodId): good is PartId => (PART_IDS as readonly GoodId[]).includes(good);
/** An amount per kind of goods: a price, a stock, or what is missing. */
export type Goods = Partial<Record<GoodId, number>>;
/** What can lie on the ground. Seeds are not goods: they take no space. */
export type LooseId = GoodId | 'seed';

/** Bait, arrows, runes and precious stones stay with the player, who may want them anywhere. */
const BAIT: readonly GoodId[] = ['worm', 'glowcap'];
/** Every shot takes one. */
const SHOTS: readonly GoodId[] = ['arrow', 'featherarrow', 'rune'];
export const staysInPack = (good: GoodId) =>
  BAIT.includes(good) || SHOTS.includes(good) || PRECIOUS.includes(good);
/** Precious stones from the Deep Mine. */
const PRECIOUS: readonly GoodId[] = [
  'amber',
  'moonstone',
  'jade',
  'aquamarine',
  'sapphire',
  'amethyst',
  'diamond',
];
/** These weigh nothing in the backpack. */
const LIGHT: readonly GoodId[] = [...PART_IDS, ...PRECIOUS, ...BAIT, 'flint', 'string', 'nails', ...SHOTS];
export const isLight = (good: GoodId) => LIGHT.includes(good);

/** What grows out of a seed. The chest has room for twice as many seeds as crops. */
export const SEEDS = {
  carrotseed: 'carrot',
  potatoseed: 'potato',
  onionseed: 'onion',
  cottonseed: 'cotton',
  tomatoseed: 'tomato',
  wheatseed: 'wheat',
  pumpkinseed: 'pumpkin',
} as const satisfies Partial<Record<GoodId, GoodId>>;
export type CropSeedId = keyof typeof SEEDS;
export const CROP_SEED_IDS = Object.keys(SEEDS) as CropSeedId[];
export const isCropSeed = (good: GoodId): good is CropSeedId => good in SEEDS;
export const SEED_ROOM = 2;

export const entries = (goods: Goods) => Object.entries(goods) as [GoodId, number][];
export const total = (goods: Goods) => Object.values(goods).reduce((a, b) => a + b, 0);
/** Pieces that take room in a backpack or on a boat. */
export const loadOf = (goods: Goods) =>
  entries(goods).reduce((sum, [good, n]) => sum + (isLight(good) ? 0 : n), 0);

/** Pieces that fit in the backpack, of all kinds together. Every level of strength adds some. */
export const CARRY = { first: 20, perLevel: 2 } as const;
/**
 * How much of one kind of goods the chests on an island hold: at first, and after each upgrade. Every kind has
 * its own limit, so a lot of wood never blocks stone. What is in the backpack counts too.
 */
export const STORAGE = [20, 40, 80, 160, 320] as const;
/** A clockwork chest holds this many times as much of everything. */
export const GREAT_CHEST = 1.5;
/** Gems for each upgrade, on top of a full stock of the goods themselves. */
export const UPGRADE_GEMS = [5, 15, 40, 100] as const;
