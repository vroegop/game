import { useState } from 'react';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { GOOD_IDS, GOODS, isMeal, isPart, PARTS, pieceInfo, type GoodId, type MealId } from '../../core/data';
import { captainName } from '../../app/names';
import { MealsLeft } from './KitchenSheet';
import type { Stock } from '../../core/rules/stock';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Picture } from '../../ui/Picture';

/** The grid never looks emptier than one row. */
const FEWEST_SLOTS = 3;

export function Backpack() {
  const stock = useLive((g) => g.player.stock);
  const has = GOOD_IDS.filter((good) => stock.count(good) > 0 || stock.upgrades[good]);
  // Whatever the player can make room for is open from the start.
  const [picked, setPicked] = useState<GoodId | null>(() => has.find((g) => stock.canUpgrade(g)) ?? null);
  const extras = [
    { id: 'seed', name: 'Seeds', n: stock.seeds },
    { id: 'gem', name: 'Gems', n: stock.gems },
  ] as const;
  const shown = extras.filter(({ n }) => n > 0);
  const empty = Math.max(0, FEWEST_SLOTS - has.length - shown.length);
  return (
    <>
      <div className="slots">
        {has.map((good) => (
          <Slot
            key={good}
            good={good}
            stock={stock}
            picked={good === picked}
            onPick={() => setPicked(good === picked ? null : good)}
          />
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
      {picked && has.includes(picked) ? (
        <Details good={picked} stock={stock} />
      ) : (
        <p className="picked note">{has.length ? hintFor(stock) : 'What you gather ends up here.'}</p>
      )}
    </>
  );
}

const hintFor = (stock: Stock) =>
  stock.hasChest
    ? 'Everything has its own space. Tap something to make more room for it.'
    : `You can carry ${stock.limit('wood')} of everything. A chest holds more.`;

interface SlotProps {
  good: GoodId;
  stock: Stock;
  picked: boolean;
  onPick: () => void;
}
function Slot({ good, stock, picked, onPick }: SlotProps) {
  const count = stock.count(good);
  const limit = stock.limit(good);
  return (
    <Button
      look="plain"
      className={`slot ${stock.isFull(good) ? 'slot--full' : ''}`}
      aria-pressed={picked}
      aria-label={`${GOODS[good].name}, ${count}${isPart(good) ? '' : ` of ${limit}`}`}
      onClick={onPick}
    >
      <Picture id={good} />
      <b>
        {count}
        {!isPart(good) && <small>/{limit}</small>}
      </b>
      {!isPart(good) && (
        <span className="bar">
          <i style={{ width: `${(count / limit) * 100}%` }} />
        </span>
      )}
      {stock.canUpgrade(good) && <i className="dot" />}
    </Button>
  );
}

function Details({ good, stock }: { good: GoodId; stock: Stock }) {
  const home = useGame((s) => s.game.home);
  const next = stock.nextUpgrade(good);
  return (
    <div className="picked">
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
      {stock.count(good) > 0 && !isPart(good) && (
        <Button look="sand" cue="back" onClick={() => stock.use(good)}>
          Throw one away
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
  if (!stock.hasChest) return 'Build a chest to hold more';
  if (!stock.nextUpgrade(good))
    return stock.great ? 'This is as much as anyone can store' : 'Only a clockwork chest holds more';
  return 'A full stock and some gems buy more room';
}
