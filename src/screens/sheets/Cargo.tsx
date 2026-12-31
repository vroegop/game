import { useState } from 'react';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { entries, GOODS, isLight, loadOf, type GoodId, type Goods } from '../../core/data';
import type { Ashore } from '../../core/rules/stock';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { Load } from './Backpack';

/** Neither side ever looks emptier than one row. */
const FEWEST = 4;
const AMOUNTS = [
  { name: 'All', most: Infinity },
  { name: '10', most: 10 },
  { name: '1', most: 1 },
] as const;
const PLACES = { chest: 'Chest', pack: 'Backpack' } as const;

/**
 * Two sides, as in every game with chests: the boat above, and the backpack or the chest of the island below.
 * A tap on something brings it to the other side, and the arrows between them bring everything.
 */
export function Cargo() {
  const { home } = useGame((s) => s.game);
  const stock = useLive((g) => g.player.stock);
  const { hold, inHold, holdSize, inPack, carry, land } = stock;
  const ashore = useLive((g) => g.player.stock.land !== null);
  const [wanted, setWanted] = useState<Ashore>('chest');
  const [amount, setAmount] = useState<(typeof AMOUNTS)[number]>(AMOUNTS[0]);
  const place = stock.hasChest ? wanted : 'pack';
  const near = stock.goodsIn(place);
  const onBoard = heavy(hold);
  const below = heavy(near);
  const canTake = onBoard.some((good) => stock.canUnload(good, place));
  const canLoad = below.some((good) => stock.canLoad(good, place));
  const where = place === 'chest' ? 'chest' : 'backpack';
  // On an islet or at sea there is nothing to build with it.
  const hint = !ashore
    ? 'The hold is the chest of your boat. What you gather goes in when you go on board.'
    : stock.hasChest
      ? null
      : land
        ? 'What is on board also counts when you build on this shore. With a chest here, everything can be unloaded at once.'
        : null;
  return (
    <div className="cargo">
      <Load title="On board" n={inHold} of={holdSize} />
      <Side
        goods={onBoard}
        from={hold}
        to={`to the ${where}`}
        canMove={(good) => stock.canUnload(good, place) > 0}
        onMove={(good) => home.takeCargo(place, good, amount.most)}
      />
      <div className="cargo__between">
        <Button disabled={!canTake} onClick={() => home.takeCargo(place)}>
          <Icon name="down" />
          Take all
        </Button>
        <div className="tabs tabs--small" role="radiogroup" aria-label="How much a tap brings over">
          {AMOUNTS.map((one) => (
            <Button
              key={one.name}
              look="plain"
              role="radio"
              aria-checked={one === amount}
              onClick={() => setAmount(one)}
            >
              {one.name}
            </Button>
          ))}
        </div>
        <Button disabled={!canLoad} onClick={() => home.loadBoat(place)}>
          <Icon name="up" />
          Load all
        </Button>
      </div>
      {stock.hasChest && (
        <div className="tabs" role="radiogroup" aria-label="Where to">
          {(['chest', 'pack'] as const).map((id) => (
            <Button
              key={id}
              look="plain"
              role="radio"
              aria-checked={id === place}
              onClick={() => setWanted(id)}
            >
              {PLACES[id]}
            </Button>
          ))}
        </div>
      )}
      {place === 'pack' ? (
        <Load title="In your backpack" n={inPack} of={carry} />
      ) : (
        <h3 className="load">
          In the chests on this island <small>{loadOf(near)}</small>
        </h3>
      )}
      <Side
        goods={below}
        from={near}
        most={place === 'chest' ? (good) => stock.limit(good) : undefined}
        to="on board"
        canMove={(good) => stock.canLoad(good, place) > 0}
        onMove={(good) => home.loadBoat(place, good, amount.most)}
      />
      {hint && <p className="note">{hint}</p>}
    </div>
  );
}
/** Small things weigh nothing and stay with the player. */
const heavy = (goods: Goods): GoodId[] =>
  entries(goods)
    .filter(([good, n]) => n > 0 && !isLight(good))
    .map(([good]) => good);

interface SideProps {
  goods: readonly GoodId[];
  from: Goods;
  /** The limit of each kind, for a chest. */
  most?: (good: GoodId) => number;
  /** Where a tap brings it. */
  to: string;
  canMove: (good: GoodId) => boolean;
  onMove: (good: GoodId) => void;
}
function Side({ goods, from, most, to, canMove, onMove }: SideProps) {
  return (
    <div className="slots slots--small">
      {goods.map((good) => (
        <Button
          key={good}
          look="plain"
          className="slot"
          disabled={!canMove(good)}
          aria-label={`Bring ${GOODS[good].name.toLowerCase()} ${to}, ${from[good]} here`}
          onClick={() => onMove(good)}
        >
          <Picture id={good} />
          <b>
            {from[good]}
            {most && <small>/{most(good)}</small>}
          </b>
        </Button>
      ))}
      {Array.from({ length: Math.max(0, FEWEST - goods.length) }, (_, i) => (
        <div key={i} className="slot slot--empty" />
      ))}
    </div>
  );
}
