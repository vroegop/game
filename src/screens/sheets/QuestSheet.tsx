import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useLive } from '../../app/live';
import { QUEST_GROUP_PICTURES } from '../../app/names';
import { useGame } from '../../app/store';
import { CHAPTERS, QUEST_GROUPS, QUEST_IDS, questInfo, type QuestGroup, type QuestId } from '../../core/data';
import type { Game } from '../../core/game';
import { todoOf, type Todo } from '../../core/home/todo';
import type { Quest, Quests } from '../../core/rules/quests';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { Ring } from '../../ui/Ring';
import { Sheet } from '../../ui/Sheet';
import { useNextStep } from '../home/NextStep';
import type { SheetProps } from './SheetLayer';

/** A quest is almost done from here on. */
const ALMOST = 0.6;
/** How many of those show, and how many of the last ones that were finished. */
const FEW = 3;

/**
 * What there is to do: a chapter at a time at first, and later everything. The player follows one quest, which stands
 * on top with all that is left of it, and all of them count. A tap on any other shows the same of that one.
 */
export function QuestSheet({ leaving, onClose }: SheetProps) {
  const { chapter, done } = useLive((g) => g.player.quests);
  const [tab, setTab] = useState<TabId>('now');
  // Back at home the words and the arrow show the quest for a moment.
  useEffect(() => {
    useGame.setState({ questNews: false });
    return () => useGame.setState({ questOpen: true });
  }, []);
  const score = (
    <span className="quests__score" role="img" aria-label={`${done.length} quests done`}>
      <Icon name="check" />
      {done.length}
      {/* So many would only frighten somebody who begins. */}
      {chapter === null && <small>/ {QUEST_IDS.length}</small>}
    </span>
  );
  if (chapter !== null)
    return (
      <Sheet title="Quests" aside={score} leaving={leaving} onClose={onClose}>
        <ChapterPage n={chapter} onClose={onClose} />
      </Sheet>
    );
  const Page = TABS[tab].page;
  return (
    <Sheet title="Quests" aside={score} tall leaving={leaving} onClose={onClose}>
      <div className="quest-tabs" role="radiogroup" aria-label="Which quests">
        {(Object.keys(TABS) as TabId[]).map((id) => (
          <Button
            key={id}
            look="plain"
            role="radio"
            aria-checked={id === tab}
            className="quest-tabs__tab"
            onClick={() => setTab(id)}
          >
            {TABS[id].name}
          </Button>
        ))}
      </div>
      <Page key={tab} onClose={onClose} />
    </Sheet>
  );
}

interface PageProps {
  onClose: () => void;
}
const TABS = {
  now: { name: 'Now', page: NowPage },
  all: { name: 'All open', page: AllPage },
  done: { name: 'Done', page: DonePage },
} satisfies Record<string, { name: string; page: (props: PageProps) => ReactNode }>;
type TabId = keyof typeof TABS;

// ---------- Pages ----------

/** The chapter as a row of steps, the quest to do now, and what comes later. */
function ChapterPage({ n, onClose }: PageProps & { n: number }) {
  const { quests } = useLive((g) => g.player);
  const player = useGame((s) => s.game.player);
  return (
    <>
      <ChapterHead n={n} quests={quests} />
      <Followed onClose={onClose} />
      <Under name="Or try this" ids={quests.offered} onClose={onClose} />
      <section className="quests">
        <h3>Later</h3>
        {CHAPTERS.slice(n + 1).map(({ name, icon }, i) => (
          <Closed key={name} picture={icon} name={name}>
            Chapter {n + i + 2}
          </Closed>
        ))}
        <Closed picture="map" name="The wide world">
          Far islands, old ruins and the Wildlands
        </Closed>
      </section>
      {!quests.firstDay && (
        <Button look="plain" className="quests__all" onClick={() => player.chooseFreely()}>
          I know the game. Show every quest
        </Button>
      )}
    </>
  );
}

