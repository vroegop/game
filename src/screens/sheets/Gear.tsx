import { type PointerEvent, useRef, useState } from 'react';
import { controls } from '../../app/controls';
import { gains, pilesOf, SLOT_HELPS, SLOT_PICTURES, STATS, statsOf, statText } from '../../app/gear';
import { useLive } from '../../app/live';
import { overlay } from '../../app/overlay';
import { ui } from '../../app/scale';
import { useGame } from '../../app/store';
import {
  ARMOUR_SLOTS,
  GEAR_BAG,
  isToolSlot,
  itemInfo,
  JEWEL_SLOTS,
  SET_POWER,
  SLOTS,
  WARE_IDS,
  type SlotId,
  type Make,
  type WeaponId,
} from '../../core/data';
import type { Copy, Items } from '../../core/rules/items';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { SheetFoot } from '../../ui/Sheet';
import { Load } from './Backpack';
import { Capes, CapeSlot } from './Capes';
import { ItemFoot, Pips } from './ItemFoot';
import { ItemPicture } from './ItemPicture';

/** How far the hero is turned to show the cape. */
const FROM_BEHIND = 2.5;
/** One row of the bag never looks empty. */
const FEWEST = 5;
/** Radians for every pixel that a finger moves over the hero. */
const TURN = 0.012;

type Pick = { slot: SlotId } | { index: number } | 'cape';

/**
 * What the hero wears around a picture of them, what all of it does, and the bag with everything else. Whatever is
 * tapped is explained at the bottom, with what would change.
 */
export function Gear() {
  const { home, player } = useGame((s) => s.game);
  const items = useLive(() => player.items);
  const [pick, setPick] = useState<Pick | null>(null);
  const isPicked = (one: Pick) => {
    if (!pick || one === 'cape' || pick === 'cape') return pick === one;
    if ('slot' in one) return 'slot' in pick && pick.slot === one.slot;
    return 'index' in pick && pick.index === one.index;
  };
  const choose = (one: Pick) => setPick(isPicked(one) ? null : one);
  const slot = (id: SlotId) => (
    <Slot
      key={id}
      slot={id}
      item={items.worn[id]}
      better={items.bag.some((copy) => itemInfo(copy.id).slot === id && gains(items, copy.id))}
      picked={isPicked({ slot: id })}
      onPick={() => choose({ slot: id })}
    />
  );
  const { bag } = items;
  const piles = pilesOf(bag);
  return (
    <div className="gear">
      <div className="gear__stage">
        <div className="gear__slots">{ARMOUR_SLOTS.map(slot)}</div>
        <Mirror />
        <div className="gear__slots">
          {JEWEL_SLOTS.map(slot)}
          <CapeSlot
            picked={pick === 'cape'}
            onPick={() => {
              choose('cape');
              // Capes hang on the back.
              controls.turntable = pick === 'cape' ? null : FROM_BEHIND;
            }}
          />
          {items.worn.helmet && (
            <Button
              look="plain"
              cue="toggle"
              className="gear__helmet"
              role="switch"
              aria-checked={!items.hideHelmet}
              aria-label="Show the helmet"
              onClick={() => items.showHelmet(items.hideHelmet)}
            >
              <small>Show helmet</small>
              <span className="switch" />
            </Button>
          )}
        </div>
        <div className="gear__tools">{WARE_IDS.map(slot)}</div>
      </div>
      {pick === 'cape' ? (
        <Capes />
      ) : (
        <>
          <Stats items={items} />
          <Suit items={items} />
          <Load title="Gear bag" n={bag.length} of={GEAR_BAG} />
          {bag.length ? (
            <div className="slots slots--gear">
              {piles.map(({ copy, index, n }) => (
                <Button
                  key={`${index}${copy.id}`}
                  look="plain"
                  className="slot"
                  data-tier={itemInfo(copy.id).tier}
                  aria-pressed={isPicked({ index })}
                  aria-label={itemInfo(copy.id).name}
                  onClick={() => choose({ index })}
                >
                  <ItemPicture copy={copy} />
                  {n > 1 && <span className="slot__n">×{n}</span>}
                  {gains(items, copy.id) && <Icon name="up" className="slot__better" />}
                </Button>
              ))}
              {Array.from({ length: Math.max(0, FEWEST - piles.length) }, (_, i) => (
                <div key={i} className="slot slot--empty" />
              ))}
            </div>
          ) : (
            <p className="note">What you forge at an anvil and do not wear comes here.</p>
          )}
        </>
      )}
      {pick && pick !== 'cape' && (
        <About
          key={'slot' in pick ? pick.slot : pick.index}
          pick={pick}
          items={items}
          onPick={setPick}
          onTakeOff={(id) => home.takeOff(id)}
          onWear={(index) => {
            const { slot } = itemInfo(bag[index]!.id);
            home.wear(index);
            setPick({ slot });
          }}
        />
      )}
    </div>
  );
}

