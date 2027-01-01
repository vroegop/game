import { useState } from 'react';
import { useLive } from '../../app/live';
import { workText } from '../../app/names';
import { useGame } from '../../app/store';
import { FAVORS, folkInfo, pieceInfo, type FolkId } from '../../core/data';
import type { Neighbor } from '../../core/home/folk';
import { Button } from '../../ui/Button';
import { Hearts } from '../../ui/Hearts';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import { FavorCard } from './FavorCard';
import type { SheetProps } from './SheetLayer';

/** Someone of the old village: what they want in a home, or what they are to the player since they have one. */
export function FolkSheet({ leaving, onClose }: SheetProps) {
  const { folk } = useGame((s) => s.game.home);
  // Everything stays as it was while the sheet closes.
  const [who] = useState(() => {
    const id = useGame.getState().talkingTo;
    if (!id) return null;
    const neighbor = folk.neighbor(id);
    const promised = !!folk.camper(id)?.promised;
    return { id, neighbor, promised, wishes: neighbor ? [] : folk.wishesOf(id) };
  });
  if (!who) return null;
  const { id, neighbor, promised, wishes } = who;
  const { name, craft, hello, waits, home: words } = folkInfo(id);
  const promise = () => {
    onClose();
    folk.promise(id);
  };
  const ready = wishes.every(({ granted }) => granted);
  return (
    <Sheet title={`${name}, the ${craft.toLowerCase()}`} leaving={leaving} onClose={onClose}>
      <div className="talk">
        <Picture id={id} />
        <p>{neighbor ? words : promised ? waits : hello}</p>
      </div>
      {neighbor ? (
        <Friend id={id} neighbor={neighbor} />
      ) : (
        <>
          <h3 className="folk__title">{name} wishes for</h3>
          <ul className="wishes">
            {wishes.map(({ text, granted }) => (
              <li key={text} className={granted ? 'wishes__done' : ''}>
                <i>{granted && <Icon name="check" />}</i>
                {text}
              </li>
            ))}
          </ul>
          {promised ? (
            <Button className="btn--wide" onClick={onClose}>
              I am working on it
            </Button>
          ) : (
            <>
              <Button className="btn--wide" onClick={promise}>
                {ready ? 'Your house is ready!' : 'I will build it'}
              </Button>
              <Button look="sand" cue="back" className="btn--wide talk__later" onClick={onClose}>
                Maybe later
              </Button>
            </>
          )}
        </>
      )}
    </Sheet>
  );
}

function Friend({ id, neighbor }: { id: FolkId; neighbor: Neighbor }) {
  const hearts = useLive(() => neighbor.hearts);
  const { gives, gift } = folkInfo(id);
  const next = FAVORS.hearts[hearts];
  const { home } = useGame((s) => s.game);
  const work = useLive(() => (home.workOf(id) ? workText(home, id) : null));
  const left = useLive(() => (next === undefined ? 0 : next - neighbor.done));
  return (
    <div className="trade">
      <div className="friend">
        <Hearts n={hearts} />
        <small>
          {left ? `${left} more ${left === 1 ? 'request' : 'requests'} to the next heart` : 'Best friends'}
        </small>
      </div>
      <Perk open text={hearts >= FAVORS.more ? `${gives}, and more than before` : gives} at={0} />
      {hearts < FAVORS.more && <Perk text="Gives more every morning" at={FAVORS.more} />}
      <Perk
        open={hearts >= FAVORS.gift}
        text={
          hearts >= FAVORS.gift
            ? `You can build: ${pieceInfo(gift).name.toLowerCase()}`
            : `Shows you how to build a ${pieceInfo(gift).name.toLowerCase()}`
        }
        at={FAVORS.gift}
      />
      {work && (
        <div className="helper__else">
          <p className="note">{work} now.</p>
          <Button look="sand" onClick={() => home.relieve(id)}>
            Go home
          </Button>
        </div>
      )}
      <h3>Asks for</h3>
      {neighbor.favor ? (
        <FavorCard neighbor={neighbor} />
      ) : (
        <p className="note">Nothing right now. There is something new on the board tomorrow.</p>
      )}
    </div>
  );
}
function Perk({ text, at, open = false }: { text: string; at: number; open?: boolean }) {
  return (
    <p className={`perk ${open ? 'perk--open' : ''}`}>
      <i>
        <Icon name={open ? 'check' : 'heart'} />
        {!open && at}
      </i>
      {text}
    </p>
  );
}
