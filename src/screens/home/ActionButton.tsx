import { useGame } from '../../app/store';
import type { Offer } from '../../core/home/home';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';

/** Does what the hero can do here. */
export function ActionButton({ offer }: { offer: Offer }) {
  const { home } = useGame((s) => s.game);
  const { id, label, cost, gems, ready } = offer;
  // The moment counts, so these do not wait until the finger is up.
  const isTimed = id === 'pull' || id === 'grab' || id === 'strike';
  return (
    <Button
      look={gems ? 'gem' : 'gold'}
      className={`action action--${id}`}
      disabled={!ready}
      onClick={(e) => (!isTimed || !e.detail) && home.accept(offer)}
      onPointerDown={() => isTimed && home.accept(offer)}
    >
      {label}
      {(cost ?? gems) && <Cost goods={cost ?? {}} gems={gems ?? 0} />}
    </Button>
  );
}
