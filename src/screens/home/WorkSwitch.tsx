import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { BUTTONS_FROM } from '../../core/data';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';

/** Whether the hero starts on trees and rocks by themselves. It comes when trees may get in the way of other work. */
export function WorkSwitch() {
  const home = useGame((s) => s.game.home);
  const on = useLive((g) => g.home.autoWork);
  const known = useLive((g) => g.player.quests.inChapter(BUTTONS_FROM.autoWork));
  if (!known && on) return null;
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
