import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { BUTTONS_FROM } from '../../core/data';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';

/** For a hand that has no second finger free to pinch. It comes when there is something far away to look for. */
export function ZoomButton() {
  const overview = useGame((s) => s.overview);
  const known = useLive((g) => g.player.quests.inChapter(BUTTONS_FROM.zoom));
  if (!known && !overview) return null;
  return (
    <Button
      look="plain"
      className="zoom-button"
      aria-label={overview ? 'Come closer' : 'Look from above'}
      aria-pressed={overview}
      onClick={() => useGame.setState({ overview: !overview })}
    >
      <span className="round">
        <Icon name={overview ? 'closer' : 'further'} />
      </span>
    </Button>
  );
}