function ChapterHead({ n, quests }: { n: number; quests: Quests }) {
  const { name, text, quests: steps } = CHAPTERS[n]!;
  const done = steps.filter((id) => quests.isDone(id)).length;
  // A quest from the side may be followed, and then the chapter waits at its first open step.
  const now = steps.find((id) => !quests.isDone(id));
  return (
    <header className="chapter">
      <small>
        Chapter {n + 1} of {CHAPTERS.length}
      </small>
      <h3>{name}</h3>
      <p>{text}</p>
      <ol role="img" aria-label={`${done} of ${steps.length} done`}>
        {steps.map((id) => (
          <li key={id} className={quests.isDone(id) ? 'chapter__done' : id === now ? 'chapter__now' : ''}>
            <Picture id={questInfo(id).icon} />
            {quests.isDone(id) && <Icon name="check" />}
          </li>
        ))}
      </ol>
    </header>
  );
}

/** One quest to follow, and a few good ones to choose from. */
function NowPage({ onClose }: PageProps) {
  const { quests } = useLive((g) => g.player);
  const { suggested, pinned } = quests;
  const waiting = quests.open.filter((id) => quests.isWaiting(id) && id !== pinned);
  const shown = new Set([pinned, ...suggested, ...waiting]);
  const almost = useLive((g) =>
    quests.open
      .filter((id) => !shown.has(id))
      .map((id) => ({ id, part: partOf(g, quests.quest(id)) }))
      .filter(({ part }) => part >= ALMOST)
      .toSorted((a, b) => b.part - a.part)
      .slice(0, FEW)
      .map(({ id }) => id),
  );
  return (
    <>
      <Followed onClose={onClose} />
      <Under name="Good next steps" ids={suggested} onClose={onClose} />
      <Under name="Almost done" ids={almost} onClose={onClose} />
      <Under name="A helper is at work" ids={waiting} onClose={onClose} />
    </>
  );
}

/** Every line of quests that the player has begun. */
function AllPage({ onClose }: PageProps) {
  const { quests } = useLive((g) => g.player);
  const lines = GROUP_IDS.map((group) => {
    const mine = idsOf(group);
    return {
      group,
      open: mine.filter((id) => quests.isOpen(id)),
      next: mine.filter((id) => isNext(quests, id)),
      begun: mine.some((id) => quests.reached(id)),
    };
  });
  const unknown = lines.filter(({ begun }) => !begun).length;
  return (
    <>
      <div className="quests">
        {lines
          .filter(({ begun, open, next }) => begun && open.length + next.length > 0)
          .map(({ group, open, next }) => (
            <Line
              key={group}
              group={group}
              quests={quests}
              says={open.length ? `${open.length} open` : 'Nothing open now'}
              openAtFirst={group === questInfo(quests.pinned).group}
            >
              <Cards ids={open} onClose={onClose} />
              {next.map((id) => (
                <Closed key={id} picture={questInfo(id).icon} name={questInfo(id).text}>
                  {opensWith(id, quests.isDone(questInfo(id).after!))}
                </Closed>
              ))}
            </Line>
          ))}
      </div>
      {unknown > 0 && (
        <p className="quests__unknown">
          {unknown === 1 ? 'One more story waits' : `${unknown} more stories wait`} somewhere in the world
        </p>
      )}
    </>
  );
}

/** What the player did, and what it brought. */
function DonePage() {
  const { quests } = useLive((g) => g.player);
  const { done } = quests;
  if (!done.length) return <p className="quests__unknown">What you finish is kept here</p>;
  const gems = done.reduce((sum, id) => sum + (questInfo(id).gems ?? 0), 0);
  return (
    <>
      <div className="quests__sum">
        <span>
          <b>{done.length}</b> done
        </span>
        <span>
          <Picture id="gem" />
          <b>{gems}</b> earned
        </span>
      </div>
      <section className="quests">
        <h3>Last finished</h3>
        <Finished ids={done.slice(-FEW).toReversed()} />
      </section>
      <section className="quests">
        <h3>All of them</h3>
        {GROUP_IDS.map((group) => ({ group, ids: idsOf(group).filter((id) => quests.isDone(id)) }))
          .filter(({ ids }) => ids.length > 0)
          .map(({ group, ids }) => (
            <Line key={group} group={group} quests={quests}>
              <Finished ids={ids} />
            </Line>
          ))}
      </section>
    </>
  );
}
const GROUP_IDS = Object.keys(QUEST_GROUPS) as QuestGroup[];
const idsOf = (group: QuestGroup) => QUEST_IDS.filter((id) => questInfo(id).group === group);