interface AboutProps {
  pick: Exclude<Pick, 'cape'>;
  items: Items;
  onPick: (pick: Pick) => void;
  onTakeOff: (slot: SlotId) => void;
  onWear: (index: number) => void;
}
/** What was tapped. */
function About({ pick, items, onPick, onTakeOff, onWear }: AboutProps) {
  if ('index' in pick) {
    const copy = items.bag[pick.index];
    if (!copy) return null;
    const { slot } = itemInfo(copy.id);
    const now = items.worn[slot];
    return (
      <ItemFoot copy={copy} items={items}>
        <Button
          cue={null}
          disabled={now?.id === copy.id && !now.stone && !copy.stone}
          onClick={() => onWear(pick.index)}
        >
          {isToolSlot(slot) ? 'Use it' : now ? 'Swap' : 'Wear it'}
        </Button>
      </ItemFoot>
    );
  }
  const { slot } = pick;
  const copy = items.worn[slot];
  const others = pilesOf(items.bag).filter(({ copy }) => itemInfo(copy.id).slot === slot);
  const more = others.length > 0 && (
    <div className="foot__others">
      <small>In your bag</small>
      {others.map(({ copy, index }) => (
        <Button
          key={index}
          look="plain"
          className="foot__other"
          data-tier={itemInfo(copy.id).tier}
          aria-label={`See ${itemInfo(copy.id).name.toLowerCase()}`}
          onClick={() => onPick({ index })}
        >
          <ItemPicture copy={copy} />
          {gains(items, copy.id) && <Icon name="up" className="slot__better" />}
        </Button>
      ))}
    </div>
  );
  if (copy)
    return (
      <ItemFoot copy={copy} items={items} worn more={more}>
        {!isToolSlot(slot) && (
          <Button look="sand" cue={null} disabled={!items.canTakeOff(slot)} onClick={() => onTakeOff(slot)}>
            {items.roomIn('bag') ? 'Take off' : 'Bag is full'}
          </Button>
        )}
      </ItemFoot>
    );
  return (
    <SheetFoot label={SLOTS[slot]}>
      <div className="foot__head">
        <span className="foot__plate foot__plate--empty">
          <Picture id={SLOT_PICTURES[slot]} />
        </span>
        <p className="foot__name">
          <b>{SLOTS[slot]}</b>
          <small>
            {isToolSlot(slot) ? '' : `${SLOT_HELPS[slot]}. `}
            {!others.length && 'You have none yet. Make one at an anvil'}
          </small>
        </p>
      </div>
      {more}
    </SheetFoot>
  );
}

/** The hero as they look now. `WardrobeView` draws it, and a finger turns it. */
function Mirror() {
  const from = useRef<number | null>(null);
  const start = (e: PointerEvent<HTMLElement>) => {
    from.current = e.clientX;
    controls.turning = true;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    if (from.current === null) return;
    controls.turntable = (controls.turntable ?? 0) + ((e.clientX - from.current) / ui.scale) * TURN;
    from.current = e.clientX;
  };
  const end = () => {
    from.current = null;
    controls.turning = false;
  };
  return (
    <canvas
      ref={overlay.ref('wardrobe')}
      className="gear__hero"
      role="img"
      aria-label="You, in what you wear"
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    />
  );
}

interface SlotProps {
  slot: SlotId;
  item: Copy | undefined;
  /** Something better waits in the bag. */
  better: boolean;
  picked: boolean;
  onPick: () => void;
}
function Slot({ slot, item, better, picked, onPick }: SlotProps) {
  return (
    <Button
      look="plain"
      className={`gear__slot ${item ? '' : 'gear__slot--empty'}`}
      data-tier={item && itemInfo(item.id).tier}
      aria-pressed={picked}
      aria-label={`${SLOTS[slot]}: ${item ? itemInfo(item.id).name : 'nothing'}`}
      onClick={onPick}
    >
      {item ? <ItemPicture copy={item} /> : <Picture id={SLOT_PICTURES[slot]} />}
      {better && <Icon name="up" className="slot__better" />}
    </Button>
  );
}

/** What everything together does. */
function Stats({ items }: { items: Items }) {
  const xp = useLive((g) => g.player.xp.combat);
  return (
    <ul className="gear__stats">
      {statsOf(items).map((id) => (
        <li key={id}>
          <Picture id={STATS[id].picture} />
          <b>{statText(id, STATS[id].read(items, xp))}</b>
          <small>{STATS[id].name}</small>
        </li>
      ))}
    </ul>
  );
}

const WEAPON_OF = { metal: 'sword', leather: 'bow', cloth: 'staff' } as const satisfies Record<
  Make,
  WeaponId
>;
/** How close the hero is to a whole suit, and what the bag has for another way to fight. */
function Suit({ items }: { items: Items }) {
  const { home } = useGame((s) => s.game);
  const { nearestSuit, suit, gear } = items;
  const makes = (Object.keys(WEAPON_OF) as Make[]).filter(
    (make) => gear[WEAPON_OF[make]] > 0 && items.dressing(make).length > 0,
  );
  const bonus = `+${Math.round(SET_POWER * 100)}%`;
  return (
    <>
      <p className={`gear__suit ${suit ? 'gear__suit--full' : ''}`}>
        <Pips n={nearestSuit?.n ?? 0} />
        <span>
          {nearestSuit ? (
            <>
              <b>{nearestSuit.suit.name} suit:</b>{' '}
              {suit
                ? `${bonus} for your ${WEAPON_OF[suit.make]}`
                : `${ARMOUR_SLOTS.length - nearestSuit.n} more for ${bonus} ${WEAPON_OF[nearestSuit.suit.make]}`}
            </>
          ) : (
            `Five pieces of one kind hit ${bonus} harder`
          )}
        </span>
      </p>
      {makes.length > 0 && (
        <div className="gear__dress">
          <span>Dress for</span>
          {makes.map((make) => (
            <Button
              key={make}
              look="sand"
              cue={null}
              aria-label={`Dress for the ${WEAPON_OF[make]}`}
              onClick={() => home.dress(make)}
            >
              <Picture id={STATS[WEAPON_OF[make]].picture} />
              {STATS[WEAPON_OF[make]].name}
            </Button>
          ))}
        </div>
      )}
    </>
  );
}
