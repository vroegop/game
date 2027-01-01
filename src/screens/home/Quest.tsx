import { useEffect } from 'react';
import { questInfo } from '../../core/data';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { Button } from '../../ui/Button';
import { Picture } from '../../ui/Picture';
import { Ring } from '../../ui/Ring';
import { useNextStep } from './NextStep';

/** After the first copper tool the arrow in the world shows this long. */
const ARROW_MS = 9_000;

/** The pinned quest, and what to do for it right now. A tap opens the list. */
export function Quest() {
  const { quests } = useLive((g) => g.player);
  const open = useGame((s) => s.questOpen);
  const openSheet = useGame((s) => s.openSheet);
  const news = useGame((s) => s.questNews);
  const { id, icon, text, count, of } = quests.current;
  useEffect(() => useGame.setState({ questOpen: true }), [id, count]);
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => useGame.setState({ questOpen: false }), ARROW_MS);
    return () => window.clearTimeout(timer);
  }, [open, id, count]);
  // The hardest dungeon so far is no count.
  const counted = of > 1 && questInfo(id).deed !== 'dungeon' && id !== 'beyond';
  return (
    <>
      <Button
        key={id}
        look="plain"
        cue="open"
        className={`quest ${count >= of ? 'quest--done' : ''}`}
        aria-label={`Current quest: ${text}`}
        onClick={() => openSheet('quests')}
      >
        <Ring part={count / of}>
          <Picture id={icon} />
          {news && <i className="dot" />}
        </Ring>
        <span className="quest__text">
          <b>
            {text}
            {counted && (
              <small>
                {' '}
                {count}/{of}
              </small>
            )}
          </b>
        </span>
      </Button>
      <NextStep />
    </>
  );
}

/** Under the quest: what is still missing, or where to go with it. Until the first copper tool there is always a hint. */
function NextStep() {
  const { current, learning } = useLive((g) => g.player.quests);
  const step = useLive((g) => g.home.guide.next().step);
  const words = useNextStep(current.id);
  if (current.count >= current.of) return null;
  // At first the hint explains more than the way there.
  const text = learning && !step ? current.hint : words;
  if (!text) return null;
  return (
    <p key={step ? step.do : current.id} className="next-step">
      {text}
    </p>
  );
}
