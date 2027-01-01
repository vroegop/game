import type { PictureId } from '../assets/pictures';
import { entries, GOODS } from '../core/data';
import type { Stock } from '../core/rules/stock';
import { cameFrom } from './goods';
import type { Price } from './priceTip';

/** One thing in a price, in words. */
export interface PriceLine {
  picture: PictureId;
  name: string;
  has: number;
  needs: number;
  missing: number;
  /** Where to get more. */
  from: string;
}

/** Everything in a price by its name. What is missing comes first. */
export function linesOf({ goods = {}, gems = 0, coins = 0 }: Price, stock: Stock): PriceLine[] {
  const line = (picture: PictureId, name: string, has: number, needs: number, from: string): PriceLine => ({
    picture,
    name,
    has,
    needs,
    missing: Math.max(0, needs - has),
    from,
  });
  const lines = entries(goods).map(([good, n]) =>
    line(good, GOODS[good].name, stock.count(good), n, cameFrom(good)),
  );
  if (gems) lines.push(line('gem', 'Gems', stock.gems, gems, 'From quests, friends and old stones'));
  if (coins) lines.push(line('coin', 'Coins', stock.coins, coins, 'Juno pays them for what you sell'));
  return lines.sort((a, b) => Number(b.missing > 0) - Number(a.missing > 0));
}
