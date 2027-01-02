import { useState } from 'react';
import { isJewel, isTool, pilesOf, SLOT_PICTURES, type Pile } from '../../app/gear';
import { useLive } from '../../app/live';
import { itemPicture } from '../../app/names';
import { useGame } from '../../app/store';
import {
  ARMOUR_SLOTS,
  GEAR_BAG,
  GEAR_CHEST,
  isToolSlot,
  itemInfo,
  pieceInfo,
  SUIT_IDS,
  suitInfo,
  type SuitId,
} from '../../core/data';
import { nameOfCopy, type GearPlace, type Items } from '../../core/rules/items';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import { ItemFoot, Pips } from './ItemFoot';
import { ItemPicture } from './ItemPicture';
import type { SheetProps } from './SheetLayer';

const PLACES = {
  chest: { name: 'Chest', size: GEAR_CHEST },
  bag: { name: 'Gear bag', size: GEAR_BAG },
} as const satisfies Record<GearPlace, unknown>;

/** Armour lies here by suit, so that it shows what is missing. A whole suit can go on a stand. */
export function GearChestSheet({ leaving, onClose }: SheetProps) {
  const { home } = useGame((s) => s.game);
  const items = useLive((g) => g.player.items);
  const [place, setPlace] = useState<GearPlace>('chest');
  const [index, setIndex] = useState<number | null>(null);
  const copy = index === null ? undefined : items[place][index];
  const other = place === 'bag' ? 'chest' : 'bag';
  const toggle = (i: number) => setIndex(i === index ? null : i);
  const move = () => {
    items.move(place, index!);
    setIndex(null);
  };
  /** What lies in the chest goes through the bag. */
  const wear = () => {
    if (place === 'chest') items.move('chest', index!);
    home.wear(place === 'chest' ? items.bag.length - 1 : index!);
    setIndex(null);
  };
  return (
    <Sheet title="Gear chest" tall leaving={leaving} onClose={onClose}>
      <div className="stores" role="radiogroup" aria-label="Place">
        {(Object.keys(PLACES) as GearPlace[]).map((id) => {
          const { name, size } = PLACES[id];
          const n = items[id].length;
          return (
            <Button
              key={id}
              look="plain"
              role="radio"
              aria-checked={id === place}
              aria-label={`${name}, ${n} of ${size}`}
              className={`store ${n >= size ? 'store--full' : ''}`}
              onClick={() => {
                setPlace(id);
                setIndex(null);
              }}
            >
              <b>{name}</b>
              <small>
                {n} / {size}
              </small>
              <span className="bar">
                <i style={{ width: `${(n / size) * 100}%` }} />
              </span>
            </Button>
          );
        })}
      </div>
      {items.bag.length > 0 && (
        <Button
          look="sand"
          className="gear-chest__all"
          disabled={!items.roomIn('chest')}
          onClick={() => {
            items.stowAll();
            setPlace('chest');
            setIndex(null);
          }}
        >
          <Icon name="down" />
          Store everything from your bag
        </Button>
      )}
      {place === 'chest' ? (
        <InChest items={items} index={index} onPick={toggle} />
      ) : (
        <Piles name="" piles={pilesOf(items.bag)} index={index} onPick={toggle} />
      )}
      {!items[place].length && (
        <p className="note">
          {place === 'bag'
            ? 'Your gear bag is empty.'
            : 'Put all five pieces of one kind in here, and you can show them on an armour stand.'}
        </p>
      )}
      {copy && (
        <ItemFoot
          copy={copy}
          items={items}
          more={
            <div className="foot__buttons">
              <Button look="sand" disabled={!items.roomIn(other)} onClick={move}>
                {!items.roomIn(other)
                  ? `The ${other} is full`
                  : place === 'chest'
                    ? 'To your bag'
                    : 'Into the chest'}
              </Button>
              <Button cue={null} disabled={place === 'chest' && !items.roomIn('bag')} onClick={wear}>
                {isToolSlot(itemInfo(copy.id).slot) ? 'Use it' : 'Wear it'}
              </Button>
            </div>
          }
        />
      )}
    </Sheet>
  );
}

