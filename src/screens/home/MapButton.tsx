import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';

/** Opens the map. It comes after the first day, when the whole island is open. */
export function MapButton() {
  const openSheet = useGame((s) => s.openSheet);
  const learning = useLive((g) => g.player.quests.firstDay);
  if (learning) return null;
  return (
    <Button look="plain" cue="open" className="map-button" aria-label="Map" onClick={() => openSheet('map')}>
      <span className="round">
        <Icon name="map" />
      </span>
    </Button>
  );
}
