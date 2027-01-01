import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { Button } from '../../ui/Button';
import { Picture } from '../../ui/Picture';
import { ActionButton } from './ActionButton';
import { BaitSign } from './BaitSign';
import { CastMenu } from './CastMenu';
import { Reopen } from './Reopen';
import { StationMenu } from './StationMenu';

/** The buttons in reach of the thumb: what you can do here, and building. */
export function Dock() {
  const openSheet = useGame((s) => s.openSheet);
  const { home } = useGame((s) => s.game);
  const offer = useLive(() => home.offer);
  const atBoat = useLive(() => home.atBoat);
  const isBusy = useLive(() => home.catching.busy);
  const damaged = useLive(() => home.boat.damaged);
  const buildNow = useLive(() => home.guide.next().step?.do === 'build');
  return (
    <div className="dock">
      <StationMenu />
      {offer?.fishes && <CastMenu offer={offer} />}
      {offer?.id === 'pull' && <BaitSign />}
      {offer && !offer.menu && !offer.fishes && <ActionButton key={offer.id} offer={offer} />}
      <Reopen />
      {isBusy ? null : atBoat && !buildNow ? (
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