/** One step away: the quest before it is open. */
function isNext(quests: Quests, id: QuestId): boolean {
  const { after, needs } = questInfo(id);
  // A ruin that was not found yet stays a surprise.
  return !quests.reached(id) && !needs?.startsWith('found:') && !!after && quests.reached(after);
}
function opensWith(id: QuestId, waitsForDeed: boolean): string {
  const { after, needs } = questInfo(id);
  if (waitsForDeed && needs === 'seed') return 'Opens with your first tree seed';
  return `Opens after: ${questInfo(after!).text.replace(/^./, (c) => c.toLowerCase())}`;
}

// ---------- Parts of a page ----------

/** A heading with quests under it, or nothing at all. */
function Under({ name, ids, onClose }: PageProps & { name: string; ids: readonly QuestId[] }) {
  if (!ids.length) return null;
  return (
    <section className="quests">
      <h3>{name}</h3>
      <Cards ids={ids} onClose={onClose} />
    </section>
  );
}

interface LineProps {
  group: QuestGroup;
  quests: Quests;
  says?: string;
  openAtFirst?: boolean;
  children: ReactNode;
}
/** A line of quests that folds open, with how much of it is done. */
function Line({ group, quests, says, openAtFirst = false, children }: LineProps) {
  const [open, setOpen] = useState(openAtFirst);
  const all = idsOf(group);
  const done = all.filter((id) => quests.isDone(id)).length;
  return (
    <section className={`quest-line ${done === all.length ? 'quest-line--done' : ''}`}>
      <Button look="plain" className="quest-line__head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Picture id={QUEST_GROUP_PICTURES[group]} />
        <span>
          <b>{QUEST_GROUPS[group]}</b>
          <small>{says ?? (done === all.length && 'All done')}</small>
          <span className="bar">
            <i style={{ width: `${(done / all.length) * 100}%` }} />
          </span>
        </span>
        <small>
          {done} / {all.length}
        </small>
        <Icon name="more" className="quest-card__more" />
      </Button>
      {open && <div className="quest-line__body">{children}</div>}
    </section>
  );
}

/** Not open yet. */
function Closed({
  picture,
  name,
  children,
}: {
  picture: Parameters<typeof Picture>[0]['id'];
  name: string;
  children: ReactNode;
}) {
  return (
    <p className="quests__next">
      <Picture id={picture} />
      <span>
        <b>{name}</b>
        {children}
      </span>
      <Icon name="lock" />
    </p>
  );
}

function Finished({ ids }: { ids: readonly QuestId[] }) {
  return (
    <ul className="quests__done">
      {ids.map((id) => {
        const { icon, text, gems, gives } = questInfo(id);
        return (
          <li key={id}>
            <Picture id={icon} />
            <span>
              {text}
              {gives && <small>{gives}</small>}
            </span>
            {gems && <Gems n={gems} />}
            <Icon name="check" />
          </li>
        );
      })}
    </ul>
  );
}

const Gems = ({ n }: { n: number }) => (
  <i className="tag--gem" role="img" aria-label={`${n} gems`}>
    <Picture id="gem" />
    {n}
  </i>
);

// ---------- One quest ----------

/** How much of it is done. The checklist counts too, or a quest with many steps would stay at nothing until the last. */
function partOf(game: Game, { id, count, of }: Quest): number {
  const todo = todoOf(game.home, id);
  const ticked = todo.reduce((sum, { done, count: n = 0, of: all = 1 }) => sum + (done ? 1 : n / all), 0);
  return Math.max(count / of, todo.length ? ticked / todo.length : 0);
}

