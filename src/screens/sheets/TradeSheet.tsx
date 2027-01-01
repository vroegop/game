import { useState } from 'react';
import { useLive } from '../../app/live';
import { lootLines } from '../../app/names';
import { useGame } from '../../app/store';
import {
  entries,
  GOODS,
  ORDERS,
  pieceInfo,
  TRADER,
  VILLAGE,
  VILLAGE_STEPS,
  type Loot,
} from '../../core/data';
import type { Deal } from '../../core/rules/loot';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import { SellPage } from './SellPage';
import type { SheetProps } from './SheetLayer';

const PAGES = { swap: 'Swap', buy: 'Buy', sell: 'Sell' } as const;
type PageId = keyof typeof PAGES;
const SAYS: Partial<Record<PageId, string>> = TRADER.counter;

/** The stall of the trader: a gift now and then, swaps, something that someone else asked for, and how the village grows. */
export function TradeSheet({ leaving, onClose }: SheetProps) {
  const { trader } = useGame((s) => s.game.home.surprises);
  // All of this stays on the sheet, also when it is taken.
  const [visit] = useState(() => {
    const { today, greeting } = trader;
    return today && { greeting, gift: today.gift, order: today.order };
  });
  const deals = useLive(() => trader.today?.deals);
  const coins = useLive((g) => g.player.stock.coins);
  const [page, setPage] = useState<PageId>('swap');
  if (!visit || !deals) return null;
  const { greeting, gift, order } = visit;
  const purse = (
    <span className="purse" aria-label={`You have ${coins} coins`}>
      <Picture id="coin" />
      {coins}
    </span>
  );
  return (
    <Sheet title={`${TRADER.name}'s stall`} leaving={leaving} onClose={onClose} aside={purse} tall>
      <div className="talk">
        <Picture id="trader" />
        <p>{SAYS[page] ?? greeting}</p>
      </div>
      <div className="tabs" role="tablist">
        {(Object.keys(PAGES) as PageId[]).map((id) => (
          <Button key={id} look="plain" role="tab" aria-selected={id === page} onClick={() => setPage(id)}>
            {PAGES[id]}
          </Button>
        ))}
      </div>
      {page === 'buy' && <Wares />}
      {page === 'sell' && <SellPage market={trader.market} name={TRADER.name} />}
      <div className="trade" hidden={page !== 'swap'}>
        {gift && <Gift gift={gift} />}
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
      {page === 'swap' && <Growth />}
      {page !== 'sell' && <p className="note trade__bye">{TRADER.bye}</p>}
    </Sheet>
  );
}

/** Every trade helps the village, so the player sees what comes next and what it gives. */
function Growth() {
  const { village } = useGame((s) => s.game.home);
  const trades = useLive(() => village.trades);
  const level = useLive(() => village.level);
  const next = VILLAGE_STEPS[level];
  const from = VILLAGE_STEPS[level - 1]?.trades ?? 0;
  const part = next ? (trades - from) / (next.trades - from) : 1;
  return (
    <div className="growth">
      <Picture id="village" />
      <b>
        {next ? `Next in ${VILLAGE.name}: ${next.name.toLowerCase()}` : `${VILLAGE.name} is in full bloom`}
      </b>
      <span className="bar">
        <i style={{ width: `${part * 100}%` }} />
      </span>
      <small>
        {next
          ? `${trades} of ${next.trades} trades. ${next.gives}`
          : 'You built this village with your trades. Thank you!'}
      </small>
    </div>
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
/** Small things for coins. They change with the other goods. */
function Wares() {
  const { home, player } = useGame((s) => s.game);
  const { trader } = home.surprises;
  const wares = useLive(() => trader.today?.wares);
  const coins = useLive(() => player.stock.coins);
  return (
    <div className="trade">
      {wares?.map((ware, i) => {
        const [line] = lootLines(ware.get);
        const { picture, n, name } = line!;
        const { plan, map } = ware.get;
        const problem = trader.problemWith(ware);
        const words = plan
          ? `Plan to build it. ${pieceInfo(plan).note}`
          : map
            ? 'A cross marks the spot'
            : `${ware.left} left today`;
        const what = n > 1 ? `${n} ${name.toLowerCase()}` : name;
        return (
          <div key={i} className={`deal ${ware.left ? '' : 'deal--done'}`}>
            <Picture id={picture} />
            <b>{what}</b>
            <small>{ware.left ? problem || words : plan ? 'You can build it now' : 'Until next time'}</small>
            {ware.left ? (
              <Button
                disabled={problem !== '' || coins < ware.coins}
                aria-label={`Buy ${what} for ${ware.coins} coins`}
                cue={null}
                onClick={() => trader.buy(i)}
              >
                <Cost coins={ware.coins} />
              </Button>
            ) : (
              <Done>Yours</Done>
            )}
          </div>
        );
      })}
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
