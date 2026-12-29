import { useEffect } from 'react';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { Button } from '../../ui/Button';
import { Picture } from '../../ui/Picture';
import { Ring } from '../../ui/Ring';

/** New players need longer to read what to do. */
const EARLY_GOALS = 3;
const openMs = (index: number) => (index < EARLY_GOALS ? 16_000 : 8_000);

/** The current goal. The words fold away after a while and the round picture stays. */
export function Quest() {
  const { goals } = useLive((g) => g.player);
  const open = useGame((s) => s.questOpen);
  const { index, count, current, done } = goals;
  useEffect(() => useGame.setState({ questOpen: true }), [index, count]);
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => useGame.setState({ questOpen: false }), openMs(index));
    return () => window.clearTimeout(timer);
  }, [open, index, count]);
  const counted = current.of > 1 && current.id !== 'wave';
  return (
    <Button
      key={index}
      look="plain"
      className={`quest ${open ? 'quest--open' : ''} ${done ? 'quest--done' : ''}`}
      aria-label={`Current goal: ${current.text}`}
      onClick={() => useGame.setState({ questOpen: true })}
    >
      <Ring part={count / current.of}>
        <Picture id={current.icon} />
      </Ring>
      <span className="quest__text">
        <b>{current.text}</b>
        {counted && (
          <small>
            {Math.min(count, current.of)} of {current.of}
          </small>
        )}
      </span>
    </Button>
  );
}
