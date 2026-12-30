import { useEffect } from 'react';
import { clearBanner } from '../../app/messages';
import { BOOST_PICTURES } from '../../app/unlocks';
import { BOOSTS, type BoostId } from '../../core/data';
import type { WildSim } from '../../core/wild/wild';
import { Button } from '../../ui/Button';
import { Picture } from '../../ui/Picture';

/** The fight waits until the player picks one. */
export function BoostChoice({ trip, choice }: { trip: WildSim; choice: readonly BoostId[] }) {
  useEffect(clearBanner, []);
  return (
    <div className="over" role="dialog" aria-modal aria-label="Pick a boost">
      <h2>Wave {trip.wave} beaten</h2>
      <p>Pick one for this trip</p>
      {choice.map((id) => (
        <Button key={id} look="plain" cue={null} className="boost" onClick={() => trip.takeBoost(id)}>
          <Picture id={BOOST_PICTURES[id]} />
          <b>{BOOSTS[id].name}</b>
          <span>{BOOSTS[id].gives}</span>
        </Button>
      ))}
    </div>
  );
}
