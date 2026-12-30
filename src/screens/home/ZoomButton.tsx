import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';

/** For a hand that has no second finger free to pinch. It comes with the map, after the first day. */
export function ZoomButton() {
  const overview = useGame((s) => s.overview);
  const learning = useLive((g) => g.player.quests.firstDay);
  if (learning && !overview) return null;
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
