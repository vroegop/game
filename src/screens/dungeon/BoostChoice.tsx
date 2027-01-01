import { useEffect } from 'react';
import { clearBanner } from '../../app/messages';
import { BOOST_PICTURES } from '../../app/unlocks';
import { BOOSTS, type BoostId } from '../../core/data';
import type { DungeonRun } from '../../core/dungeon/dungeon';
import { Button } from '../../ui/Button';
import { Picture } from '../../ui/Picture';

/** The fight waits until the player picks one. */
export function BoostChoice({ trip, choice }: { trip: DungeonRun; choice: readonly BoostId[] }) {
  useEffect(clearBanner, []);
  return (
    <div className="over" role="dialog" aria-modal aria-label="Pick a boost">
      <h2>Room cleared</h2>
      <p>Pick one before the next door</p>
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
