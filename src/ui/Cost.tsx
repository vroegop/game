import { entries, GOODS, type Goods } from '../core/data';
import { useLive } from '../app/live';
import { Picture } from './Picture';

interface CostProps {
  goods?: Goods;
  gems?: number;
  coins?: number;
  /** Nothing has to be paid now, so nothing is short. */
  later?: boolean;
  /** With words, where there is room for them. */
  named?: boolean;
}
/** A price in pictures and numbers. What the player is short of turns red. */
export function Cost({ goods = {}, gems = 0, coins = 0, later = false, named = false }: CostProps) {
  const stock = useLive((g) => g.player.stock);
  return (
    <span className="cost">
      {entries(goods).map(([good, n]) => (
        <i key={good} className={!later && stock.count(good) < n ? 'short' : ''}>
          <Picture id={good} label={named ? '' : GOODS[good].name} />
          {n}
          {named && ` ${GOODS[good].name.toLowerCase()}`}
        </i>
      ))}
      {gems > 0 && (
        <i className={stock.gems < gems ? 'short' : ''}>
          <Picture id="gem" label="Gems" />
          {gems}
        </i>
      )}
      {coins > 0 && (
        <i className={stock.coins < coins ? 'short' : ''}>
          <Picture id="coin" label="Coins" />
          {coins}
        </i>
      )}
    </span>
  );
}
