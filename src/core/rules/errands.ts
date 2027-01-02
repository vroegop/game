import {
  effortOf,
  ERRAND,
  findsOf,
  isHardWon,
  WAY_IDS,
  type FindKind,
  type GoodId,
  type Goods,
  type WayId,
} from '../data';
import type { Rng } from '../rng';
import type { Quests } from './quests';
import type { LandId, Stock } from './stock';

/** Something that the player can send a helper out for. */
export interface Errand {
  way: WayId;
  goods: Goods;
}
/** What decides which errands are of use to the player. */
interface Needs {
  stock: Stock;
  quests: Quests;
  /** The island where the haul goes in the chest. */
  land: LandId;
  /** What each haul is worth, all together. */
  worth: number;
}

/** What a haul is worth for a player who gained so many levels, and with this level of building. */
export function haulWorth(levelsGained: number, building: number): number {
  const { first, perLevel, most } = ERRAND.worth;
  return Math.min(most, first + levelsGained * perLevel) * (1 + (building - 1) * ERRAND.perBuilding);
}

/** What most of a haul is, and what comes with it. */
const MIX: Record<WayId, { main: readonly FindKind[]; sides: readonly FindKind[] }> = {
  woods: { main: ['wood'], sides: ['rock'] },
  hills: { main: ['rock'], sides: ['wild'] },
  wilds: { main: ['rock', 'wood'], sides: ['wild', 'wild'] },
};

/** One errand for every way. The best materials that the player knows come most, and what there is little of. */
export function planErrands(needs: Needs, rng: Rng): Errand[] {
  const { stock, quests, land, worth } = needs;
  const known = (kind: FindKind) =>
    findsOf(kind).flatMap(({ good, after }) => (!after || quests.did(after) ? [good] : []));
  const chanceOf = (kind: FindKind, index: number, of: number): number => {
    if (kind === 'wild') return 1;
    const { newest } = ERRAND;
    return newest[Math.min(of - 1 - index, newest.length - 1)]!;
  };
  /** Something of these kinds, and rather nothing that another card has too. */
  const draw = (kinds: readonly FindKind[], not: readonly GoodId[], rather: ReadonlySet<GoodId>) => {
    const all = kinds.flatMap((kind) =>
      known(kind).map((good, i, list) => {
        const filled = Math.min(1, stock.stored(good, land) / stock.limit(good, land));
        return { good, weight: chanceOf(kind, i, list.length) * (1.1 - filled) };
      }),
    );
    const fits = all.filter(({ good }) => !not.includes(good));
    const fresh = fits.filter(({ good }) => !rather.has(good));
    return weighted(fresh.length ? fresh : fits, rng);
  };

  const mains = new Set<GoodId>();
  const shown = new Set<GoodId>();
  return WAY_IDS.map((way) => {
    const { main, sides } = MIX[way];
    const goods: GoodId[] = [];
    const first = draw(main, [], mains) ?? draw(['wood'], [], mains)!;
    goods.push(first);
    mains.add(first);
    for (const kind of sides) {
      const side = draw([kind], goods, shown) ?? draw(['rock', 'wood'], goods, shown);
      if (!side) continue;
      goods.push(side);
      shown.add(side);
    }
    const more = () => draw(['wood', 'rock'], goods, shown);
    return { way, goods: fill(goods, worth, stock, land, more) };
  });
}
function weighted(list: readonly { good: GoodId; weight: number }[], rng: Rng): GoodId | undefined {
  let left = rng.next() * list.reduce((sum, { weight }) => sum + weight, 0);
  return (list.find(({ weight }) => (left -= weight) < 0) ?? list.at(-1))?.good;
}

/**
 * So much of each that all of it has this worth, and at least one. What is hard to get counts for more (`effortOf`), so
 * there is less of it. `more` gives another kind when the chest cannot hold
 * enough of these.
 */
function fill(
  kinds: readonly GoodId[],
  worth: number,
  stock: Stock,
  land: LandId,
  more: () => GoodId | undefined,
): Goods {
  const goods: Goods = {};
  let left = worth;
  const add = (good: GoodId, value: number) => {
    const has = goods[good] ?? 0;
    const room = Math.floor(stock.limit(good, land) * ERRAND.ofStorage) - has;
    const n = Math.min(room, Math.max(has ? 0 : 1, Math.round(value / effortOf(good))));
    if (n <= 0) return;
    goods[good] = has + n;
    left -= n * effortOf(good);
  };
  const [main, ...sides] = kinds as [GoodId, ...GoodId[]];
  add(main, sides.length ? worth * ERRAND.main : worth);
  for (const good of sides) add(good, (worth * (1 - ERRAND.main)) / sides.length);
  // What is left goes to what is easy to get, so that a small chest never means a basket full of fish.
  for (const good of kinds) if (!isHardWon(good)) add(good, left);
  // The chest holds too little of these, so something else fills the basket.
  const other = left > worth * 0.15 ? more() : undefined;
  if (other) {
    const last = kinds.length < ERRAND.kinds ? null : kinds.at(-1)!;
    if (last) {
      left += goods[last]! * effortOf(last);
      delete goods[last];
    }
    add(other, left);
  }
  return goods;
}
