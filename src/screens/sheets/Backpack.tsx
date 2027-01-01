import { useEffect, useRef, useState } from 'react';
import { useLive } from '../../app/live';
import { cameFrom, mealDoes, wordsOf } from '../../app/goods';
import { type StoreId, useGame } from '../../app/store';
import {
  canSell,
  coinsForGood,
  GOOD_IDS,
  GOODS,
  grouped,
  isLight,
  isMeal,
  isPart,
  loadOf,
  type GoodId,
  type GroupName,
  type MealId,
} from '../../core/data';
import { usesNow } from '../../core/home/uses';
import type { Stock } from '../../core/rules/stock';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { PriceButton } from '../../ui/PriceButton';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { SheetFoot } from '../../ui/Sheet';
import { MealsLeft } from './KitchenSheet';

/** The grid never looks emptier than two rows. */
const FEWEST_SLOTS = 10;
/** With more kinds than this it helps to choose a part of them. */
export const LONG = 15;
/** So many pictures of uses fit beside each other. The rest is a number. */
const MOST_USES = 7;

const STORES: Record<StoreId, { name: string; empty: string }> = {
  pack: { name: 'Backpack', empty: 'Your backpack is empty. Trees and rocks fill it' },
  chest: { name: 'Chest', empty: 'Walk past a chest, and what you carry goes in by itself' },
  hold: { name: 'Boat', empty: 'Nothing is on board' },
};

/** Everything that the player has, place by place. What is tapped is explained at the bottom. */
export function Backpack() {
  const stock = useLive((g) => g.player.stock);
  const { store: wanted } = useGame((s) => s.menu);
  const showMenu = useGame((s) => s.showMenu);
  const goods: Record<StoreId, readonly GoodId[]> = {
    pack: GOOD_IDS.filter((good) => stock.pack[good]),
    chest: GOOD_IDS.filter((good) => stock.hasChest && (chestOf(stock)[good] || stock.upgrades[good])),
    hold: GOOD_IDS.filter((good) => stock.hold[good]),
  };
  const isThere = { pack: true, chest: stock.hasChest, hold: stock.holdSize > 0 };
  const stores = (Object.keys(STORES) as StoreId[]).filter((id) => isThere[id]);
  const store = wanted && isThere[wanted] ? wanted : 'pack';
  const [group, setGroup] = useState<GroupName | null>(null);
  const [picked, setPicked] = useState<GoodId | null>(null);
  const has = goods[store];
  const groups = grouped(has);
  const part = groups.find(({ name }) => name === group);
  const shown = part?.goods ?? has;
  const good = picked && shown.includes(picked) ? picked : (shown[0] ?? null);
  const slot = (id: GoodId) => (
    <Slot key={id} good={id} store={store} stock={stock} picked={id === good} onPick={() => setPicked(id)} />
  );
  const empty = Math.max(0, FEWEST_SLOTS - has.length - (store === 'pack' && stock.seeds ? 1 : 0));
  // A long chest is easier to read in parts, unless one of them was chosen.
  const isLong = has.length > LONG;
  return (
    <>
      {!stock.hasChest && stock.land && (
        <p className="note storage__note">Bring what you gather to a chest. Every island needs its own.</p>
      )}
      {stores.length > 1 && (
        <div className="stores" role="radiogroup" aria-label="Where to look">
          {stores.map((id) => (
            <Store
              key={id}
              id={id}
              stock={stock}
              chosen={id === store}
              onPick={() => {
                setGroup(null);
                showMenu({ tab: 'bag', store: id });
              }}
            />
          ))}
        </div>
      )}
      {stores.length === 1 && <Load title="You carry" n={stock.inPack} of={stock.carry} />}
      {isLong && <Parts groups={groups} chosen={part?.name ?? null} onPick={setGroup} />}
      {isLong && !part ? (
        groups.map(({ name, goods: some }) => (
          <section key={name}>
            <h4 className="slots__group">{name}</h4>
            <div className="slots">{some.map(slot)}</div>
          </section>
        ))
      ) : (
        <>
          {part && <h4 className="slots__group">{part.name}</h4>}
          <div className="slots">
            {shown.map(slot)}
            {store === 'pack' && stock.seeds > 0 && !part && <Seeds n={stock.seeds} />}
            {!part && Array.from({ length: empty }, (_, i) => <div key={i} className="slot slot--empty" />)}
          </div>
        </>
      )}
      {isLong && !part && store === 'pack' && stock.seeds > 0 && (
        <div className="slots storage__seeds">
          <Seeds n={stock.seeds} />
        </div>
      )}
      {good ? (
        <About key={good} good={good} stock={stock} />
      ) : (
        <p className="note storage__note">{STORES[store].empty}</p>
      )}
    </>
  );
}

