import { useState } from 'react';
import { useLive } from '../../app/live';
import { FIRE_PICTURES } from '../../app/names';
import { useGame } from '../../app/store';
import { entries, folkInfo, folkOf, type FolkId } from '../../core/data';
import type { GreatFire } from '../../core/home/greatFire';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Hearts } from '../../ui/Hearts';
import { Picture } from '../../ui/Picture';
import { Ring } from '../../ui/Ring';
import { Sheet } from '../../ui/Sheet';
import { FavorCard } from './FavorCard';
import type { SheetProps } from './SheetLayer';

/** The notice board beside the Great Fire: how far it is, what people ask for, and who lives here. */
export function BoardSheet({ leaving, onClose }: SheetProps) {
  const { folk, greatFireHere } = useGame((s) => s.game.home);
  const [fire] = useState(greatFireHere);
  // A request that is done stays there until the sheet closes.
  const [asking] = useState(() => folk.askingOn(fire.id));
  const living = useLive(() => folk.livingOn(fire.id).length);
  return (
    <Sheet title="The village board" leaving={leaving} onClose={onClose}>
      <FireState fire={fire} />
      <div className="trade">
        <h3>Requests</h3>
        {asking.map((neighbor) => (
          <FavorCard key={neighbor.id} neighbor={neighbor} />
        ))}
        <p className="note board__note">
          {!living
            ? 'Here people ask each other for help. Bring them back to the isle first.'
            : asking.length
              ? 'They wait as long as you like. New ones come in the morning.'
              : 'Everyone has what they need today. New requests come in the morning.'}
        </p>
        <h3>The village</h3>
        <div className={`village ${folkOf(fire.id).length === 2 ? 'village--two' : ''}`}>
          {folkOf(fire.id).map((id) => (
            <Villager key={id} id={id} />
          ))}
        </div>
        <Button
          look="sand"
          className="btn--wide board__book"
          onClick={() => useGame.setState({ sheet: 'fires' })}
        >
          Read the book of fires
        </Button>
      </div>
    </Sheet>
  );
}

function FireState({ fire: greatFire }: { fire: GreatFire }) {
  const step = useLive(() => greatFire.step);
  const left = useLive(() => entries(greatFire.left).filter(([, n]) => n > 0));
  const folk = useLive(() => greatFire.folkNeeded);
  const { steps, name, gift } = greatFire.info;
  const { now } = greatFire;
  return (
    <div className="fire-state">
      <Ring part={step / steps.length}>
        <Picture id={FIRE_PICTURES[greatFire.id]} />
      </Ring>
      <span>
        <b>{now ? now.text : `${name} burns`}</b>
        {now ? (
          <small>
            Step {step + 1} of {steps.length}
          </small>
        ) : (
          <small>{gift}</small>
        )}
        {left.length > 0 && <Cost goods={Object.fromEntries(left)} later named={left.length < 3} />}
        {folk > 0 && (
          <small className="fire-state__folk">
            It takes {folk} more {folk === 1 ? 'neighbour' : 'neighbours'} to finish this
          </small>
        )}
      </span>
    </div>
  );
}

export function Villager({ id }: { id: FolkId }) {
  const { folk } = useGame((s) => s.game.home);
  const hearts = useLive(() => folk.neighbor(id)?.hearts);
  const camps = useLive(() => !!folk.camper(id));
  const { name, craft } = folkInfo(id);
  if (hearts === undefined)
    return (
      <div className={`villager ${camps ? '' : 'villager--unknown'}`}>
        <Picture id={id} label={camps ? name : 'Someone who is not back yet'} />
        <b>{camps ? name : '???'}</b>
        <small>{camps ? 'Wants a home' : 'Not back yet'}</small>
      </div>
    );
  const talk = () => useGame.setState({ sheet: 'folk', talkingTo: id });
  return (
    <Button look="plain" className="villager" aria-label={`${name}, ${craft.toLowerCase()}`} onClick={talk}>
      <Picture id={id} />
      <b>{name}</b>
      <Hearts n={hearts} />
    </Button>
  );
}
