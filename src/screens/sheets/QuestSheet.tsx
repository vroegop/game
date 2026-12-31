import { useEffect } from 'react';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { QUEST_GROUPS, QUEST_IDS, questInfo, type QuestGroup, type QuestId } from '../../core/data';
import type { Quest } from '../../core/rules/quests';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { Ring } from '../../ui/Ring';
import { Sheet } from '../../ui/Sheet';
import type { SheetProps } from './SheetLayer';

/** Everything there is to do. The player follows one, and all of them count. */
export function QuestSheet({ leaving, onClose }: SheetProps) {
  const { quests } = useLive((g) => g.player);
  const player = useGame((s) => s.game.player);
  // Back at home the words and the arrow show the quest for a moment.
  useEffect(() => {
    useGame.setState({ questNews: false });
    return () => useGame.setState({ questOpen: true });
  }, []);
  const follow = (id: QuestId) => {
    player.pin(id);
    onClose();
  };
  const finished = QUEST_IDS.filter((id) => quests.isDone(id));
  // The first day is over as a whole, so it takes one line.
  const done = quests.firstDay
    ? finished.map((id) => questInfo(id).text)
    : [
        QUEST_GROUPS.start,
        ...finished.filter((id) => questInfo(id).group !== 'start').map((id) => questInfo(id).text),
      ];
  const groups = (Object.keys(QUEST_GROUPS) as QuestGroup[]).map((group) => {
    const mine = QUEST_IDS.filter((id) => questInfo(id).group === group);
    return {
      group,
      open: mine.filter((id) => quests.isOpen(id) && id !== quests.pinned),
      next: quests.firstDay ? [] : mine.filter((id) => isNext(id)),
    };
  });
  /** One step away: the quest before it is open. */
  function isNext(id: QuestId): boolean {
    const { after, needs } = questInfo(id);
    // A ruin that was not found yet stays a surprise.
    return !quests.reached(id) && !needs?.startsWith('found:') && !!after && quests.reached(after);
  }

  return (
    <Sheet title="Quests" leaving={leaving} onClose={onClose}>
      {quests.firstDay && <p className="note quests__intro">More quests open after your first night.</p>}
      <section className="quests">
        <h3>{quests.firstDay ? QUEST_GROUPS.start : 'You follow'}</h3>
        <Card quest={quests.current} followed onFollow={onClose} />
      </section>
      {groups
        .filter(({ open, next }) => open.length + next.length > 0)
        .map(({ group, open, next }) => (
          <section key={group} className="quests">
            <h3>{QUEST_GROUPS[group]}</h3>
            {open.map((id) => (
              <Card key={id} quest={quests.quest(id)} followed={false} onFollow={() => follow(id)} />
            ))}
            {next.map((id) => (
              <p key={id} className="quests__next">
                <Picture id={questInfo(id).icon} />
                <span>
                  <b>{questInfo(id).text}</b>
                  {opensWith(id, quests.isDone(questInfo(id).after!))}
                </span>
              </p>
            ))}
          </section>
        ))}
      {done.length > 0 && (
        <section className="quests">
          <h3>Done</h3>
          <ul className="quests__done">
            {done.map((text) => (
              <li key={text}>
                <Icon name="check" />
                {text}
              </li>
            ))}
          </ul>
        </section>
      )}
    </Sheet>
  );
}

function opensWith(id: QuestId, waitsForDeed: boolean): string {
  const { after, needs } = questInfo(id);
  if (waitsForDeed && needs === 'seed') return 'Opens with your first tree seed';
  return `Opens after: ${questInfo(after!).text.replace(/^./, (c) => c.toLowerCase())}`;
}

function Card({ quest, followed, onFollow }: { quest: Quest; followed: boolean; onFollow: () => void }) {
  const { icon, text, hint, count, of, gems, gives } = quest;
  return (
    <Button look="plain" className="quest-card" aria-pressed={followed} onClick={onFollow}>
      <Ring part={count / of}>
        <Picture id={icon} />
      </Ring>
      <span className="quest-card__text">
        <b>{text}</b>
        <small>{hint}</small>
        <span className="quest-card__tags">
          {of > 1 && (
            <i>
              {count} of {of}
            </i>
          )}
          {gems > 0 && (
            <i className="tag--gem">
              <Picture id="gem" />
              {gems}
            </i>
          )}
          {gives && <i className="tag--gives">{gives}</i>}
        </span>
      </span>
      {followed && <Icon name="arrow" className="quest-card__pin" />}
    </Button>
  );
}
