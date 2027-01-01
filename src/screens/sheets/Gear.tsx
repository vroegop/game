import { type PointerEvent, useRef, useState } from 'react';
import { controls } from '../../app/controls';
import { useLive } from '../../app/live';
import { overlay } from '../../app/overlay';
import { ui } from '../../app/scale';
import { useGame } from '../../app/store';
import {
  ARMOUR_PER_HEART,
  ARMOUR_SLOTS,
  GEAR_BAG,
  isToolSlot,
  itemInfo,
  JEWEL_SLOTS,
  SET_POWER,
  SLOTS,
  stoneGives,
  WARE_IDS,
  type ItemId,
  type SlotId,
  type Make,
  type WeaponId,
} from '../../core/data';
import type { Copy, Items } from '../../core/rules/items';
import { maxHearts } from '../../core/rules/skills';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { Load } from './Backpack';
import { Capes, CapeSlot } from './Capes';
import { ItemPicture } from './ItemPicture';

/** How far the hero is turned to show the cape. */
const FROM_BEHIND = 2.5;

/** One row of the bag never looks empty. */
const FEWEST = 4;
/** Radians for every pixel that a finger moves over the hero. */
const TURN = 0.012;

type Pick = { slot: SlotId } | { index: number } | 'cape';

/** What the hero wears around a picture of them, and the bag with everything else. */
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
      picked={isPicked({ slot: id })}
      onPick={() => choose({ slot: id })}
    />
  );
  const { bag } = items;
  const index = pick && pick !== 'cape' && 'index' in pick ? pick.index : null;
  const chosen = index === null ? undefined : bag[index];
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
      </div>
      {pick === 'cape' ? (
        <Capes />
      ) : (
        <>
          <Stats items={items} />
          <div className="gear__tools">{WARE_IDS.map(slot)}</div>
          {pick && 'slot' in pick ? (
            <Worn slot={pick.slot} items={items} onTakeOff={() => home.takeOff(pick.slot)} />
          ) : chosen && index !== null ? (
            <Carried
              copy={chosen}
              items={items}
              onWear={() => {
                home.wear(index);
                setPick({ slot: itemInfo(chosen.id).slot });
              }}
            />
          ) : (
            <p className="picked note">
              Tap something to see what it does. What you forge at an anvil comes here.
            </p>
          )}
          <Load title="Gear bag" n={bag.length} of={GEAR_BAG} />
          <div className="slots slots--small slots--gear">
            {bag.map((copy, index) => (
              <Button
                key={`${index}${copy.id}`}
                look="plain"
                className="slot"
                aria-pressed={isPicked({ index })}
                aria-label={itemInfo(copy.id).name}
                onClick={() => choose({ index })}
              >
                <ItemPicture copy={copy} />
                {gains(items, copy.id) && <Icon name="up" className="slot__better" />}
              </Button>
            ))}
            {Array.from({ length: Math.max(0, FEWEST - bag.length) }, (_, i) => (
              <div key={i} className="slot slot--empty" />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** Whether something is better than what is worn in its place. Leather and metal are each for something else. */
const gains = (items: Items, id: ItemId) => itemInfo(id).tier > 0 && items.isBetter(id);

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

function Slot(props: { slot: SlotId; item: Copy | undefined; picked: boolean; onPick: () => void }) {
  const { slot, item, picked, onPick } = props;
  return (
    <Button
      look="plain"
      className={`gear__slot ${item ? '' : 'gear__slot--empty'}`}
      aria-pressed={picked}
      aria-label={`${SLOTS[slot]}: ${item ? itemInfo(item.id).name : 'nothing'}`}
      onClick={onPick}
    >
      {item ? <ItemPicture copy={item} /> : <small>{SLOTS[slot]}</small>}
    </Button>
  );
}

const WEAPON_OF = { metal: 'sword', leather: 'bow', cloth: 'staff' } as const satisfies Record<
  Make,
  WeaponId
>;
const more = (part: number) => `${part < -0.004 ? '−' : '+'}${Math.abs(Math.round(part * 100))}%`;
/** What everything together does. */
function Stats({ items }: { items: Items }) {
  const armour = items.sum('armour');
  const xp = useLive((g) => g.player.xp.combat);
  const { suit } = items;
  return (
    <div className="gear__stats">
      <p>
        <b>{maxHearts(xp, items.hearts)}</b>
        <small>hearts</small>
      </p>
      <p>
        <b>{armour}</b>
        <small>armour</small>
      </p>
      <p>
        <b>{more(items.powerOf('sword') - 1)}</b>
        <small>sword</small>
      </p>
      <p>
        <b>{more(items.powerOf('bow') * items.draw - 1)}</b>
        <small>bow</small>
      </p>
      <p>
        <b>{more(items.powerOf('staff') * items.draw - 1)}</b>
        <small>staff</small>
      </p>
      <p>
        <b>{more(items.pace - 1)}</b>
        <small>walking</small>
      </p>
      <span className={suit ? 'gear__suit' : 'gear__suit gear__suit--off'}>
        {suit
          ? `Full ${suit.name.toLowerCase()} suit: ${more(SET_POWER)} for your ${WEAPON_OF[suit.make]}`
          : `${ARMOUR_PER_HEART} armour is a heart. Five of one kind hit ${Math.round(SET_POWER * 100)}% harder`}
      </span>
    </div>
  );
}

/** What it does, with the stone in it. */
const givesOf = ({ id, stone }: Copy) =>
  [itemInfo(id).gives, stone && stoneGives(stone)].filter(Boolean).join('. ');

function Worn({ slot, items, onTakeOff }: { slot: SlotId; items: Items; onTakeOff: () => void }) {
  const copy = items.worn[slot];
  if (!copy)
    return (
      <div className="picked">
        <p>
          <b>{SLOTS[slot]}</b>
          <small>
            {items.bag.some((copy) => itemInfo(copy.id).slot === slot)
              ? 'There is something for this in your bag'
              : 'Nothing yet. Forge something at an anvil'}
          </small>
        </p>
      </div>
    );
  const { name } = itemInfo(copy.id);
  return (
    <div className="picked">
      <p>
        <b>{name}</b>
        <small>{givesOf(copy)}</small>
      </p>
      {!isToolSlot(slot) && (
        <Button look="sand" cue={null} disabled={!items.canTakeOff(slot)} onClick={onTakeOff}>
          {items.roomIn('bag') ? 'Take off' : 'Your gear bag is full'}
        </Button>
      )}
    </div>
  );
}
function Carried({ copy, items, onWear }: { copy: Copy; items: Items; onWear: () => void }) {
  const { name, slot } = itemInfo(copy.id);
  const now = items.worn[slot];
  const isSame = now?.id === copy.id && !now.stone && !copy.stone;
  return (
    <div className="picked">
      <p>
        <b>{name}</b>
        <small>
          {givesOf(copy)}
          {now && (
            <span className="picked__now">{isSame ? 'The same as you wear' : `Now: ${givesOf(now)}`}</span>
          )}
        </small>
      </p>
      <Button cue={null} disabled={isSame} onClick={onWear}>
        {isToolSlot(slot) ? 'Use this one' : now ? 'Swap' : 'Wear it'}
      </Button>
    </div>
  );
}
