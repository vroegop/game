import { useEffect } from 'react';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { Button } from '../../ui/Button';
import { Picture } from '../../ui/Picture';
import { Ring } from '../../ui/Ring';

/** The words stay longer on the first day, when they teach the game. */
const TEACHING_MS = 16_000;
const OPEN_MS = 9_000;

/** The pinned quest. The words fold away after a while and the round picture stays. A tap opens the list. */
export function Quest() {
  const { quests } = useLive((g) => g.player);
  const open = useGame((s) => s.questOpen);
  const openSheet = useGame((s) => s.openSheet);
  const news = useGame((s) => s.questNews);
  const { current, firstDay } = quests;
  const { id, icon, text, count, of } = current;
  useEffect(() => useGame.setState({ questOpen: true }), [id, count]);
  useEffect(() => {
    if (!open) return;
    const ms = firstDay ? TEACHING_MS : OPEN_MS;
    const timer = window.setTimeout(() => useGame.setState({ questOpen: false }), ms);
    return () => window.clearTimeout(timer);
  }, [open, id, count, firstDay]);
  const counted = of > 1 && !id.startsWith('wave') && id !== 'beyond';
  return (
    <Button
      key={id}
      look="plain"
      cue="open"
      className={`quest ${open ? 'quest--open' : ''} ${count >= of ? 'quest--done' : ''}`}
      aria-label={`Current quest: ${text}`}
      onClick={() => openSheet('quests')}
    >
      <Ring part={count / of}>
        <Picture id={icon} />
        {news && <i className="dot" />}
      </Ring>
      <span className="quest__text">
        <b>{text}</b>
        {counted && (
          <small>
            {count} of {of}
          </small>
        )}
      </span>
    </Button>
  );
}
