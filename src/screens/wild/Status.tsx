import { useEffect, useRef } from 'react';
import { useLive } from '../../app/live';
import type { WildSim } from '../../core/wild/wild';
import { motion } from '../../ui/hooks';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';

const LOW_HEARTS = 2;

/** Hearts, the wave, and the gems of this trip. */
export function Status({ trip }: { trip: WildSim }) {
  const { hearts, mostHearts, wave, waveLeft, boss, foesLeft, gemCount } = useLive(() => trip);
  const gems = useRef<HTMLDivElement>(null);
  useEffect(() => void (gemCount && motion.bump(gems.current)), [gemCount]);
  return (
    <>
      <div
        className={`hearts ${hearts <= LOW_HEARTS ? 'hearts--low' : ''}`}
        role="img"
        aria-label={`${hearts} of ${mostHearts} hearts`}
      >
        {Array.from({ length: mostHearts }, (_, i) => (
          <Icon key={i} name="heart" className={i < hearts ? '' : 'hearts__lost'} />
        ))}
      </div>
      {wave > 0 && (
        <div className={`wave ${boss ? 'wave--boss' : ''}`}>
          <b>{boss ? 'Bone captain' : `Wave ${wave}`}</b>
          {foesLeft > 0 && (
            <div className="bar">
              <i style={{ width: `${waveLeft * 100}%` }} />
            </div>
          )}
        </div>
      )}
      <div ref={gems} className="spoils" role="img" aria-label={`${gemCount} gems this trip`}>
        <Picture id="gem" />
        <b>{gemCount}</b>
      </div>
    </>
  );
}
