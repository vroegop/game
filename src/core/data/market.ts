import { isMeal, mealInfo } from './food';
import { entries, GOOD_IDS, isCropSeed, SEEDS, type GoodId, type Goods } from './goods';
import { WORTH } from './surprises';

/**
 * What everything is worth in coins. One number for each thing (`worthOf`) decides all prices, so a new good has
 * the right ones by itself. Raw goods bring the least, work on them brings more, and buying costs the most, so
 * nobody gets rich by carrying things from one side of a stall to the other.
 */
export const COINS = {
  /** For each point of worth, when the player sells goods. */
  goods: 2,
  /** When they sell gear, by what went into it. */
  gear: 3,
  /** When they buy something. */
  buying: 5,
} as const;

export const MARKET = {
  /** A trader pays the full price for so many of one kind, until there is something new on the stall. */
  plenty: 20,
  /** And this part of it for the rest. What is worth too little then is not bought at all. */
  after: 0.5,
  /** Things that somebody waits for: how many kinds, and how much better they pay. */
  wanted: { kinds: 3, pays: 1.5 },
  /** What cooking adds to the worth of what went into a meal. */
  cooked: 1.3,
} as const;

/** What the traders buy, but never ask for in a swap. That list is `WORTH`. */
const ALSO: Partial<Record<GoodId, number>> = {
  charcoal: 2,
  sand: 1.5,
  nails: 2,
  arrow: 0.6,
  featherarrow: 1,
  rune: 0.5,
  flint: 0.5,
  worm: 0.5,
  glowcap: 2,
  feather: 1,
  milk: 4,
  chicken: 5,
  mutton: 7,
  beef: 8,
  hide: 6,
  venison: 12,
  antler: 14,
  amber: 5,
  moonstone: 7,
  jade: 10,
  aquamarine: 14,
  sapphire: 19,
  amethyst: 25,
  diamond: 40,
  heartwood: 14,
  honey: 6,
  mushroom: 2.5,
  syrup: 7,
  geode: 12,
  farstone: 30,
  starstone: 80,
};
/** Nobody can sell these by mistake: they are won or given, and some of them only once. */
export const KEPT = ['ember', 'cog', 'glass', 'string', 'silverantler'] as const satisfies readonly GoodId[];
export const canSell = (good: GoodId): boolean => !(KEPT as readonly GoodId[]).includes(good);

function work(good: GoodId): number {
  const known = WORTH[good] ?? ALSO[good];
  if (known !== undefined) return known;
  if (isMeal(good))
    return MARKET.cooked * entries(mealInfo(good).cost).reduce((sum, [id, n]) => sum + work(id) * n, 0);
  // A crop that is planted gives three seeds.
  if (isCropSeed(good)) return work(SEEDS[good]) / 3;
  return 0;
}
const ALL = Object.fromEntries(GOOD_IDS.map((good) => [good, work(good)])) as Record<GoodId, number>;
/** What one piece is worth, next to the one point of plain wood. */
export const worthOf = (good: GoodId): number => ALL[good];
export const worthOfAll = (goods: Goods): number =>
  entries(goods).reduce((sum, [good, n]) => sum + worthOf(good) * n, 0);

/** Coins for one piece at the full price. */
export const coinsForGood = (good: GoodId, wanted = false): number =>
  Math.max(1, Math.round(worthOf(good) * COINS.goods * (wanted ? MARKET.wanted.pays : 1)));
/** Coins for gear, by what it was made of. */
export const coinsForGear = (cost: Goods): number => Math.max(1, Math.round(worthOfAll(cost) * COINS.gear));
/** What the player pays for goods. */
export const priceOfGoods = (goods: Goods): number => Math.ceil(worthOfAll(goods) * COINS.buying);
