import {
  CHESTS,
  COIN_WARES,
  entries,
  FLOTSAM,
  FROM_AFAR,
  ORDERS,
  priceOfGoods,
  SEEDS,
  STAPLES,
  TRADER,
  WORTH,
  type ChestId,
  type DeedId,
  type GoodId,
  type Goods,
  type Loot,
  type PieceId,
} from '../data';
import type { Rng } from '../rng';
import type { Quests } from './quests';
import type { Stock } from './stock';

/** What decides which things are of use to the player. */
export interface Taste {
  stock: Stock;
  quests: Quests;
  /** Plans that the player does not have yet. */
  plans: readonly PieceId[];
  /** Whether the player follows a treasure map already. */
  hasMap: boolean;
}
/** Something for something, a few times. */
export interface Deal {
  give: Goods;
  get: Loot;
  /** How often it is still for sale. */
  left: number;
}
/** Something for coins, a few times. */
export interface Ware {
  get: Loot;
  coins: number;
  left: number;
}
export interface Order {
  give: Goods;
  gems: number;
  /** Which of `ORDERS` it is. */
  index: number;
}

const knows = (quests: Quests, after?: DeedId) => !after || quests.did(after);
const inside = (rng: Rng, [least, most]: readonly [number, number]) => rng.int(least, most);

/** What a crate from the sea can hold: things the player knows and has room for. */
export function flotsam({ stock, quests }: Taste, rng: Rng): Goods {
  const kinds = entriesOf(FLOTSAM).filter(
    ([good, { after }]) => knows(quests, after) && stock.room(good) > 0,
  );
  if (!kinds.length) return {};
  // A little of something is no surprise, so what fits as a whole goes first.
  const whole = kinds.filter(([good, { n }]) => stock.room(good) >= n);
  const [good, { n }] = rng.pick(whole.length ? whole : kinds);
  return { [good]: Math.min(n, stock.room(good)) };
}
const entriesOf = <T>(table: Partial<Record<GoodId, T>>) => Object.entries(table) as [GoodId, T][];

export function chestLoot(id: ChestId, taste: Taste, rng: Rng): Loot {
  const { gems, seeds, kinds, map, plan } = CHESTS[id];
  const goods: Goods = {};
  for (let i = 0; i < kinds; i++)
    for (const [good, n] of entries(flotsam(taste, rng))) goods[good] = Math.max(goods[good] ?? 0, n);
  const loot: Loot = { gems: inside(rng, gems), seeds: inside(rng, seeds), goods };
  if (!taste.hasMap && rng.chance(map)) loot.map = true;
  if (taste.plans.length && rng.chance(plan)) loot.plan = rng.pick(taste.plans);
  return loot;
}

/**
 * The trader asks for what lies in the way: the fullest stocks first, and at most two kinds. `spoken`
 * is what other swaps of today ask for already, so the player can take them all.
 */
export function priceFor(
  value: number,
  stock: Stock,
  { not = [], spoken = {} }: { not?: readonly GoodId[]; spoken?: Goods } = {},
): Goods {
  const most = (good: GoodId) => Math.floor(stock.limit(good) * TRADER.asks);
  const spare = (good: GoodId) => Math.max(0, stock.count(good) - (spoken[good] ?? 0));
  /** What they can pay of it now goes first, and then what fills the most of its storage. */
  const ease = ([good, worth]: readonly [GoodId, number]) =>
    Math.min(1, (Math.min(spare(good), most(good)) * worth) / value) + spare(good) / stock.limit(good);
  const goods = entriesOf(WORTH).filter(([good]) => !not.includes(good));
  goods.sort((a, b) => ease(b) - ease(a) || a[1] - b[1]);
  const price: Goods = {};
  let left = value;
  for (const [good, worth] of goods.slice(0, 2)) {
    const n = Math.min(Math.ceil(left / worth), most(good));
    price[good] = n;
    left -= n * worth;
    if (left <= 0) break;
  }
  return price;
}