/** Jumps to a part of a long list of goods. */
export function Parts(props: {
  groups: ReturnType<typeof grouped>;
  chosen: GroupName | null;
  onPick: (group: GroupName | null) => void;
}) {
  const { groups, chosen, onPick } = props;
  return (
    <div className="parts" role="radiogroup" aria-label="What to show">
      <Button look="plain" role="radio" aria-checked={!chosen} onClick={() => onPick(null)}>
        All
      </Button>
      {groups.map(({ name, sign }) => (
        <Button
          key={name}
          look="plain"
          role="radio"
          aria-checked={name === chosen}
          aria-label={name}
          onClick={() => onPick(name)}
        >
          <Picture id={sign} />
        </Button>
      ))}
    </div>
  );
}

const chestOf = (stock: Stock) => (stock.hasChest && stock.land ? stock.chestOf(stock.land) : {});
const goodsIn = (stock: Stock, store: StoreId) =>
  store === 'pack' ? stock.pack : store === 'hold' ? stock.hold : chestOf(stock);

/** Tree seeds take no room, so there is nothing to choose about them. */
const Seeds = ({ n }: { n: number }) => (
  <div className="slot">
    <Picture id="seed" label="Tree seeds" />
    <b>{n}</b>
  </div>
);

/** One place to look in, and how full it is. */
function Store(props: { id: StoreId; stock: Stock; chosen: boolean; onPick: () => void }) {
  const { id, stock, chosen, onPick } = props;
  const { carry, inPack, inHold, holdSize } = stock;
  const [n, of] = { pack: [inPack, carry], hold: [inHold, holdSize], chest: [loadOf(chestOf(stock)), 0] }[id];
  const isChest = id === 'chest';
  const canGrow = isChest && GOOD_IDS.some((good) => stock.canUpgrade(good));
  const full = GOOD_IDS.filter((good) => !stock.room(good)).length;
  return (
    <Button
      look="plain"
      role="radio"
      aria-checked={chosen}
      aria-label={`${STORES[id].name}, ${n}${of ? ` of ${of}` : ''}`}
      className={`store ${of && n! >= of ? 'store--full' : ''}`}
      onClick={onPick}
    >
      <b>{STORES[id].name}</b>
      {!isChest && <small>{`${n} / ${of}`}</small>}
      {isChest ? (
        <span className={`store__full ${full ? '' : 'store__full--none'}`}>
          {full ? `${full} ${full > 1 ? 'kinds are' : 'kind is'} full` : 'Room for everything'}
        </span>
      ) : (
        <span className="bar">
          <i style={{ width: `${Math.min(1, n! / (of || 1)) * 100}%` }} />
        </span>
      )}
      {canGrow && <Icon name="up" className="slot__better" />}
    </Button>
  );
}

/** How full something is that has one space for everything. */
export function Load({ title, n, of }: { title: string; n: number; of: number }) {
  return (
    <div className={`load ${n >= of ? 'load--full' : ''}`}>
      <h3>
        {title}
        <small>
          {n} of {of}
        </small>
      </h3>
      <span className="bar">
        <i style={{ width: `${Math.min(1, n / of) * 100}%` }} />
      </span>
    </div>
  );
}

interface SlotProps {
  good: GoodId;
  store: StoreId;
  stock: Stock;
  picked: boolean;
  onPick: () => void;
}
function Slot({ good, store, stock, picked, onPick }: SlotProps) {
  const n = goodsIn(stock, store)[good] ?? 0;
  // Only in a chest does every kind have its own space.
  const of = store === 'chest' ? stock.limit(good) : Infinity;
  const limited = of < Infinity;
  const canGrow = store === 'chest' && stock.canUpgrade(good);
  return (
    <Button
      look="plain"
      className={`slot ${n >= of ? 'slot--full' : ''} ${n ? '' : 'slot--none'}`}
      aria-pressed={picked}
      aria-label={`${GOODS[good].name}, ${n}${limited ? ` of ${of}` : ''}${canGrow ? ', more room to buy' : ''}`}
      onClick={onPick}
    >
      <Picture id={good} />
      <b>{n}</b>
      {limited && (
        <span className="bar">
          <i style={{ width: `${Math.min(1, n / of) * 100}%` }} />
        </span>
      )}
      {canGrow && <Icon name="up" className="slot__better" />}
    </Button>
  );
}

