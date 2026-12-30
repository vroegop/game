import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { fishInfo, RARITIES } from '../../core/data';
import type { Offer } from '../../core/home/home';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Picture } from '../../ui/Picture';
import { StationMenu } from './StationMenu';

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
  const openSheet = useGame((s) => s.openSheet);
  const { home } = useGame((s) => s.game);
  const offer = useLive(() => home.offer);
  const atBoat = useLive(() => home.atBoat);
  const damaged = useLive(() => home.boat.damaged);
  const buildNow = useLive(() => home.guide.next().step?.do === 'build');
  return (
    <div className="dock">
      <StationMenu />
      {offer && !offer.menu && (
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
      {atBoat && !buildNow ? (
        <Button look="plum" cue="open" className="build" onClick={() => openSheet('ship')}>
          <Picture id={home.boat.id ?? 'dock'} />
          Ship
          {damaged && <i className="dot" />}
        </Button>
      ) : (
        <Button
          look={buildNow ? 'gold' : 'plum'}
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