interface PickProps {
  index: number | null;
  onPick: (index: number) => void;
}
function InChest({ items, ...pick }: PickProps & { items: Items }) {
  const piles = pilesOf(items.chest);
  const begun = SUIT_IDS.map((id) => ({ id, n: partOf(piles, id) }))
    .filter(({ n }) => n > 0)
    .sort((a, b) => b.n - a.n || suitInfo(b.id).tier - suitInfo(a.id).tier);
  return (
    <>
      {begun.map(({ id, n }) => (
        <Suit key={id} id={id} n={n} items={items} piles={piles} {...pick} />
      ))}
      {begun.length > 0 && (
        <p className="note gear-chest__note">
          To wear a suit from a stand, take the stand down in build mode.
        </p>
      )}
      <Piles name="Weapons and tools" piles={piles.filter(({ copy }) => isTool(copy))} {...pick} />
      <Piles name="Jewelry" piles={piles.filter(({ copy }) => isJewel(copy))} {...pick} />
    </>
  );
}
const partOf = (piles: readonly Pile[], id: SuitId) =>
  suitInfo(id).items.filter((item) => piles.some(({ copy }) => copy.id === item)).length;

/** The five places of a suit. What is missing shows as a silhouette. */
function Suit({
  id,
  n,
  items,
  piles,
  index,
  onPick,
}: PickProps & { id: SuitId; n: number; items: Items; piles: readonly Pile[] }) {
  const { home } = useGame((s) => s.game);
  const { name, tier, items: parts } = suitInfo(id);
  const isWhole = n === ARMOUR_SLOTS.length;
  const show = () => {
    useGame.getState().openSheet(null);
    home.builder.showSuit(id);
  };
  return (
    <section className={`suit ${isWhole ? 'suit--whole' : ''}`} aria-label={`${name} suit`} data-tier={tier}>
      <header>
        <h3>{name}</h3>
        <Pips n={n} />
        <Button
          look="sand"
          aria-label={`Bring the ${name.toLowerCase()} suit to your bag`}
          disabled={items.roomIn('bag') < n}
          onClick={() => items.fetchSuit(id)}
        >
          Take
        </Button>
        {isWhole && (
          <Button aria-label={`Put the ${name.toLowerCase()} suit on a stand`} onClick={show}>
            <Picture id="armorstand" />
            <Cost goods={pieceInfo('armorstand').cost} />
          </Button>
        )}
      </header>
      <div className="slots slots--gear">
        {parts.map((item) => {
          const mine = piles.filter(({ copy }) => copy.id === item);
          // The best made one is on top, and more of them come below the suit.
          if (mine[0])
            return <PileSlot key={item} pile={mine[0]} picked={mine[0].index === index} onPick={onPick} />;
          const elsewhere = items.count(item) > 0;
          const isWorn = items.worn[itemInfo(item).slot]?.id === item;
          return (
            <div key={item} className={`slot ${elsewhere ? 'slot--none' : 'slot--shape'}`}>
              <Picture
                id={elsewhere ? itemPicture(item) : SLOT_PICTURES[itemInfo(item).slot]}
                label={`${itemInfo(item).name}, ${isWorn ? 'worn' : elsewhere ? 'in your bag' : 'missing'}`}
              />
              {elsewhere && <small>{isWorn ? 'Worn' : 'In bag'}</small>}
            </div>
          );
        })}
        {parts.flatMap((item) =>
          piles
            .filter(({ copy }) => copy.id === item)
            .slice(1)
            .map((pile) => (
              <PileSlot key={`${pile.index}`} pile={pile} picked={pile.index === index} onPick={onPick} />
            )),
        )}
      </div>
    </section>
  );
}

function Piles({ name, piles, index, onPick }: PickProps & { name: string; piles: readonly Pile[] }) {
  if (!piles.length) return null;
  return (
    <section>
      {name && <h3 className="slots__group">{name}</h3>}
      <div className="slots slots--gear">
        {piles.map((pile) => (
          <PileSlot
            key={`${pile.index}${pile.copy.id}`}
            pile={pile}
            picked={pile.index === index}
            onPick={onPick}
          />
        ))}
      </div>
    </section>
  );
}

function PileSlot({
  pile: { copy, index, n },
  picked,
  onPick,
}: {
  pile: Pile;
  picked: boolean;
  onPick: (index: number) => void;
}) {
  const { tier } = itemInfo(copy.id);
  const name = nameOfCopy(copy);
  return (
    <Button
      look="plain"
      className="slot"
      data-tier={tier}
      aria-pressed={picked}
      aria-label={n > 1 ? `${name}, ${n}` : name}
      onClick={() => onPick(index)}
    >
      <ItemPicture copy={copy} />
      {n > 1 && <span className="slot__n">×{n}</span>}
    </Button>
  );
}
