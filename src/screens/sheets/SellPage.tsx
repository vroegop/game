import { useState } from 'react';
import { gains } from '../../app/gear';
import { useLive } from '../../app/live';
import { itemPicture } from '../../app/names';
import { GOODS, grouped, itemInfo, type GoodId, type GroupName } from '../../core/data';
import type { Market, Sale } from '../../core/home/market';
import { nameOfCopy, worthOfCopy } from '../../core/rules/items';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { useHold } from '../../ui/hooks';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { SheetFoot } from '../../ui/Sheet';
import { LONG, Parts } from './Backpack';
import { ItemFoot } from './ItemFoot';
import { ItemPicture } from './ItemPicture';

/** One thing on the page: a kind of goods, or a place in the gear bag. */
type Picked = { good: GoodId } | { item: number };
interface Props {
  market: Market;
  /** Whose market it is. */
  name: string;
}

/** Everything that the player can sell to a trader. What is tapped is sold at the bottom, and can come back there. */
export function SellPage({ market, name }: Props) {
  const items = useLive((g) => g.player.items);
  const goods = useLive(() => market.goods);
  const [group, setGroup] = useState<GroupName | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const { bag } = items;
  const groups = grouped(goods);
  const part = groups.find((one) => one.name === group);
  const shown = part ? [part] : groups;
  const isLong = goods.length > LONG;
  const good = picked && 'good' in picked && goods.includes(picked.good) ? picked.good : null;
  const item = picked && 'item' in picked && bag[picked.item] ? picked.item : null;
  const copy = item === null ? null : bag[item]!;
  const undo = <Undo market={market} />;
  return (
    <>
      <Wanted market={market} picked={good} onPick={(id) => setPicked({ good: id })} />
      {isLong && <Parts groups={groups} chosen={part?.name ?? null} onPick={setGroup} />}
      {bag.length > 0 && !part && (
        <section>
          <h4 className="slots__group">Your gear bag</h4>
          <div className="slots slots--gear">
            {bag.map(({ id }, i) => (
              <GearSlot
                key={`${i}${id}`}
                index={i}
                picked={i === item}
                onPick={() => setPicked({ item: i })}
              />
            ))}
          </div>
        </section>
      )}
      {shown.map((one) => (
        <section key={one.name}>
          <h4 className="slots__group">{one.name}</h4>
          <div className="slots">
            {one.goods.map((id) => (
              <GoodSlot
                key={id}
                good={id}
                market={market}
                picked={id === good}
                onPick={() => setPicked({ good: id })}
              />
            ))}
          </div>
        </section>
      ))}
      {!bag.length && !goods.length && (
        <p className="note">
          You have nothing to sell here. Bring it in your backpack, or keep it in a chest on this island.
        </p>
      )}
      {good && <SellGood key={good} good={good} market={market} name={name} />}
      {copy && (
        <ItemFoot copy={copy} items={items} more={undo}>
          <Button
            cue={null}
            aria-label={`Sell ${nameOfCopy(copy)} for ${worthOfCopy(copy)} coins`}
            onClick={() => {
              market.sellItem(item!);
              // What slides into its place is not what the player picked.
              setPicked(null);
            }}
          >
            Sell
            <Cost coins={worthOfCopy(copy)} />
          </Button>
        </ItemFoot>
      )}
      {!good && !copy && market.sold.length > 0 && <SheetFoot label="What you sold">{undo}</SheetFoot>}
    </>
  );
}

/** What somebody waits for, also when the player has none of it: it is a reason to bring some. */
function Wanted(props: { market: Market; picked: GoodId | null; onPick: (good: GoodId) => void }) {
  const { market, picked, onPick } = props;
  const stock = useLive((g) => g.player.stock);
  if (!market.wanted.length) return null;
  return (
    <section className="wanted" aria-label="Wanted now">
      <p>
        <b>Wanted now</b>
        <small>Pays half as much again</small>
      </p>
      {market.wanted.map((good) => (
        <Button
          key={good}
          look="plain"
          className="wanted__one"
          aria-pressed={good === picked}
          aria-label={`${GOODS[good].name}, ${market.priceOf(good)} coins each`}
          disabled={!stock.count(good)}
          onClick={() => onPick(good)}
        >
          <Picture id={good} />
          <Price coins={market.priceOf(good)} />
        </Button>
      ))}
    </section>
  );
}

const Price = ({ coins }: { coins: number }) => (
  <b>
    <Picture id="coin" />
    {coins}
  </b>
);

