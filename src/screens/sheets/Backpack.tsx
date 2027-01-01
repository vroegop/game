import { useState } from 'react';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import {
  GOOD_IDS,
  GOODS,
  grouped,
  isMeal,
  isPart,
  PARTS,
  pieceInfo,
  type GoodId,
  type MealId,
} from '../../core/data';
import { captainName } from '../../app/names';
import { MealsLeft } from './KitchenSheet';
import type { Stock } from '../../core/rules/stock';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Picture } from '../../ui/Picture';

/** The grid never looks emptier than one row. */
const FEWEST_SLOTS = 3;
/** A longer list than this is easier to read in parts. */
const LONG = 12;

export function Backpack() {
  const stock = useLive((g) => g.player.stock);
  const { pack, hold, inPack, carry, inHold, holdSize, hasChest } = stock;
  const chest = hasChest && stock.land ? stock.chestOf(stock.land) : {};
  const carried = GOOD_IDS.filter((good) => pack[good]);
  const kept = GOOD_IDS.filter((good) => chest[good] || (hasChest && stock.upgrades[good]));
  const loaded = GOOD_IDS.filter((good) => hold[good]);
  // Whatever the player can make room for is open from the start.
  const [picked, setPicked] = useState<GoodId | null>(() => kept.find((g) => stock.canUpgrade(g)) ?? null);
  const pick = (good: GoodId) => setPicked(good === picked ? null : good);
  const extras = [
    { id: 'seed', name: 'Tree seeds', n: stock.seeds },
    { id: 'gem', name: 'Gems', n: stock.gems },
    { id: 'coin', name: 'Coins', n: stock.coins },
  ] as const;
  const shown = extras.filter(({ n }) => n > 0);
  const empty = Math.max(0, FEWEST_SLOTS - carried.length - shown.length);
  return (
    <>
      {picked && [...carried, ...kept].includes(picked) ? (
        <Details good={picked} stock={stock} />
      ) : (
        <p className="picked note">{hasChest ? HINTS.chest : HINTS.none}</p>
      )}
      <Load title="You carry" n={inPack} of={carry} />
      <div className="slots">
        {carried.map((good) => (
          <Slot key={good} good={good} n={pack[good]!} picked={good === picked} onPick={() => pick(good)} />
        ))}
        {shown.map(({ id, name, n }) => (
          <div key={id} className="slot">
            <Picture id={id} label={name} />
            <b>{n}</b>
          </div>
        ))}
        {Array.from({ length: empty }, (_, i) => (
          <div key={i} className="slot slot--empty" />
        ))}
      </div>
      {kept.length > 0 && (
        <>
          <h3 className="load">In the chests on this island</h3>
          {(kept.length > LONG ? grouped(kept) : [{ name: null, goods: kept }]).map(({ name, goods }) => (
            <section key={name}>
              {name && <h4 className="slots__group">{name}</h4>}
              <div className="slots">
                {goods.map((good) => (
                  <Slot
                    key={good}
                    good={good}
                    n={chest[good] ?? 0}
                    of={stock.limit(good)}
                    canGrow={stock.canUpgrade(good)}
                    picked={good === picked}
                    onPick={() => pick(good)}
                  />
                ))}
              </div>
            </section>
          ))}
        </>
      )}
      {loaded.length > 0 && (
        <>
          <Load title="On your boat" n={inHold} of={holdSize} />
          <div className="slots">
            {loaded.map((good) => (
              <div key={good} className="slot">
                <Picture id={good} label={GOODS[good].name} />
                <b>{hold[good]}</b>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}

const HINTS = {
  chest: 'Everything has its own space in the chest. Tap something to make more room for it.',
  none: 'Bring what you gather to a chest. Every island needs its own.',
};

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
  n: number;
  /** The limit, for things in a chest. */
  of?: number;
  canGrow?: boolean;
  picked: boolean;
  onPick: () => void;
}
function Slot({ good, n, of = Infinity, canGrow, picked, onPick }: SlotProps) {
  const limited = of < Infinity;
  return (
    <Button
      look="plain"
      className={`slot ${n >= of ? 'slot--full' : ''}`}
      aria-pressed={picked}
      aria-label={`${GOODS[good].name}, ${n}${limited ? ` of ${of}` : ''}`}
      onClick={onPick}
    >
      <Picture id={good} />
      <b>
        {n}
        {limited && <small>/{of}</small>}
      </b>
      {limited && (
        <span className="bar">
          <i style={{ width: `${Math.min(1, n / of) * 100}%` }} />
        </span>
      )}
      {canGrow && <i className="dot" />}
    </Button>
  );
}

function Details({ good, stock }: { good: GoodId; stock: Stock }) {
  const home = useGame((s) => s.game.home);
  const next = stock.nextUpgrade(good);
  const carried = stock.pack[good] ?? 0;
  return (
    <div className="picked picked--stays">
      <p>
        <b>{GOODS[good].name}</b>
        <small>{isMeal(good) ? <MealsLeft /> : about(stock, good)}</small>
      </p>
      {next && (
        <Button
          className="picked__grow"
          cue={null}
          disabled={!stock.canUpgrade(good)}
          onClick={() => home.expand(good)}
        >
          Room for {next.limit}
          <Cost goods={next.cost} gems={next.gems} />
        </Button>
      )}
      {isMeal(good) && <EatButton meal={good} />}
      {stock.stored(good) > 0 && !isPart(good) && (
        <Button look="sand" cue="back" onClick={() => stock.discard(good)}>
          Throw one away
        </Button>
      )}
      {carried > 1 && !isPart(good) && (
        <Button look="sand" cue="back" onClick={() => stock.discard(good, carried)}>
          Throw all {carried} in the backpack away
        </Button>
      )}
    </div>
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
function about(stock: Stock, good: GoodId): string {
  if (isPart(good)) {
    const { from, builds } = PARTS[good];
    return `${captainName(from)} drops these. For a ${pieceInfo(builds).name.toLowerCase()}, or to take along on a hunt`;
  }
  if (!stock.hasChest) return 'Bring it to a chest to have your hands free';
  if (!stock.nextUpgrade(good))
    return stock.great ? 'This is as much as anyone can store' : 'Only a clockwork chest holds more';
  return 'A full stock and some gems buy more room';
}
