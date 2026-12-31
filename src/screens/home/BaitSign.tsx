import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { BAITS } from '../../core/data';
import { Picture } from '../../ui/Picture';

/** Above the button while the line is out: what is on the hook, and how many are left with it. */
export function BaitSign() {
  const { fishing } = useGame((s) => s.game.home);
  const bait = useLive(() => fishing.bait);
  const left = useLive(({ player }) => (bait ? player.stock.count(BAITS[bait].good) : 0));
  const isOut = useLive(() => fishing.isOutOfBait);
  // Who never caught anything has enough to look at.
  const isNew = useLive(({ player }) => !player.quests.did('fish'));
  if (isNew && !bait) return null;
  return (
    <p className={`bait-sign ${isOut ? 'bait-sign--out' : ''}`} role="status">
      {bait && <Picture id={BAITS[bait].good} />}
      {/* A new number jumps, so it is seen from the corner of the eye. */}
      <span key={left}>
        {bait ? `${BAITS[bait].name}: ${left} left` : isOut ? 'Bait is gone' : 'No bait'}
      </span>
    </p>
  );
}
