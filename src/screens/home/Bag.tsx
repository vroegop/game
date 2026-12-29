import { useEffect, useRef } from 'react';
import { useLive } from '../../app/live';
import { overlay } from '../../app/overlay';
import { useGame } from '../../app/store';
import { PACK_SIZE } from '../../core/data';
import { Button } from '../../ui/Button';
import { motion, useGameEvent } from '../../ui/hooks';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { Ring } from '../../ui/Ring';

/** How full the backpack is. Opens the menu. */
export function Bag() {
  const openSheet = useGame((s) => s.openSheet);
  const { inPack, full, canPick, gems } = useLive(({ player: { stock } }) => stock);
  const whole = useRef<HTMLDivElement>(null);
  const gemCount = useRef<HTMLElement>(null);
  useGameEvent('pickedUp', () => motion.bump(overlay.get('bag')));
  useGameEvent('refused', () => motion.shake(whole.current));
  useEffect(() => void motion.bump(gemCount.current), [gems]);
  return (
    <div ref={whole} className="bag-place">
      <Button
        look="plain"
        className={`bag ${canPick ? '' : 'bag--full'}`}
        aria-label={`Backpack, skills and settings. ${inPack} of ${PACK_SIZE}`}
        onClick={() => openSheet('menu')}
      >
        <span className="bag__count">{full ? 'Full' : inPack}</span>
        {!full && <small>/{PACK_SIZE}</small>}
        <Ring part={full ? 1 : inPack / PACK_SIZE} ref={overlay.ref('bag')}>
          <Icon name="bag" />
        </Ring>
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
