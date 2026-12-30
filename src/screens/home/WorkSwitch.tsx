import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';

/** Whether the hero starts on trees and rocks by themselves. It comes after the first day, like the map. */
export function WorkSwitch() {
  const home = useGame((s) => s.game.home);
  const on = useLive((g) => g.home.autoWork);
  const learning = useLive((g) => g.player.quests.firstDay);
  if (learning) return null;
  return (
    <Button
      look="plain"
      cue="toggle"
      className="work-switch"
      role="switch"
      aria-checked={on}
      aria-label="Automatic work"
      onClick={() => home.setAutoWork(!on)}
    >
      <span className="round">
        <Icon name="axe" />
      </span>
    </Button>
  );
}