/** The quest that the player follows, with everything about it. */
function Followed({ onClose }: PageProps) {
  const quest = useLive((g) => g.player.quests.current);
  const part = useLive((g) => partOf(g, quest));
  const { icon, text, hint, count, of } = quest;
  return (
    <section className="quest-card quest-card--followed" aria-label="The quest that you follow">
      <div className="quest-card__head">
        <Ring part={part}>
          <Picture id={icon} />
        </Ring>
        <span className="quest-card__text">
          <small>You follow</small>
          <b>{text}</b>
        </span>
        {of > 1 && (
          <span className="quest-card__count">
            <b>{count}</b> of {of}
          </span>
        )}
      </div>
      <p>{hint}</p>
      <Details quest={quest} followed onFollow={onClose} />
    </section>
  );
}

/** Quests that fold open, one at a time. */
function Cards({ ids, onClose }: PageProps & { ids: readonly QuestId[] }) {
  const { quests } = useLive((g) => g.player);
  const player = useGame((s) => s.game.player);
  const [opened, setOpened] = useState<QuestId | null>(null);
  return ids.map((id) => (
    <Card
      key={id}
      quest={quests.quest(id)}
      followed={id === quests.pinned}
      open={opened === id}
      onToggle={() => setOpened(opened === id ? null : id)}
      onFollow={() => {
        player.pin(id);
        onClose();
      }}
    />
  ));
}

interface CardProps {
  quest: Quest;
  followed: boolean;
  open: boolean;
  onToggle: () => void;
  onFollow: () => void;
}
function Card({ quest, followed, open, onToggle, onFollow }: CardProps) {
  const { icon, text, hint, count, of, gems } = quest;
  const part = useLive((g) => partOf(g, quest));
  return (
    <div className={`quest-card ${open ? 'quest-card--open' : ''}`}>
      <Button look="plain" className="quest-card__head" aria-expanded={open} onClick={onToggle}>
        <Ring part={part}>
          <Picture id={icon} />
        </Ring>
        <span className="quest-card__text">
          <b>{text}</b>
          <small>{followed ? 'You follow this quest' : hint}</small>
        </span>
        <span className="quest-card__tags">
          {gems > 0 && <Gems n={gems} />}
          {of > 1 && (
            <i>
              {count} of {of}
            </i>
          )}
        </span>
        <Icon name="more" className="quest-card__more" />
      </Button>
      {open && <Details quest={quest} followed={followed} onFollow={onFollow} />}
    </div>
  );
}

/** What is done, what is left, what to do now, and what it brings. */
function Details({ quest, followed, onFollow }: Pick<CardProps, 'quest' | 'followed' | 'onFollow'>) {
  const todo = useLive((g) => todoOf(g.home, quest.id));
  const next = useNextStep(quest.id);
  const showMenu = useGame((s) => s.showMenu);
  const { gems, gives } = quest;
  const { group, deed } = questInfo(quest.id);
  const isOfBook = deed === 'collected' || deed === 'pages';
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // New browsers return a promise here, which is no clean up.
    if (!followed) void box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [followed]);
  return (
    <div ref={box} className="quest-card__details">
      {todo.length > 0 && (
        <ul className="todo">
          {todo.map((item, i) => (
            <TodoLine key={i} item={item} isNow={i === todo.findIndex(({ done }) => !done)} />
          ))}
        </ul>
      )}
      {next && (
        <p className="quest-card__next">
          <b>Next</b>
          <span>{next}</span>
        </p>
      )}
      {(gems > 0 || gives) && (
        <p className="quest-card__reward">
          <b>Reward</b>
          {gems > 0 && <Gems n={gems} />}
          {gives && <span>{gives}</span>}
        </p>
      )}
      {/* These lead to a page and not to a place. */}
      {group === 'glory' && (
        <Button look="sand" cue="open" onClick={() => showMenu({ tab: isOfBook ? 'book' : 'skills' })}>
          {isOfBook ? 'Open your book' : 'See your skills'}
        </Button>
      )}
      <Button onClick={onFollow}>{followed ? 'Show me the way' : 'Follow this quest'}</Button>
    </div>
  );
}

function TodoLine({ item: { text, done, goods, count, of }, isNow }: { item: Todo; isNow: boolean }) {
  return (
    <li className={done ? 'todo--done' : isNow ? 'todo--now' : ''}>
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