interface SlotProps {
  picked: boolean;
  onPick: () => void;
}
function GearSlot({ index, picked, onPick }: SlotProps & { index: number }) {
  const copy = useLive((g) => g.player.items.bag[index])!;
  const { name, worth, tier } = itemInfo(copy.id);
  // Nobody should sell what they would rather wear.
  const isBetter = useLive((g) => gains(g.player.items, copy));
  return (
    <Button
      look="plain"
      className="slot slot--priced"
      data-tier={tier}
      aria-pressed={picked}
      aria-label={`${name}, ${worth} coins${isBetter ? ', better than what you wear' : ''}`}
      onClick={onPick}
    >
      <ItemPicture copy={copy} />
      <Price coins={worth} />
      {isBetter && <Icon name="up" className="slot__better" />}
    </Button>
  );
}
function GoodSlot({ good, market, picked, onPick }: SlotProps & { good: GoodId; market: Market }) {
  const n = useLive((g) => g.player.stock.count(good));
  const coins = market.priceOf(good);
  const isWanted = market.wanted.includes(good);
  const isLess = !market.fullPriceFor(good);
  return (
    <Button
      look="plain"
      className={`slot slot--priced ${isWanted ? 'slot--wanted' : ''} ${isLess ? 'slot--less' : ''}`}
      aria-pressed={picked}
      aria-label={`${GOODS[good].name}, ${n} here, ${coins} coins each`}
      onClick={onPick}
    >
      <Picture id={good} />
      <Price coins={coins} />
      <span className="slot__count">{n}</span>
    </Button>
  );
}

/** How many to sell, and what they bring. */
function SellGood({ good, market, name }: Props & { good: GoodId }) {
  const most = useLive(() => market.mostOf(good));
  const has = useLive((g) => g.player.stock.count(good));
  const [wish, setWish] = useState(1);
  const n = Math.min(wish, most);
  const coins = market.coinsFor(good, n);
  const label = GOODS[good].name;
  return (
    <SheetFoot label={label}>
      <div className="foot__head">
        <span className="foot__plate">
          <Picture id={good} />
        </span>
        <p className="foot__name">
          <b>{label}</b>
          <small>{priceWords(market, good, has, name)}</small>
        </p>
      </div>
      <div className="sell">
        <Step by={-1} n={n} most={most} onStep={setWish} />
        <output aria-label="How many">{n}</output>
        <Step by={1} n={n} most={most} onStep={setWish} />
        <Button look="sand" disabled={n >= most} onClick={() => setWish(most)}>
          All {most}
        </Button>
        <Button
          className="sell__go"
          cue={null}
          disabled={!n}
          aria-label={`Sell ${n} ${label.toLowerCase()} for ${coins} coins`}
          onClick={() => {
            market.sell(good, n);
            setWish(1);
          }}
        >
          Sell
          <Cost coins={coins} />
        </Button>
      </div>
      <Undo market={market} />
    </SheetFoot>
  );
}
/** Why it costs what it costs. */
function priceWords(market: Market, good: GoodId, has: number, name: string): string {
  const { full, after } = market.pricesOf(good);
  const left = market.fullPriceFor(good);
  if (!left) {
    if (!after) return `${name} has enough of it until new goods come in`;
    return `${name} has plenty and pays ${after} each until new goods come in`;
  }
  const then = after ? `then ${after}` : 'then no more';
  const price = has > left ? `${full} each for the next ${left}, ${then}` : `${full} coins each`;
  return market.wanted.includes(good) ? `Somebody waits for it! ${price}` : `You have ${has}. ${price}`;
}

/** One more or one less. A finger that stays down goes on. */
function Step(props: { by: 1 | -1; n: number; most: number; onStep: (n: number) => void }) {
  const { by, n, most, onStep } = props;
  const canStep = by > 0 ? n < most : n > 1;
  const step = () => {
    if (canStep) onStep(n + by);
    return canStep;
  };
  const hold = useHold(step);
  return (
    <Button
      look="sand"
      className="sell__step"
      aria-label={by > 0 ? 'One more' : 'One less'}
      disabled={!canStep}
      onPointerDown={hold.start}
      onClick={() => !hold.wasHeld() && step()}
    >
      {by > 0 ? '+' : '−'}
    </Button>
  );
}

const nameOf = (sale: Sale) =>
  'copy' in sale ? nameOfCopy(sale.copy) : `${sale.n} ${GOODS[sale.good].name.toLowerCase()}`;
/** What was sold last. Each one that comes back shows the one before it, until the player walks on. */
function Undo({ market }: { market: Market }) {
  const sale = useLive(() => market.sold[0]);
  const problem = useLive(() => (sale ? market.problemWith(sale) : ''));
  if (!sale) return null;
  return (
    <div className="sold">
      <Picture id={'copy' in sale ? itemPicture(sale.copy.id) : sale.good} />
      <span>
        Sold {nameOf(sale)}
        {problem && <small>{problem}</small>}
      </span>
      <Button
        look="plum"
        cue={null}
        disabled={problem !== ''}
        aria-label={`Take back ${nameOf(sale)} for ${sale.coins} coins`}
        onClick={() => market.takeBack(0)}
      >
        Take back
        <Cost coins={sale.coins} />
      </Button>
    </div>
  );
}
