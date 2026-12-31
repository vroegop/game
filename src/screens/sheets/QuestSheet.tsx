import { useEffect, useRef, useState } from 'react';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { QUEST_GROUPS, QUEST_IDS, questInfo, type QuestGroup, type QuestId } from '../../core/data';
import { todoOf, type Todo } from '../../core/home/todo';
import type { Quest } from '../../core/rules/quests';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { Ring } from '../../ui/Ring';
import { Sheet } from '../../ui/Sheet';
import { useNextStep } from '../home/NextStep';
import type { SheetProps } from './SheetLayer';

/** Everything there is to do. A tap on a quest shows what is left of it. The player follows one, and all of them count. */
export function QuestSheet({ leaving, onClose }: SheetProps) {
  const { quests } = useLive((g) => g.player);
  const player = useGame((s) => s.game.player);
  // Back at home the words and the arrow show the quest for a moment.
  useEffect(() => {
    useGame.setState({ questNews: false });
    return () => useGame.setState({ questOpen: true });
  }, []);
  const [opened, setOpened] = useState<QuestId | null>(quests.pinned);
  const toggle = (id: QuestId) => setOpened(opened === id ? null : id);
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
        <Card
          quest={quests.current}
          followed
          open={opened === quests.pinned}
          onToggle={() => toggle(quests.pinned)}
          onFollow={onClose}
        />
      </section>
      {groups
        .filter(({ open, next }) => open.length + next.length > 0)
        .map(({ group, open, next }) => (
          <section key={group} className="quests">
            <h3>{QUEST_GROUPS[group]}</h3>
            {open.map((id) => (
              <Card
                key={id}
                quest={quests.quest(id)}
                followed={false}
                open={opened === id}
                onToggle={() => toggle(id)}
                onFollow={() => follow(id)}
              />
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

interface CardProps {
  quest: Quest;
  followed: boolean;
  open: boolean;
  onToggle: () => void;
  onFollow: () => void;
}
function Card({ quest, followed, open, onToggle, onFollow }: CardProps) {
  const { icon, text, hint, count, of, gems, gives } = quest;
  return (
    <div className={`quest-card ${followed ? 'quest-card--followed' : ''}`}>
      <Button look="plain" className="quest-card__head" aria-expanded={open} onClick={onToggle}>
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
        <Icon name="more" className="quest-card__more" />
      </Button>
      {open && <Details quest={quest} followed={followed} onFollow={onFollow} />}
    </div>
  );
}

/** What is done, what is left, and what to do now. */
function Details({ quest, followed, onFollow }: Pick<CardProps, 'quest' | 'followed' | 'onFollow'>) {
  const todo = useLive((g) => todoOf(g.home, quest.id));
  const next = useNextStep(quest.id);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // New browsers return a promise here, which is no clean up.
    void box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, []);
  return (
    <div ref={box} className="quest-card__details">
      {todo.length > 0 && (
        <ul className="todo">
          {todo.map((item, i) => (
            <TodoLine key={i} item={item} />
          ))}
        </ul>
      )}
      {next && (
        <p className="quest-card__next">
          <b>Next</b>
          <span>{next}</span>
        </p>
      )}
      <Button look={followed ? 'sand' : 'gold'} onClick={onFollow}>
        {followed ? 'Show me the way' : 'Follow this quest'}
      </Button>
    </div>
  );
}

function TodoLine({ item: { text, done, goods, count, of } }: { item: Todo }) {
  return (
    <li className={done ? 'todo--done' : ''}>
      <i className="todo__box" role="img" aria-label={done ? 'Done' : 'To do'}>
        {done && <Icon name="check" />}
      </i>
      <span>
        {text}
        {goods && <Cost goods={goods} later named />}
      </span>
      {!done && of && (
        <small>
          {count} of {of}
        </small>
      )}
    </li>
  );
}