/** Everything about one kind of goods: how much there is and where, where more comes from, and what it is for. */
function About({ good, stock }: { good: GoodId; stock: Stock }) {
  const { home } = useGame((s) => s.game);
  const [throwing, setThrowing] = useState(false);
  const next = stock.nextUpgrade(good);
  const carried = stock.pack[good] ?? 0;
  const inChest = chestOf(stock)[good] ?? 0;
  const aboard = stock.hold[good] ?? 0;
  const canThrow = stock.stored(good) > 0 && !isPart(good);
  return (
    <SheetFoot label={GOODS[good].name}>
      <div className="foot__head">
        <span className="foot__plate">
          <Picture id={good} />
        </span>
        <div className="foot__name">
          <b>{GOODS[good].name}</b>
          <ul className="foot__places">
            {carried > 0 && (
              <li>
                <Icon name="bag" />
                <span>{carried} with you</span>
              </li>
            )}
            {stock.hasChest && (!isLight(good) || inChest > 0) && (
              <li className={stock.room(good) ? '' : 'foot__full'}>
                <Picture id="chest" />
                <span>
                  {inChest}
                  {!isLight(good) &&
                    (stock.room(good)
                      ? ` of ${stock.limit(good)}`
                      : `, room for ${stock.limit(good)} in all`)}
                </span>
              </li>
            )}
            {aboard > 0 && (
              <li>
                <Picture id="sailboat" />
                <span>{aboard} on board</span>
              </li>
            )}
            {home.village.known && canSell(good) && (
              <li aria-label={`Sells for ${coinsForGood(good)} coins each`}>
                <Picture id="coin" />
                <span>{coinsForGood(good)} each</span>
              </li>
            )}
          </ul>
        </div>
        {next && !throwing && (
          <PriceButton
            className="foot__grow"
            cue={null}
            price={next.cost ? { goods: next.cost, gems: next.gems } : {}}
            disabled={!stock.canUpgrade(good)}
            onClick={() => home.expand(good)}
          >
            Room for {next.limit}
            <Cost goods={next.cost} gems={next.gems} />
          </PriceButton>
        )}
        {isMeal(good) && !throwing && <EatButton meal={good} />}
      </div>
      {throwing ? (
        <div className="foot__row foot__row--ask">
          <b>Throw away?</b>
          <Button look="sand" cue="back" onClick={() => stock.discard(good)}>
            One
          </Button>
          {carried > 1 && (
            <Button look="sand" cue="back" onClick={() => stock.discard(good, carried)}>
              All {carried} with you
            </Button>
          )}
          <Button look="plum" className="foot__bin" aria-label="Keep it" onClick={() => setThrowing(false)}>
            <Icon name="close" />
          </Button>
        </div>
      ) : (
        <div className="foot__row">
          <dl className="foot__facts">
            <dt>Get it</dt>
            <dd>{cameFrom(good)}</dd>
            {isMeal(good) ? (
              <>
                <dt>Gives</dt>
                <dd>
                  {mealDoes(good)}. <MealsLeft />
                </dd>
              </>
            ) : (
              <>
                <dt>For</dt>
                <dd>
                  <Uses good={good} />
                </dd>
              </>
            )}
          </dl>
          {canThrow && (
            <Button
              look="plum"
              className="foot__bin"
              aria-label={`Throw ${GOODS[good].name.toLowerCase()} away`}
              onClick={() => setThrowing(true)}
            >
              <Icon name="trash" />
            </Button>
          )}
        </div>
      )}
    </SheetFoot>
  );
}

/** What can be made of it now, in pictures. A tap on one says its name. */
function Uses({ good }: { good: GoodId }) {
  const { now, later } = useLive((g) => usesNow(g.home, good));
  const [named, setNamed] = useState<number | null>(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  if (!now.length) return <>Something that you learn later</>;
  const shown = now.slice(0, MOST_USES);
  const rest = now.length - shown.length;
  const tell = (i: number) => {
    setNamed(i);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setNamed(null), 2400);
  };
  return (
    <span className="uses">
      {shown.map((use, i) => {
        const { picture, name } = wordsOf(use);
        return (
          <Button
            key={`${use.type}${use.id}`}
            look="plain"
            className="uses__one"
            aria-label={name}
            onClick={() => tell(i)}
          >
            <Picture id={picture} />
          </Button>
        );
      })}
      {rest + later > 0 && <small>+{rest + later}</small>}
      {named !== null && shown[named] && <em role="status">{wordsOf(shown[named]).name}</em>}
    </span>
  );
}

function EatButton({ meal }: { meal: MealId }) {
  const { kitchen } = useGame((s) => s.game.home);
  const ready = useLive(() => kitchen.canEat(meal));
  return (
    <Button cue={null} disabled={!ready} onClick={() => kitchen.eat(meal)}>
      Eat
    </Button>
  );
}
