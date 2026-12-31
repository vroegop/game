import { percent } from '../../app/feedback';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { ANVIL } from '../../core/data';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Picture } from '../../ui/Picture';

/** What the anvil saves, and the next upgrade. It counts for the anvil at every campfire. */
export function AnvilUpgrade() {
  const { works, guide } = useGame((s) => s.game.home);
  const saves = useLive(() => works.saves);
  const next = useLive(() => works.nextAnvil);
  const canPay = useLive(({ player: { stock } }) => !!next && stock.has(next.cost));
  const isWanted = useLive(() => guide.next().step?.do === 'improve');
  if (!next)
    return (
      <div className="nails nails--best">
        <Picture id="anvil" />
        <p>
          <b>The best anvil</b>
          <small>Saves {percent(saves)} of your bars</small>
        </p>
      </div>
    );
  const improve = () => {
    // Close first, so that the player sees the anvil change.
    useGame.getState().openSheet(null);
    works.improveAnvil();
  };
  return (
    <div className={`nails ${isWanted ? 'nails--wanted' : ''}`}>
      <Picture id="anvil" />
      <p>
        <b>{ANVIL.larger}</b>
        <small>
          {saves
            ? `Saves ${percent(next.saves)}, now ${percent(saves)}`
            : `Saves ${percent(next.saves)} of bars`}
        </small>
      </p>
      <Button
        disabled={!canPay}
        aria-label={`${ANVIL.larger}: saves ${percent(next.saves)} of your bars instead of ${percent(saves)}`}
        onClick={improve}
      >
        <Cost goods={next.cost} />
      </Button>
    </div>
  );
}
