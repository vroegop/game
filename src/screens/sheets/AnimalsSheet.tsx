import { useEffect, useState } from 'react';
import { useLive } from '../../app/live';
import { animalPicture } from '../../app/names';
import { useGame } from '../../app/store';
import { BOND, livestockInfo, pieceInfo } from '../../core/data';
import { whoIn, type Barn } from '../../core/home/livestock';
import { coinsFor, heartsOf, isGrown, isRare, type AnimalState } from '../../core/rules/livestock';
import { Button } from '../../ui/Button';
import { Hearts } from '../../ui/Hearts';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import { shortTime } from '../../ui/time';
import type { SheetProps } from './SheetLayer';

/** Everybody who lives in one home: how they are, how much they like the player, and a way to let one go. */
export function AnimalsSheet({ leaving, onClose }: SheetProps) {
  const { livestock } = useGame((s) => s.game.home);
  const [barn] = useState(() => livestock.open ?? livestock.nearest);
  // Which one was tapped, because letting go cannot be undone.
  const [asked, setAsked] = useState<AnimalState | null>(null);
  useLive(() => livestock.version);
  useSeconds();
  if (!barn) return null;
  const who = whoIn(barn);
  const { herd, young, first } = livestockInfo(who);
  const { animals } = barn.barn;
  const places = livestock.places(who);
  const nextPlace = nextPlaceAt(barn, places);
  return (
    <Sheet title={`Your ${herd.toLowerCase()}`} leaving={leaving} onClose={onClose}>
      <div className="trade">
        <h3>
          {animals.length} of {places} places
        </h3>
        {animals.map((animal) => (
          <AnimalRow
            key={animal.name}
            barn={barn}
            animal={animal}
            asked={asked === animal}
            onAsk={() => setAsked(animal)}
          />
        ))}
        {!animals.length && (
          <p className="note">
            {first
              ? 'Nobody lives here now. Take their home down and build it again, and two new ones move in.'
              : 'Walk up to a wild cow and take it home. It comes along for some carrots.'}
          </p>
        )}
        <p className="note">
          Pet them every day. Good friends give twice as much now and then. With food in the trough and a free
          place, two grown ones may have a {young} in the morning, sometimes in a rare color.
          {nextPlace && ` There is one more place at farming level ${nextPlace}.`}
        </p>
      </div>
    </Sheet>
  );
}

/** The farming level that makes room for another one. */
function nextPlaceAt(barn: Barn, places: number): number | null {
  const { places: room, home } = livestockInfo(whoIn(barn));
  if (places >= room.most) return null;
  return (pieceInfo(home).needs?.level ?? 1) + (places - room.first + 1) * room.levels;
}

interface RowProps {
  barn: Barn;
  animal: AnimalState;
  asked: boolean;
  onAsk: () => void;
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
      <small>{stateOf(barn, animal)}</small>
      <Hearts n={heartsOf(animal)} of={BOND.hearts} />
      {isGrown(animal) && (
        <Button
          look={asked ? 'gold' : 'sand'}
          cue={asked ? null : undefined}
          aria-label={
            asked
              ? `Yes, let ${name} go`
              : `Let ${name} move to the village${coins ? ` for ${coins} coins` : ''}`
          }
          onClick={() => (asked ? livestock.giveAway(barn, animal) : onAsk())}
        >
          {asked ? 'Sure?' : 'Let go'}
          {coins > 0 && (
            <span className="cost">
              <i>
                <Picture id="coin" />
                {coins}
              </i>
            </span>
          )}
        </Button>
      )}
    </div>
  );
}

function stateOf(barn: Barn, animal: AnimalState): string {
  const { young, gives } = livestockInfo(whoIn(barn));
  const thing = { egg: 'egg', wool: 'wool', milk: 'milk' }[gives as 'egg' | 'wool' | 'milk'];
  if (!isGrown(animal)) return `A ${young}, grown up in ${shortTime(animal.grows)}`;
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
