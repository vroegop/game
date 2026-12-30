import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { pieceInfo } from '../../core/data';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Picture } from '../../ui/Picture';

/** The buttons in reach of the thumb: what you can do here, and building. */
export function Dock() {
  const { home, player } = useGame((s) => s.game);
  const offer = useLive(() => home.offer);
  const aboard = useLive(() => home.boat.aboard);
  const buildNow = useLive(() => {
    const wanted = home.guide.wantedPiece();
    if (!wanted) return false;
    if (wanted === 'house') return true;
    return wanted === 'seed' ? player.stock.seeds > 0 : player.stock.has(pieceInfo(wanted).cost);
  });
  return (
    <div className="dock">
      {offer && (
        <Button
          key={offer.id}
          look={offer.gems ? 'gem' : 'gold'}
          className={`action action--${offer.id}`}
          disabled={!offer.ready}
          onClick={() => home.accept()}
        >
          {offer.label}
          {(offer.cost ?? offer.gems) && <Cost goods={offer.cost ?? {}} gems={offer.gems ?? 0} />}
        </Button>
      )}
      {!aboard && (
        <Button
          look="plum"
          cue="open"
          className={`build ${buildNow ? 'build--now' : ''}`}
          onClick={() => home.openBuilder()}
        >
          <Picture id="hammer" />
          Build
        </Button>
      )}
    </div>
  );
}
