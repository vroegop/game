import { Fragment, useEffect, useState } from 'react';
import { useLive } from '../../app/live';
import { animalPicture } from '../../app/names';
import { useGame } from '../../app/store';
import { BOND, entries, GOODS, livestockInfo, QUARRIES, type LivestockId } from '../../core/data';
import { whoIn, type Barn } from '../../core/home/livestock';
import { coinsFor, heartsOf, isGrown, isOld, isRare, type AnimalState } from '../../core/rules/livestock';
import { Button } from '../../ui/Button';
import { Hearts } from '../../ui/Hearts';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import { shortTime } from '../../ui/time';
import type { SheetProps } from './SheetLayer';

/** Everybody who lives in one home: how they are, how much they like the player, and two ways for one to go. */
export function AnimalsSheet({ leaving, onClose }: SheetProps) {
  const { livestock, pens } = useGame((s) => s.game.home);
  const [barn] = useState(() => livestock.open ?? livestock.nearest);
  // What was tapped, because neither can be undone.
  const [asked, setAsked] = useState<Asked | null>(null);
  useLive(() => livestock.version);
  useSeconds();
  if (!barn) return null;
  const who = whoIn(barn);
  const { herd } = livestockInfo(who);
  const { animals } = barn.barn;
  const { room, isFull, canExtend } = pens.roomOf(barn);
  const level = pens.nextLevel(who);
  const { loves } = livestockInfo(who);
  return (
    <Sheet title={`Your ${herd.toLowerCase()}`} leaving={leaving} onClose={onClose}>
      <div className="trade">
        <h3>
          {animals.length} here, room for {room}
        </h3>
        {animals.map((animal) => (
          <AnimalRow
            key={animal.name}
            barn={barn}
            animal={animal}
            asked={asked?.animal === animal ? asked.way : null}
            onAsk={(way) => setAsked({ animal, way })}
          />
        ))}
        {!animals.length && <p className="note">{WAYS[who]}</p>}
        <p className="note">
          {YOUNG_ONES[who]}{' '}
          {isFull &&
            (canExtend
              ? 'The pen is full now. Make it bigger for more. '
              : level
                ? `The pen is full now. Farming ${level} gives one more square. `
                : 'The pen is full now. ')}
          Nobody is left alone: an old one only falls asleep for good when a grown child takes its place.
        </p>
        <p className="note">They like {GOODS[loves].name.toLowerCase()} best, and it makes them happy.</p>
        {animals.some((animal) => isGrown(who, animal)) && (
          <p className="note">
            {MEAT[who]} That is for good, and only works in a pen. In the wild it takes a hunt.
          </p>
        )}
      </div>
    </Sheet>
  );
}

/** What somebody does with one: it moves to the village, or gives its meat. */
type Way = 'go' | 'meat';
interface Asked {
  animal: AnimalState;
  way: Way;
}
/** What one gives that does not live on. */
const MEAT: Record<LivestockId, string> = {
  hen: 'A grown hen gives chicken and feathers.',
  sheep: 'A grown sheep gives mutton and wool.',
  cow: 'A grown cow gives beef and a hide.',
};
/** How the first ones come. */
const WAYS: Record<LivestockId, string> = {
  hen: 'Catch a wild hen and carry it here. Hens run in circles, and stumble now and then.',
  sheep: 'Walk behind a pair of wild sheep, and they go ahead of you, through the gate.',
  cow: 'Throw a rope around a wild cow, and lead it here.',
};
/** How there come more. */
const YOUNG_ONES: Record<LivestockId, string> = {
  hen: 'Leave their eggs, and with a free place a chick comes out after a night or two.',
  sheep: 'With a free place, one in two can have a lamb. She carries it for five nights.',
  cow: 'With a free place, one in two can have a calf. She carries it for seven nights.',
};

interface RowProps {
  barn: Barn;
  animal: AnimalState;
  asked: Way | null;
  onAsk: (way: Way) => void;
}
function AnimalRow({ barn, animal, asked, onAsk }: RowProps) {
  const { livestock } = useGame((s) => s.game.home);
  const who = whoIn(barn);
  const coins = coinsFor(who, animal);
  const { name } = animal;
  return (
    <div className="deal deal--animal">
      <Picture id={animalPicture(who, animal.coat)} />
      <b>
        {name}
        {isRare(animal) && <i>Rare</i>}
      </b>
      <small>
        {ageOf(barn, animal)}. {stateOf(barn, animal)}
      </small>
      <Hearts n={heartsOf(animal)} of={BOND.hearts} />
      {isGrown(who, animal) && (
        <span className="deal__ways">
          <Button
            look={asked === 'go' ? 'gold' : 'sand'}
            cue={asked === 'go' ? null : undefined}
            aria-label={
              asked === 'go'
                ? `Yes, let ${name} go`
                : `Let ${name} move to the village${coins ? ` for ${coins} coins` : ''}`
            }
            onClick={() => (asked === 'go' ? livestock.giveAway(barn, animal) : onAsk('go'))}
          >
            {asked === 'go' ? 'Sure?' : 'Let go'}
            {coins > 0 && (
              <span className="cost">
                <i>
                  <Picture id="coin" />
                  {coins}
                </i>
              </span>
            )}
          </Button>
          <Button
            look={asked === 'meat' ? 'gold' : 'sand'}
            cue={asked === 'meat' ? null : undefined}
            aria-label={asked === 'meat' ? `Yes, take the meat of ${name}` : `Take the meat of ${name}`}
            onClick={() => (asked === 'meat' ? livestock.takeMeat(barn, animal) : onAsk('meat'))}
          >
            {asked === 'meat' ? 'Sure?' : 'Meat'}
            <span className="cost">
              <i>
                {entries(QUARRIES[who].gives).map(([good, n]) => (
                  <Fragment key={good}>
                    <Picture id={good} />
                    {n > 1 && n}
                  </Fragment>
                ))}
              </i>
            </span>
          </Button>
        </span>
      )}
    </div>
  );
}

const nights = (n: number) => `${n} ${n === 1 ? 'night' : 'nights'}`;
function ageOf(barn: Barn, animal: AnimalState): string {
  const who = whoIn(barn);
  const { young, life } = livestockInfo(who);
  if (!isGrown(who, animal)) return `A ${young}, grown up in ${nights(life.grown - animal.age)}`;
  return `${isOld(who, animal) ? 'Old, ' : ''}${nights(animal.age)}`;
}
function stateOf(barn: Barn, animal: AnimalState): string {
  const who = whoIn(barn);
  const { young, gives } = livestockInfo(who);
  if (animal.carries) return `Has a ${young} in ${nights(animal.carries)}`;
  if (!isGrown(who, animal)) return 'Stays close to the others';
  const thing = { egg: 'egg', wool: 'wool', milk: 'milk' }[gives as 'egg' | 'wool' | 'milk'];
  if (animal.ready)
    return gives === 'egg'
      ? `Has ${animal.ready === 1 ? 'an egg' : `${animal.ready} eggs`} for you`
      : `Has ${thing} for you`;
  if (animal.left > 0)
    return `${gives === 'egg' ? 'Next egg' : `More ${thing}`} in ${shortTime(animal.left)}`;
  return 'Hungry. Fill the trough';
}
function useSeconds(): void {
  const [, setSeconds] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);
}
