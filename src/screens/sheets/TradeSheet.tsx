import { useState } from 'react';
import { useLive } from '../../app/live';
import { lootLines } from '../../app/names';
import { useGame } from '../../app/store';
import { entries, GOODS, ORDERS, pieceInfo, TRADER, type Loot } from '../../core/data';
import type { Deal } from '../../core/rules/loot';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import type { SheetProps } from './SheetLayer';

/** The stall of the trader: a gift now and then, three swaps, and something that someone else asked for. */
export function TradeSheet({ leaving, onClose }: SheetProps) {
  const { trader } = useGame((s) => s.game.home.surprises);
  // All of this stays on the sheet, also when it is taken.
  const [visit] = useState(() => {
    const { today, greeting } = trader;
    return today && { greeting, gift: today.gift, order: today.order };
  });
  const deals = useLive(() => trader.today?.deals);
  if (!visit || !deals) return null;
  const { greeting, gift, order } = visit;
  return (
    <Sheet title={`${TRADER.name}'s stall`} leaving={leaving} onClose={onClose}>
      <div className="talk">
        <Picture id="trader" />
        <p>{greeting}</p>
      </div>
      <div className="trade">
        {gift && <Gift gift={gift} />}
        <h3>Swap</h3>
        {deals.map((deal, i) => (
          <Swap key={i} deal={deal} onSwap={() => trader.swap(i)} />
        ))}
        {order && (
          <>
            <h3>Special order</h3>
            <Wanted {...order} />
          </>
        )}
      </div>
      <p className="note trade__bye">{TRADER.bye}</p>
    </Sheet>
  );
}

const Done = ({ children }: { children: string }) => (
  <span className="deal__done">
    <Icon name="check" />
    {children}
  </span>
);

function Gift({ gift }: { gift: Loot }) {
  const { trader } = useGame((s) => s.game.home.surprises);
  const taken = useLive(() => !trader.today?.gift);
  const [line] = lootLines(gift);
  return (
    <div className={`deal deal--gift ${taken ? 'deal--done' : ''}`}>
      <Picture id={line!.picture} />
      <b>A gift for you</b>
      <small>
        {gift.map ? 'A treasure map. I am afraid of spiders' : `${line!.n} tree seeds from far away`}
      </small>
      {taken ? <Done>Yours</Done> : <Button onClick={() => trader.takeGift()}>Thanks!</Button>}
    </div>
  );
}

function Swap({ deal, onSwap }: { deal: Deal; onSwap: () => void }) {
  const { home, player } = useGame((s) => s.game);
  const { trader } = home.surprises;
  const problem = useLive(() => trader.problemWith(deal));
  const canPay = useLive(() => player.stock.has(deal.give));
  const { plan } = deal.get;
  const [line] = lootLines(deal.get);
  const { picture, n, name } = line!;
  const words = plan
    ? `Plan to build it. ${pieceInfo(plan).note}`
    : deal.get.map
      ? 'A cross marks the spot'
      : deal.left > 1
        ? 'Twice today'
        : 'The last one today';
  return (
    <div className={`deal ${deal.left ? '' : 'deal--done'}`}>
      <Picture id={picture} />
      <b>{n > 1 ? `${n} ${name.toLowerCase()}` : name}</b>
      <small>{deal.left ? problem || words : plan ? 'You can build it now' : 'Until next time'}</small>
      {deal.left ? (
        <Button
          disabled={problem !== '' || !canPay}
          aria-label={`Swap ${wordsFor(deal)}`}
          cue="toggle"
          onClick={onSwap}
        >
          <Cost goods={deal.give} />
        </Button>
      ) : (
        <Done>Yours</Done>
      )}
    </div>
  );
}
const wordsFor = ({ give, get }: Deal) => {
  const price = entries(give).map(([good, n]) => `${n} ${GOODS[good].name.toLowerCase()}`);
  const [line] = lootLines(get);
  return `${price.join(' and ')} for ${line!.n} ${line!.name.toLowerCase()}`;
};

function Wanted({ give, gems, index }: { give: Deal['give']; gems: number; index: number }) {
  const { home, player } = useGame((s) => s.game);
  const { trader } = home.surprises;
  const isDone = useLive(() => !trader.today?.order);
  const canPay = useLive(() => player.stock.has(give));
  return (
    <div className={`deal ${isDone ? 'deal--done' : ''}`}>
      <Picture id="gem" />
      <b>{gems} gems</b>
      <small>{ORDERS[index]!.who}</small>
      {isDone ? (
        <Done>Thank you!</Done>
      ) : (
        <Button
          disabled={!canPay}
          aria-label={`Fill the order for ${gems} gems`}
          onClick={() => trader.fillOrder()}
        >
          <Cost goods={give} />
        </Button>
      )}
    </div>
  );
}
