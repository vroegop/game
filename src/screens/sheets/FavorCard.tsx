import { useState } from 'react';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { entries, folkInfo, GOODS } from '../../core/data';
import type { Neighbor } from '../../core/home/folk';
import { Cost } from '../../ui/Cost';
import { PriceButton } from '../../ui/PriceButton';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';

/** What a neighbour asks for. It stays on the sheet after it is done, with a word of thanks. */
export function FavorCard({ neighbor }: { neighbor: Neighbor }) {
  const { home, player } = useGame((s) => s.game);
  const { folk } = home;
  // While the player looks nobody thinks of something else.
  const [ask] = useState(() => {
    const { favor, done } = neighbor;
    if (!favor) return null;
    const { favors, thanks } = folkInfo(neighbor.id);
    const { text, good } = favors[favor.index]!;
    return { text, good, n: favor.n, gems: folk.gemsFor(neighbor), thanks: thanks[done % thanks.length]! };
  });
  const isDone = useLive(() => !neighbor.favor);
  const canPay = useLive(() => folk.canGrant(neighbor));
  const has = useLive(() => (ask ? player.stock.count(ask.good) : 0));
  if (!ask) return null;
  const [[good, n]] = entries({ [ask.good]: ask.n }) as [[typeof ask.good, number]];
  const goods = `${n} ${GOODS[good].name.toLowerCase()}`;
  return (
    <div className={`deal deal--favor ${isDone ? 'deal--done' : ''}`}>
      <Picture id={neighbor.id} />
      <b>{neighbor.name}</b>
      <small>{isDone ? ask.thanks : ask.text}</small>
      <span className="deal__pays">
        {isDone ? '' : canPay ? 'You have it' : `You have ${has} of ${n}`}
        <Picture id="gem" /> {ask.gems}
      </span>
      {isDone ? (
        <span className="deal__done">
          <Icon name="check" />
          Done
        </span>
      ) : (
        <PriceButton
          price={{ goods: { [good]: n } }}
          disabled={!canPay}
          aria-label={`Give ${goods}`}
          onClick={() => folk.grant(neighbor)}
        >
          <Cost goods={{ [good]: n }} />
        </PriceButton>
      )}
    </div>
  );
}
