import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { fishInfo, pieceInfo, RARITIES } from '../../core/data';
import type { Offer } from '../../core/home/home';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Picture } from '../../ui/Picture';

/** Under these many seconds a perfect pull is hard, or very hard. */
const HARD = [0.4, 0.25] as const;

/** Which fish swims here, how rare it is, and whether it is a hard one for this player. */
function Catch({ label, fish: { id, window } }: { label: string; fish: NonNullable<Offer['fish']> }) {
  const { rarity } = fishInfo(id);
  return (
    <span className="catch">
      {label}
      <small>
        <i className={`rarity rarity--${rarity}`}>{RARITIES[rarity].name}</i>
        {window < HARD[0] && (window < HARD[1] ? 'Very hard for you' : 'Hard for you')}
      </small>
    </span>
  );
}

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
          onClick={(e) => (offer.id !== 'pull' || !e.detail) && home.accept()}
          onPointerDown={() => offer.id === 'pull' && home.accept()}
        >
          {offer.fish && <Picture id={offer.fish.id} />}
          {offer.fish ? <Catch label={offer.label} fish={offer.fish} /> : offer.label}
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
