import { useEffect } from 'react';
import { captainName, trophyName, trophyPicture } from '../../app/names';
import { clearBanner } from '../../app/messages';
import { useGame } from '../../app/store';
import { BOSS_EVERY, captainInfo, MEDALS } from '../../core/data';
import { captainAt, rankAt } from '../../core/rules/waves';
import type { WildSim, Win } from '../../core/wild/wild';
import { Button } from '../../ui/Button';
import { Picture } from '../../ui/Picture';
import { Haul } from './Haul';

/** A captain fell. Home with everything, or on, with half of it at risk. */
export function Crossroads({ trip, win }: { trip: WildSim; win: Win }) {
  const { prey } = useGame((s) => s.game.player.hunts);
  useEffect(clearBanner, []);
  const { captain, rank, isNew } = win;
  const nextWave = trip.wave + BOSS_EVERY;
  const next = captainAt(nextWave, prey);
  const nextRank = rankAt(nextWave);
  return (
    <div className="over" role="dialog" aria-modal aria-label="Go home or fight on">
      <div className="result crossroads">
        <span className="crossroads__prize">
          <Picture id={isNew ? trophyPicture(captain, rank) : captain} />
        </span>
        <h2>{captainInfo(captain).name} is beaten!</h2>
        <p>{isNew ? `${trophyName(captain, rank)}, for your wall` : 'You carry what it dropped'}</p>
        <Haul {...trip.haul} />
        <Button cue="open" className="btn--wide choice" onClick={() => trip.goHome()}>
          Go home now
          <small>You keep everything</small>
        </Button>
        <Button look="cream" cue={null} className="btn--wide choice" onClick={() => trip.fightOn()}>
          Fight on
          <small>If you fall, you lose half</small>
        </Button>
        <p className="crossroads__next">
          <Picture id={next} />
          Wave {nextWave}: {captainName(next)}, {MEDALS[nextRank].toLowerCase()} rank
        </p>
      </div>
    </div>
  );
}
