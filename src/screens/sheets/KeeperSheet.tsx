import { useState } from 'react';
import { inWords } from '../../app/feedback';
import { useLive } from '../../app/live';
import { animalPicture, nameOf, STUCK, workText } from '../../app/names';
import { useGame } from '../../app/store';
import { entries, fondOf, GOODS, KEEPER, livestockInfo, pieceInfo, type Goods } from '../../core/data';
import { whoIn, type Barn } from '../../core/home/livestock';
import { Button } from '../../ui/Button';
import { useClock } from '../../ui/hooks';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import { shortTime } from '../../ui/time';
import type { SheetProps } from './SheetLayer';

/** Who looks after the animals, what they may feed them, and what they brought today. */
export function KeeperSheet({ leaving, onClose }: SheetProps) {
  const { livestock } = useGame((s) => s.game.home);
  const [barn, setBarn] = useState(() => livestock.open ?? livestock.nearest);
  const barns = useLive(() => livestock.barns);
  // They go on while the player looks.
  useClock();
  if (!barn) return null;
  return (
    <Sheet title="Animal keepers" leaving={leaving} onClose={onClose}>
      {barns.length > 1 && (
        <div className="keeper__homes" role="radiogroup" aria-label="Which animals">
          {barns.map((one) => (
            <HomeTab key={one.key} barn={one} isOpen={one === barn} onOpen={() => setBarn(one)} />
          ))}
        </div>
      )}
      <Status barn={barn} />
      <People barn={barn} />
      <Crops barn={barn} />
      <Today barn={barn} />
    </Sheet>
  );
}

interface TabProps {
  barn: Barn;
  isOpen: boolean;
  onOpen: () => void;
}
function HomeTab({ barn, isOpen, onOpen }: TabProps) {
  const { keepers } = useGame((s) => s.game.home.livestock);
  const who = whoIn(barn);
  const id = useLive(() => keepers.at(barn));
  const why = useLive(() => id && keepers.whyNot(barn));
  const { herd } = livestockInfo(who);
  return (
    <Button
      look="plain"
      role="radio"
      className="keeper__home"
      aria-checked={isOpen}
      aria-label={`${herd}, ${id ? `with ${nameOf(id)}` : 'without a keeper'}${why ? `. ${STUCK[why]}` : ''}`}
      onClick={onOpen}
    >
      <Picture id={animalPicture(who, barn.barn.animals[0]?.coat)} />
      <b>{herd}</b>
      {id && (
        <span className={why ? 'keeper__badge keeper__badge--stuck' : 'keeper__badge'}>
          <Picture id={id} />
        </span>
      )}
    </Button>
  );
}

/** One sentence about how it goes, with the trough below it. */
function Status({ barn }: { barn: Barn }) {
  const { livestock } = useGame((s) => s.game.home);
  const { keepers } = livestock;
  const who = whoIn(barn);
  const { herd, trough, gives } = livestockInfo(who);
  const id = keepers.at(barn);
  const why = id && keepers.whyNot(barn);
  const { feed, animals } = barn.barn;
  const lasts = livestock.lasts(barn);
  const thing = GOODS[gives].name.toLowerCase();
  const words = !id
    ? `Someone who lives with you can fill the trough and bring you the ${thing}`
    : !keepers.isAtWork(id)
      ? 'Builds something for you first. Then they come back here'
      : why === 'full'
        ? `Your chest has no room for more ${thing}. Use some, or make more room`
        : why === 'noChest'
          ? 'Build a chest here. The food comes from it, and the rest goes in'
          : why === 'noFeed'
            ? `No crops left to take. ${KEEPER.spares} of each always stay in your chest`
            : animals.length
              ? `Fills the trough and brings the ${thing} to your chest, also while you are away`
              : 'Waits for the first animal to move in';
  return (
    <section className="keeper__status" aria-label={pieceInfo(barn.id).name}>
      <Picture id={id ?? 'basket'} />
      <div>
        <b>
          {id
            ? `${nameOf(id)} looks after your ${herd.toLowerCase()}`
            : `Nobody looks after your ${herd.toLowerCase()} yet`}
        </b>
        <small role="status" className={why ? 'keeper__stuck' : ''}>
          {words}
        </small>
        <span
          className="bar trough"
          role="img"
          aria-label={`The trough holds ${Math.round(feed)} of ${trough}`}
        >
          <i style={{ width: `${(feed / trough) * 100}%` }} />
        </span>
        <small className="keeper__lasts">
          {lasts ? `Food for ${shortTime(lasts)}` : 'The trough is empty'}
        </small>
      </div>
    </section>
  );
}

