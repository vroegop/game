import { useState } from 'react';
import { useLive } from '../../app/live';
import { GOOD_IDS, GOODS, PACK_SIZE, type GoodId } from '../../core/data';
import { Button } from '../../ui/Button';
import { Picture } from '../../ui/Picture';

/** The grid never looks emptier than one row. */
const FEWEST_SLOTS = 4;

export function Backpack() {
  const stock = useLive((g) => g.player.stock);
  const [picked, setPicked] = useState<GoodId | null>(null);
  const has = GOOD_IDS.filter((good) => stock.count(good) > 0);
  const chosen = picked && has.includes(picked) ? picked : null;
  const extras = [
    { id: 'seed', name: 'Seeds', n: stock.seeds },
    { id: 'gem', name: 'Gems', n: stock.gems },
  ] as const;
  const shown = extras.filter(({ n }) => n > 0);
  const empty = Math.max(0, FEWEST_SLOTS - has.length - shown.length);
  const share = (n: number) => ({ width: `${(n / stock.capacity) * 100}%` });
  return (
    <>
      <div className="gauge">
        <p>
          <span className="gauge__key">
            Backpack {stock.inPack} of {PACK_SIZE}
          </span>
          {stock.chestLevel > 0 && (
            <span className="gauge__key gauge__key--chest">Chest {stock.inChest}</span>
          )}
        </p>
        <div className="bar">
          <i style={share(stock.inPack)} />
          <i className="bar__chest" style={share(stock.inChest)} />
        </div>
        <p className="note">
          {stock.total} of {stock.capacity} together
        </p>
      </div>
      <div className="slots">
        {has.map((good) => (
          <Button
            key={good}
            look="plain"
            className="slot"
            aria-pressed={good === chosen}
            aria-label={`${GOODS[good].name}, ${stock.count(good)}`}
            onClick={() => setPicked(good === chosen ? null : good)}
          >
            <Picture id={good} />
            <b>{stock.count(good)}</b>
          </Button>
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
      {chosen ? (
        <div className="picked">
          <p>
            <b>{GOODS[chosen].name}</b>
            <small>
              {stock.pack[chosen] ?? 0} in the backpack, {stock.chest[chosen] ?? 0} in the chest
            </small>
          </p>
          <Button look="sand" cue="back" onClick={() => stock.use(chosen)}>
            Throw one away
          </Button>
        </div>
      ) : (
        <p className="picked note">
          {has.length
            ? 'Building uses the backpack first, then the chest. Seeds and gems take no space.'
            : 'Nothing yet. What you gather ends up here.'}
        </p>
      )}
    </>
  );
}
