import { useLive } from '../../app/live';
import { overlay } from '../../app/overlay';
import { useGame } from '../../app/store';
import { questInfo } from '../../core/data';
import { Button } from '../../ui/Button';
import { useLinger } from '../../ui/hooks';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';

/** As long as the way out in CSS. */
const LEAVE_MS = 260;
const PIXELS = 480;

/**
 * The sea around the boat. It comes up by itself away from the coast and goes when land is close.
 * `MiniMapView` draws it. Whoever closes it gets a button in its place.
 */
export function MiniMap() {
  const offshore = useLive((g) => g.home.boat.offshore);
  const wanted = useGame((s) => s.settings.seaMap);
  const change = useGame((s) => s.changeSettings);
  const goal = useLive((g) => questInfo(g.player.quests.pinned).icon);
  const { shown, leaving } = useLinger(offshore ? true : null, LEAVE_MS);
  if (!shown) return null;
  const className = `minimap ${leaving ? 'leaving' : ''}`;
  if (!wanted)
    return (
      <div className={className}>
        <Button
          look="plain"
          cue="open"
          className="minimap__open"
          aria-label="Show the small map"
          onClick={() => change({ seaMap: true })}
        >
          <span className="round">
            <Icon name="map" />
          </span>
        </Button>
      </div>
    );
  return (
    <div className={className}>
      <div className="minimap__disc" role="img" aria-label="Map of the sea around you">
        <div className="minimap__sheet" ref={overlay.ref('minimap-sheet')}>
          <canvas ref={overlay.ref('minimap-chart')} width={PIXELS} height={PIXELS} />
          <canvas ref={overlay.ref('minimap-fog')} width={PIXELS} height={PIXELS} />
        </div>
      </div>
      <span className="minimap__pin" ref={overlay.ref('minimap-home')}>
        <Picture id="dock" />
      </span>
      <span className="minimap__pin minimap__pin--goal" ref={overlay.ref('minimap-goal')}>
        <Picture id={goal} />
      </span>
      <span className="minimap__boat" ref={overlay.ref('minimap-boat')}>
        <Icon name="here" />
      </span>
      <Button
        look="plain"
        cue="back"
        className="minimap__close"
        aria-label="Hide the small map"
        onClick={() => change({ seaMap: false })}
      >
        <i>
          <Icon name="close" />
        </i>
      </Button>
    </div>
  );
}
