import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { fishInfo } from '../../core/data';
import type { FishChance } from '../../core/rules/fishing';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Picture } from '../../ui/Picture';
import { StationMenu } from './StationMenu';

const percent = (chance: number) => (chance < 0.01 ? '<1%' : `${Math.round(chance * 100)}%`);

/** Every fish that may bite here, with its chance in the color of its rarity. */
function Catch({ label, fishes }: { label: string; fishes: FishChance[] }) {
  return (
    <span className="catch">
      {label}
      <span className="catch__fishes">
        {fishes.map(({ id, chance }) => (
          <span key={id}>
            <Picture id={id} label={fishInfo(id).name} />
            <i className={`rarity rarity--${fishInfo(id).rarity}`}>{percent(chance)}</i>
          </span>
        ))}
      </span>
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
          {offer.fishes ? <Catch label={offer.label} fishes={offer.fishes} /> : offer.label}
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
