import { useEffect } from 'react';
import { useLive } from '../../app/live';
import { aboutSign, canFollow, stillNeeded } from '../../app/signs';
import { useGame } from '../../app/store';
import type { QuestId } from '../../core/data';
import type { Game } from '../../core/game';
import { distance } from '../../core/math';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Picture } from '../../ui/Picture';
import { QuickMenu } from '../../ui/QuickMenu';
import { ActionButton } from './ActionButton';
import { useNextStep } from './NextStep';

/** Whoever walks this many paces has read it. */
const WALKS_ON = 9;
const LOOK_MS = 400;

/** Nobody asks about a sign while a fish or a hen needs every finger. */
export const canAsk = ({ home: { fishing, catching, builder } }: Game) =>
  !fishing.phase && !catching.ring && !builder.active;

/** Tells why a sign is there, beside the thumb. The player can walk on while it shows. */
export function SignCard({ sign }: { sign: string }) {
  const game = useGame((s) => s.game);
  const about = useLive((g) => aboutSign(sign, g));
  const beside = useLive(
    ({ home }) => home.beside ?? (home.offer?.menu || home.offer?.fishes ? null : home.offer),
  );
  const close = () => useGame.setState({ sign: null });
  useEffect(() => {
    const { hero } = game.home;
    const from = { ...hero.position };
    const timer = window.setInterval(() => {
      if (distance(from, hero.position) > WALKS_ON) useGame.setState({ sign: null });
    }, LOOK_MS);
    return () => window.clearInterval(timer);
  }, [game]);
  if (!about) return null;
  const { picture, name, why, goods, quest } = about;
  const needs = stillNeeded(goods);
  return (
    <QuickMenu
      label={name}
      leaving={false}
      onClose={close}
      beside={beside && <ActionButton key={beside.id} offer={beside} />}
      top={
        <div className="sign-card">
          <Picture id={picture} />
          <div>
            <b>{name}</b>
            {why ? <p>{why}</p> : quest && <Goal id={quest} />}
            {Object.keys(needs).length > 0 && <Cost goods={needs} />}
          </div>
          {quest && <QuestButton id={quest} />}
        </div>
      }
    />
  );
}

/** Why the sign of the quest hangs where it does: what to do there, and what that brings. */
function Goal({ id }: { id: QuestId }) {
  const { hint, gives } = useLive((g) => g.player.quests.quest(id));
  const step = useNextStep(id);
  return (
    <>
      <p>This sign shows the way for your quest.</p>
      <p className="sign-card__step">{step || hint}</p>
      {gives && (
        <p>
          Your reward: <em>{gives}</em>
        </p>
      )}
    </>
  );
}

/** Opens the quest that the player follows, or starts to follow the one that leads here. */
function QuestButton({ id }: { id: QuestId }) {
  const game = useGame((s) => s.game);
  const openSheet = useGame((s) => s.openSheet);
  const isPinned = useLive((g) => g.player.quests.pinned === id);
  const isFree = useLive((g) => canFollow(g, id));
  if (isPinned)
    return (
      <Button cue="open" className="sign-card__quest" onClick={() => openSheet('quests')}>
        Open quest
      </Button>
    );
  if (!isFree) return null;
  const follow = () => {
    game.player.pin(id);
    useGame.setState({ questOpen: true });
  };
  return (
    <Button look="sand" className="sign-card__quest" onClick={follow}>
      Follow this quest
    </Button>
  );
}