function People({ barn }: { barn: Barn }) {
  const { home } = useGame((s) => s.game);
  const { keepers } = home.livestock;
  const who = whoIn(barn);
  const people = useLive(() => keepers.peopleFor(barn));
  const now = useLive(() => keepers.at(barn));
  const { herd } = livestockInfo(who);
  const lovers = people.filter((id) => fondOf(id) === who).map(nameOf);
  if (!people.length)
    return (
      <p className="note keeper__note">
        Nobody lives on this island with you yet. Look for smoke, and build a house with a bed for whoever you
        find.
      </p>
    );
  return (
    <section aria-label="Who looks after them">
      <h3 className="load">Who looks after them</h3>
      <div className="mine__people">
        {people.map((id) => {
          const isFond = fondOf(id) === who;
          return (
            <Button
              key={id}
              look="plain"
              cue={null}
              className="miner"
              role="switch"
              aria-checked={id === now}
              aria-label={`${nameOf(id)}${isFond ? `, loves ${herd.toLowerCase()}` : ''}. ${workText(home, id)}`}
              disabled={home.isTaken(id) && id !== now}
              onClick={() => keepers.choose(barn, id)}
            >
              <Picture id={id} />
              <b>{nameOf(id)}</b>
              <small>{workText(home, id)}</small>
              {isFond && (
                <i className="miner__loves">
                  <Icon name="heart" />
                </i>
              )}
            </Button>
          );
        })}
      </div>
      <p className="note keeper__note">
        {lovers.length > 0 && (
          <>
            <Icon name="heart" />
            {inWords(lovers)} {lovers.length > 1 ? 'love' : 'loves'} {herd.toLowerCase()}, and now and then{' '}
            {lovers.length > 1 ? 'get' : 'gets'} twice as much from them.{' '}
          </>
        )}
        Keepers fetch and dig nothing meanwhile. Petting stays with you.
      </p>
    </section>
  );
}

/** What they may take from the chest. */
function Crops({ barn }: { barn: Barn }) {
  const { livestock } = useGame((s) => s.game.home);
  const { keepers } = livestock;
  const who = whoIn(barn);
  const hasKeeper = useLive(() => !!keepers.at(barn));
  const crops = useLive(() => livestock.feeds);
  useLive(() => barn.barn.care?.not.length);
  if (!hasKeeper || !crops.length) return null;
  return (
    <section aria-label="What they may feed">
      <h3 className="load">
        May take from your chest
        <small>leaves {KEEPER.spares} of each</small>
      </h3>
      <div className="keeper__crops">
        {crops.map((crop) => {
          const may = keepers.mayUse(barn, crop);
          const isLoved = livestockInfo(who).loves === crop;
          return (
            <Button
              key={crop}
              look="plain"
              className="keeper__crop"
              role="switch"
              aria-checked={may}
              aria-label={`${GOODS[crop].name}${isLoved ? ', which they love' : ''}`}
              onClick={() => keepers.allow(barn, crop, !may)}
            >
              <Picture id={crop} />
              <b>{GOODS[crop].name}</b>
              <small>
                {isLoved && <Icon name="heart" />}
                {may ? `${keepers.spareOf(barn, crop) || 'None'} to take` : 'Not this'}
              </small>
              <i>{may && <Icon name="check" />}</i>
            </Button>
          );
        })}
      </div>
    </section>
  );
}

function Today({ barn }: { barn: Barn }) {
  const care = barn.barn.care;
  if (!care?.by) return null;
  return (
    <section className="keeper__today" aria-label="Since this morning">
      <h3 className="load">Since this morning</h3>
      <div className="mine__load">
        <Tally title="Brought" goods={care.brought} />
        <Tally title="Fed" goods={care.used} />
      </div>
    </section>
  );
}
function Tally({ title, goods }: { title: string; goods: Goods }) {
  const list = entries(goods);
  return (
    <div className="keeper__tally">
      <small>{title}</small>
      <div className="mine__goods">
        {list.length
          ? list.map(([good, n]) => (
              <span key={good} className="mine__good">
                <Picture id={good} label={GOODS[good].name} />
                {n}
              </span>
            ))
          : 'Nothing yet'}
      </div>
    </div>
  );
}