/** What lies on the stall: something useful, something from far away, and something special. More swaps bring more of the first two. */
export function traderDeals(taste: Taste, rng: Rng, swaps = 3): Deal[] {
  const { stock, quests } = taste;
  const deals: Deal[] = [];
  const spoken: Goods = {};
  const offer = (value: number, get: Loot, left: number) => {
    const not = entries(get.goods ?? {}).map(([good]) => good);
    const give = priceFor(value * TRADER.profit, stock, { not, spoken });
    for (const [good, n] of entries(give)) spoken[good] = (spoken[good] ?? 0) + n;
    deals.push({ give, get, left });
  };
  const byRoom = STAPLES.filter(({ good, after }) => knows(quests, after) && stock.room(good) > 0).sort(
    (a, b) => stock.count(a.good) / stock.limit(a.good) - stock.count(b.good) / stock.limit(b.good),
  );
  const staple = byRoom[0];
  const afar = FROM_AFAR.filter(
    ({ good, after }) => knows(quests, after) && good !== staple?.good && stock.room(good) > 0,
  ).slice(-2);
  const rare = afar.length ? rng.pick(afar) : undefined;
  const { seeds } = TRADER;
  const kinds: readonly (readonly [value: number, get: Loot])[] = [
    ...[staple, rare].flatMap((thing) => (thing ? [inGoods(thing)] : [])),
    [seeds.n * seeds.worth, { seeds: seeds.n }],
  ];
  // Two of the three, and always the useful one when there is any.
  const [first, second] = [kinds[0]!, kinds.length > 2 && rng.chance(0.4) ? kinds[2]! : kinds[1]];
  offer(...first, 2);
  if (second) offer(...second, 2);
  const sold = deals.flatMap(({ get }) => entries(get.goods ?? {}).map(([good]) => good));
  const others = [...byRoom.slice(1, 3), ...afar].filter(({ good }) => !sold.includes(good));
  for (let i = 3; i < swaps && others.length; i++) {
    const [other] = others.splice(others.indexOf(rng.pick(others)), 1);
    offer(...inGoods(other!), 2);
  }

  if (taste.plans.length) offer(TRADER.plan, { plan: taste.plans[0]! }, 1);
  else if (!taste.hasMap) offer(TRADER.map, { map: true }, 1);
  else offer(seeds.n * seeds.worth * 1.8, { seeds: seeds.n * 2 }, 1);
  return deals;
}
const inGoods = ({ good, n }: { good: GoodId; n: number }): [value: number, get: Loot] => [
  n * WORTH[good]!,
  { goods: { [good]: n } },
];

/** What the trader sells for coins: bait, seeds, and something nice when there is any. */
export function coinWares(
  { stock, quests, plans, hasMap }: Taste,
  rng: Rng,
  deals: readonly Deal[],
  kinds: number = COIN_WARES.goods,
): Ware[] {
  const { worms, glowcaps, cropSeeds, treeSeeds, plan, map } = COIN_WARES;
  const wares: Ware[] = [];
  // Not what somebody can swap for today, and first what the player has the least of.
  const swappedFor = deals.flatMap(({ get }) => entries(get.goods ?? {}).map(([good]) => good));
  const materials = new Map(
    [...STAPLES, ...FROM_AFAR]
      .filter(({ good, after }) => knows(quests, after) && !swappedFor.includes(good) && stock.room(good) > 0)
      .map(({ good, n }) => [good, n]),
  );
  const fewest = [...materials].sort(([a], [b]) => stock.count(a) - stock.count(b));
  for (const [good, n] of fewest.slice(0, kinds))
    wares.push({ get: { goods: { [good]: n } }, coins: priceOfGoods({ [good]: n }), left: 3 });
  if (quests.did('fish')) wares.push({ get: { goods: { worm: worms.n } }, coins: worms.coins, left: 3 });
  if (quests.did('seafish'))
    wares.push({ get: { goods: { glowcap: glowcaps.n } }, coins: glowcaps.coins, left: 2 });
  const grown = entriesOf(SEEDS).filter(([, crop]) => quests.did(`grew:${crop}`));
  if (grown.length) {
    const [seed, crop] = rng.pick(grown);
    const coins = Math.ceil(priceOfGoods({ [crop]: cropSeeds.n }) * cropSeeds.share);
    wares.push({ get: { goods: { [seed]: cropSeeds.n } }, coins, left: 2 });
  }
  wares.push({ get: { seeds: treeSeeds.n }, coins: treeSeeds.coins, left: 2 });
  const swapped = deals.map(({ get }) => get.plan);
  const other = plans.find((id) => !swapped.includes(id));
  if (other) wares.push({ get: { plan: other }, coins: plan, left: 1 });
  else if (!hasMap && !deals.some(({ get }) => get.map))
    wares.push({ get: { map: true }, coins: map, left: 1 });
  return wares;
}

/** Something that someone across the sea asked for. Gems for whoever has it. */
export function traderOrder({ quests, stock }: Taste, rng: Rng, pays = 1): Order | null {
  const open = ORDERS.filter(({ after }) => knows(quests, after));
  if (!open.length) return null;
  const order = rng.pick(open);
  const { good, worth = WORTH[good] ?? 1 } = order;
  const n = Math.min(order.n, stock.limit(good));
  const gems = Math.max(TRADER.leastGems, Math.round(n * worth * TRADER.pays * pays));
  return { give: { [good]: n }, gems, index: ORDERS.indexOf(order) };
}
