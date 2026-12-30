import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Picture } from '../../ui/Picture';
import { CastMenu } from './CastMenu';
import { StationMenu } from './StationMenu';

/** The buttons in reach of the thumb: what you can do here, and building. */
export function Dock() {
  const { home } = useGame((s) => s.game);
  const offer = useLive(() => home.offer);
  const aboard = useLive(() => home.boat.aboard);
  const buildNow = useLive(() => home.guide.next().step?.do === 'build');
  return (
    <div className="dock">
      <StationMenu />
      {offer?.fishes && <CastMenu offer={offer} />}
      {offer && !offer.menu && !offer.fishes && (
        <Button
          key={offer.id}
          look={offer.gems ? 'gem' : 'gold'}
          className={`action action--${offer.id}`}
          disabled={!offer.ready}
          onClick={(e) => (offer.id !== 'pull' || !e.detail) && home.accept()}
          onPointerDown={() => offer.id === 'pull' && home.accept()}
        >
          {offer.label}
          {(offer.cost ?? offer.gems) && <Cost goods={offer.cost ?? {}} gems={offer.gems ?? 0} />}
        </Button>
      )}
      {!aboard && (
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
