import { useEffect, useRef, useState } from 'react';
import { useLive } from '../../app/live';
import { overlay } from '../../app/overlay';
import { useGame } from '../../app/store';
import { entries, GOOD_IDS, GOODS, type GoodId } from '../../core/data';
import { Button } from '../../ui/Button';
import { motion, useGameEvent, useLinger } from '../../ui/hooks';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { Ring } from '../../ui/Ring';

const SHOWN_MS = 3500;
const LEAVE_MS = 260;

/** The backpack, which opens the menu. While goods come in, it tells how much of them there is. */
export function Bag() {
  const showMenu = useGame((s) => s.showMenu);
  const stock = useLive((g) => g.player.stock);
  const whole = useRef<HTMLDivElement>(null);
  const gemCount = useRef<HTMLElement>(null);
  const { shown: good, leaving } = useLinger(useLatestGood(), LEAVE_MS);
  const canGrow = GOOD_IDS.filter((g) => stock.canUpgrade(g)).map((g) => `${g}${stock.limit(g)}`);
  const seen = useGame((s) => s.seenUpgrades);
  const prizes = useLive((g) => g.player.book.waiting.length);
  const isNew = prizes > 0 || canGrow.some((upgrade) => !seen.includes(upgrade));
  const { gems } = stock;
  useGameEvent('pickedUp', () => motion.bump(overlay.get('bag')));
  useGameEvent('refused', () => motion.shake(whole.current));
  useEffect(() => void motion.bump(gemCount.current), [gems]);
  const { packFull: full, inPack, carry } = stock;
  return (
    <div ref={whole} className="bag-place">
      <Button
        look="plain"
        className={`bag ${full ? 'bag--full' : ''} ${good && !leaving ? 'bag--open' : ''}`}
        aria-label="Backpack, skills and settings"
        onClick={() => {
          useGame.setState({ seenUpgrades: canGrow });
          showMenu({ tab: 'bag' });
        }}
      >
        <span className="bag__good" role="status">
          {good && (
            <>
              <Picture id={good} label={GOODS[good].name} />
              <span className="bag__count">{stock.count(good)}</span>
            </>
          )}
        </span>
        <Ring part={inPack / carry} ref={overlay.ref('bag')}>
          <Icon name="bag" />
        </Ring>
        {inPack > 0 && (
          <span className="bag__load" aria-label={`You carry ${inPack} of ${carry}`}>
            {inPack}/{carry}
          </span>
        )}
        {isNew && <i className="dot" />}
      </Button>
      {gems > 0 && (
        <span className="bag__gems">
          <Picture id="gem" label="Gems" />
          <b ref={gemCount}>{gems}</b>
        </span>
      )}
    </div>
  );
}

/** What came in last, or had no room, for a few seconds. */
function useLatestGood(): GoodId | null {
  const [latest, setLatest] = useState<{ good: GoodId } | null>(null);
  useGameEvent('gained', ({ what }) => what !== 'seed' && setLatest({ good: what }));
  useGameEvent('jobStored', ({ good }) => setLatest({ good }));
  useGameEvent('helperBrought', ({ goods }) => setLatest({ good: entries(goods)[0]![0] }));
  useGameEvent('refused', ({ good }) => setLatest({ good }));
  useEffect(() => {
    if (!latest) return;
    const timer = window.setTimeout(() => setLatest(null), SHOWN_MS);
    return () => window.clearTimeout(timer);
  }, [latest]);
  return latest?.good ?? null;
}
