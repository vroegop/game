import { entries, GOODS, type Goods } from '../core/data';
import { useLive } from '../app/live';
import { Picture } from './Picture';

interface CostProps {
  goods?: Goods;
  gems?: number;
  /** Nothing has to be paid now, so nothing is short. */
  later?: boolean;
}
/** A price in pictures and numbers. What the player is short of turns red. */
export function Cost({ goods = {}, gems = 0, later = false }: CostProps) {
  const stock = useLive((g) => g.player.stock);
  return (
    <span className="cost">
      {entries(goods).map(([good, n]) => (
        <i key={good} className={!later && stock.count(good) < n ? 'short' : ''}>
          <Picture id={good} label={GOODS[good].name} />
          {n}
        </i>
      ))}
      {gems > 0 && (
        <i className={stock.gems < gems ? 'short' : ''}>
          <Picture id="gem" label="Gems" />
          {gems}
        </i>
      )}
    </span>
  );
}
